import { Module } from '@nestjs/common';
import { DatabaseContextService } from './database-context.service';
import { PrismaService } from './prisma.service';
import { RlsPreflightService } from './rls-preflight.service';

@Module({
  providers: [DatabaseContextService, PrismaService, RlsPreflightService],
  exports: [DatabaseContextService, PrismaService, RlsPreflightService],
})
export class PrismaModule {}
