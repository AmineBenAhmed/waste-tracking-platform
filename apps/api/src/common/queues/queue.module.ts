import { Module } from '@nestjs/common';
import { Queue } from 'bullmq';
import { RedisModule } from '../redis/redis.module';
import { RedisService } from '../redis/redis.service';
import { QUEUE_NAMES, QUEUE_TOKENS } from './queue.constants';
import { QueueRegistry } from './queue.registry';

function queueFactory(name: string) {
  return (redis: RedisService): Queue => new Queue(name, { connection: redis.client });
}

@Module({
  imports: [RedisModule],
  providers: [
    {
      provide: QUEUE_TOKENS.outbox,
      useFactory: queueFactory(QUEUE_NAMES.outbox),
      inject: [RedisService],
    },
    {
      provide: QUEUE_TOKENS.notifications,
      useFactory: queueFactory(QUEUE_NAMES.notifications),
      inject: [RedisService],
    },
    {
      provide: QUEUE_TOKENS.reports,
      useFactory: queueFactory(QUEUE_NAMES.reports),
      inject: [RedisService],
    },
    QueueRegistry,
  ],
  exports: [QUEUE_TOKENS.outbox, QUEUE_TOKENS.notifications, QUEUE_TOKENS.reports, QueueRegistry],
})
export class QueueModule {}
