import { Injectable } from '@nestjs/common';
import { AuditAction, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';

export type AuditClient = PrismaService | Prisma.TransactionClient;

export interface AuditEntry {
  action: AuditAction;
  entityType: string;
  entityId?: string;
  actorId?: string;
  organizationId?: string;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(client: AuditClient, entry: AuditEntry): Promise<void> {
    await client.auditLog.create({
      data: {
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        actorId: entry.actorId,
        organizationId: entry.organizationId,
        metadata: entry.metadata ?? {},
        ipAddress: entry.ipAddress,
        userAgent: entry.userAgent,
        correlationId: entry.correlationId,
      },
    });
  }
}
