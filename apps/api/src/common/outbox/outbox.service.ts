import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type OutboxClient = PrismaService | Prisma.TransactionClient;

export interface OutboxEventInput {
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: Prisma.InputJsonValue;
}

@Injectable()
export class OutboxService {
  constructor(private readonly prisma: PrismaService) {}

  async write(client: OutboxClient, event: OutboxEventInput): Promise<void> {
    if ((client as PrismaService) === this.prisma) {
      await this.prisma.$transaction(async (tx) => {
        await this.enableOutbox(tx);
        await this.create(tx, event);
      });
      return;
    }

    const tx = client as Prisma.TransactionClient;
    await this.enableOutbox(tx);
    await this.create(tx, event);
  }

  private async enableOutbox(client: Prisma.TransactionClient): Promise<void> {
    await client.$executeRaw`SELECT set_config('app.outbox', 'on', true)`;
  }

  private async create(client: Prisma.TransactionClient, event: OutboxEventInput): Promise<void> {
    await client.outboxEvent.create({
      data: {
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        eventType: event.eventType,
        payload: event.payload,
      },
    });
  }
}
