import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { DatabaseContextService } from '../prisma/database-context.service';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { OutboxRelayService } from './outbox-relay.service';

describe('OutboxRelayService', () => {
  function createService(tx: Record<string, unknown>) {
    const prisma = {
      $transaction: async (work: (value: unknown) => Promise<unknown>) => work(tx),
      outboxEvent: { findMany: jest.fn() },
    };
    const config = { get: (key: string) => process.env[key] } as unknown as ConfigService;
    const redis = { createWorkerClient: jest.fn() } as unknown as RedisService;
    const queue = { add: jest.fn() } as unknown as Queue;
    const context = {
      runAsSystem: async <T>(work: () => Promise<T>) => work(),
    } as unknown as DatabaseContextService;
    const service = new OutboxRelayService(
      prisma as unknown as PrismaService,
      config,
      redis,
      context,
      queue,
    );
    return { service, prisma, queue };
  }

  it('claims an event, creates a notification and marks it processed', async () => {
    const tx = {
      $executeRaw: jest.fn(async () => 1),
      outboxEvent: {
        updateMany: jest.fn(async () => ({ count: 1 })),
        findUnique: jest.fn(async () => ({
          id: 'event-1',
          eventType: 'user.registered',
          aggregateId: 'user-1',
          payload: { email: 'user@example.test' },
          attempts: 1,
          availableAt: new Date(),
        })),
        update: jest.fn(async () => ({})),
      },
      notification: { create: jest.fn(async () => ({})) },
    };
    const { service } = createService(tx);

    await service.processEvent('event-1');

    expect(tx.outboxEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'event-1' }) }));
    expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'user-1', title: 'Account created' }),
    }));
    expect(tx.outboxEvent.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'PROCESSED' }),
    }));
  });

  it('does nothing when an event is already claimed', async () => {
    const tx = {
      $executeRaw: jest.fn(async () => 1),
      outboxEvent: {
        updateMany: jest.fn(async () => ({ count: 0 })),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      notification: { create: jest.fn() },
    };
    const { service } = createService(tx);

    await service.processEvent('event-1');

    expect(tx.outboxEvent.findUnique).not.toHaveBeenCalled();
    expect(tx.outboxEvent.update).not.toHaveBeenCalled();
    expect(tx.notification.create).not.toHaveBeenCalled();
  });

  it('moves an exhausted failed event to the dead letter state', async () => {
    const tx = {
      $executeRaw: jest.fn(async () => 1),
      outboxEvent: {
        updateMany: jest.fn(async () => ({ count: 1 })),
        findUnique: jest.fn(async () => ({
          id: 'event-1',
          eventType: 'user.registered',
          aggregateId: 'user-1',
          payload: {},
          attempts: 5,
          availableAt: new Date(),
        })),
        update: jest.fn(async () => ({})),
      },
      notification: { create: jest.fn(async () => { throw new Error('notification down'); }) },
    };
    const { service } = createService(tx);

    await expect(service.processEvent('event-1')).resolves.toBeUndefined();
    expect(tx.outboxEvent.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'DEAD_LETTER', lastError: 'notification down' }),
    }));
  });
});
