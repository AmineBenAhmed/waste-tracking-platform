import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { QueueModule } from '../queues/queue.module';
import { RedisModule } from '../redis/redis.module';
import { OutboxRelayService } from './outbox-relay.service';

@Module({
  imports: [PrismaModule, QueueModule, RedisModule],
  providers: [OutboxRelayService],
  exports: [OutboxRelayService],
})
export class OutboxRelayModule {}
