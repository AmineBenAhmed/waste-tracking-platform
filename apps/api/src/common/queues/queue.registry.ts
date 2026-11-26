import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_TOKENS } from './queue.constants';

@Injectable()
export class QueueRegistry implements OnModuleDestroy {
  constructor(
    @Inject(QUEUE_TOKENS.outbox) private readonly outbox: Queue,
    @Inject(QUEUE_TOKENS.notifications) private readonly notifications: Queue,
    @Inject(QUEUE_TOKENS.reports) private readonly reports: Queue,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.outbox.close(), this.notifications.close(), this.reports.close()]);
  }
}
