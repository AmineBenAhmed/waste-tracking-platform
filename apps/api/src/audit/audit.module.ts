import { Module } from '@nestjs/common';
import { AuditService } from './audit.service';
import { PrismaModule } from '../common/prisma/prisma.module';
import { OutboxService } from '../common/outbox/outbox.service';

@Module({
  imports: [PrismaModule],
  providers: [AuditService, OutboxService],
  exports: [AuditService, OutboxService],
})
export class AuditModule {}
