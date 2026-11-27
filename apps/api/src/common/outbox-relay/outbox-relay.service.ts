import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationType, Prisma } from '../../generated/prisma/client';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { readEnv } from '../../config/app-config';
import { DatabaseContextService } from '../prisma/database-context.service';
import { PrismaService } from '../prisma/prisma.service';
import { QUEUE_NAMES, QUEUE_TOKENS } from '../queues/queue.constants';
import { RedisService } from '../redis/redis.service';

const MAX_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 5000;

type EventPayload = Record<string, unknown>;

function payloadObject(value: Prisma.JsonValue | null): EventPayload {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as EventPayload;
  return {};
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

@Injectable()
export class OutboxRelayService implements OnModuleInit, OnModuleDestroy {
  private worker?: Worker;
  private workerConnection?: Redis;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly redis: RedisService,
    private readonly context: DatabaseContextService,
    @Inject(QUEUE_TOKENS.outbox) private readonly queue: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!readEnv(this.config).QUEUE_ENABLED) return;

    this.workerConnection = this.redis.createWorkerClient();
    this.worker = new Worker(
      QUEUE_NAMES.outbox,
      async (job) => {
        await this.processEvent(String(job.data.outboxEventId));
      },
      { connection: this.workerConnection },
    );
    this.timer = setInterval(() => {
      void this.enqueueDue().catch(() => undefined);
    }, POLL_INTERVAL_MS);
    await this.enqueueDue().catch(() => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    if (this.worker) await this.worker.close();
    if (this.workerConnection && this.workerConnection.status !== 'end') this.workerConnection.disconnect();
  }

  async enqueueDue(): Promise<void> {
    const events = await this.context.runAsSystem(async () =>
      this.prisma.outboxEvent.findMany({
        where: {
          status: { in: ['PENDING', 'FAILED'] },
          availableAt: { lte: new Date() },
          attempts: { lt: MAX_ATTEMPTS },
        },
        select: { id: true },
        orderBy: { availableAt: 'asc' },
        take: 100,
      }),
    );

    for (const event of events) {
      await this.queue.add(
        'relay',
        { outboxEventId: event.id },
        { jobId: event.id, attempts: 1, removeOnComplete: true, removeOnFail: true },
      );
    }
  }

  async processEvent(outboxEventId: string): Promise<void> {
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.maintenance', 'on', true)`;
        const claimed = await tx.outboxEvent.updateMany({
          where: {
            id: outboxEventId,
            status: { in: ['PENDING', 'FAILED'] },
            availableAt: { lte: new Date() },
            attempts: { lt: MAX_ATTEMPTS },
          },
          data: { status: 'PROCESSING', attempts: { increment: 1 } },
        });
        if (claimed.count === 0) return { failed: false, missing: true } as const;

        const event = await tx.outboxEvent.findUnique({ where: { id: outboxEventId } });
        if (!event) return { failed: false, missing: true } as const;

        try {
          await this.route(tx, outboxEventId, event.eventType, event.aggregateId, payloadObject(event.payload));
          await tx.outboxEvent.update({
            where: { id: outboxEventId },
            data: { status: 'PROCESSED', processedAt: new Date(), lastError: null },
          });
          return { failed: false } as const;
        } catch (error) {
          const dead = event.attempts >= MAX_ATTEMPTS;
          await tx.outboxEvent.update({
            where: { id: outboxEventId },
            data: {
              status: dead ? 'DEAD_LETTER' : 'FAILED',
              lastError: errorMessage(error),
              availableAt: dead ? event.availableAt : new Date(Date.now() + 2 ** event.attempts * 1000),
            },
          });
          return { failed: true, dead, message: errorMessage(error) } as const;
        }
      },
      { maxWait: 10000, timeout: 30000 },
    );

    if (result.failed && !result.dead) throw new Error(result.message);
  }

  private async route(
    tx: Prisma.TransactionClient,
    outboxEventId: string,
    eventType: string,
    aggregateId: string,
    payload: EventPayload,
  ): Promise<void> {
    if (eventType === 'user.registered') {
      await tx.notification.create({
        data: {
          userId: aggregateId,
          type: NotificationType.AUTHENTICATION,
          title: 'Account created',
          body: `Welcome, ${typeof payload.email === 'string' ? payload.email : 'your account'}.`,
          data: { eventType, outboxEventId },
        },
      });
      return;
    }

    if (eventType === 'user.password_reset_requested') {
      await tx.notification.create({
        data: {
          userId: aggregateId,
          type: NotificationType.AUTHENTICATION,
          title: 'Password reset requested',
          body: 'A password reset was requested for your account.',
          data: { eventType, outboxEventId },
        },
      });
      return;
    }

    if (eventType === 'organization.created') {
      const administrators = await tx.user.findMany({
        where: { governmentRoles: { some: { nationalAccess: true } } },
        select: { id: true },
      });
      if (administrators.length === 0) return;
      await tx.notification.createMany({
        data: administrators.map((administrator) => ({
          userId: administrator.id,
          type: NotificationType.SYSTEM,
          title: 'New organization registered',
          body: `${typeof payload.legalName === 'string' ? payload.legalName : 'An organization'} was registered.`,
          data: { eventType, organizationId: aggregateId },
        })),
      });
    }
  }
}
