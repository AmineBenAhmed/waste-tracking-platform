import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  Prisma,
  type CorrectiveAction,
  type InspectionEvent,
  type InspectionFinding,
  type InspectionReport,
} from '../generated/prisma/client';
import type {
  CorrectiveActionFilterInput,
  CreateCorrectiveActionInput,
  CreateInspectionFindingInput,
  CreateInspectionReportInput,
  InspectionEventFilterInput,
  InspectionFindingFilterInput,
  InspectionFilterInput,
} from '@wtp/shared-validation';
import type { AccessContext } from '../identity/access/access.types';
import { manifestWhere } from '../manifests/manifest-policy';
import { treatmentFacilityWhere } from '../treatment/treatment-policy';
import type { RequestMeta } from '../identity/auth/auth.service';
import { PrismaService } from '../common/prisma/prisma.service';
import {
  correctiveActionWhere,
  inspectionFindingWhere,
  inspectionOrganizationWhere,
  inspectionWhere,
} from './inspection-policy';
import { createHash, randomUUID } from 'node:crypto';

type Client = Prisma.TransactionClient | PrismaService;
type Metadata = Record<string, unknown>;

interface OrganizationLike {
  id: string;
  isDemo: boolean;
}

interface ManifestLike {
  id: string;
  producerOrganizationId: string;
  isDemo: boolean;
}

interface FacilityLike {
  id: string;
  organizationId: string;
  isDemo: boolean;
}

interface ReportRow extends InspectionReport {
  organization?: OrganizationLike | null;
  manifest?: ManifestLike | null;
  facility?: FacilityLike | null;
  findings?: FindingRow[];
}

interface FindingRow extends InspectionFinding {
  correctiveActions?: CorrectiveAction[];
}

interface TargetResolution {
  organizationId: string;
  isDemo: boolean;
}

const INSPECTION_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ['SCHEDULED', 'CANCELLED'],
  SCHEDULED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const FINDING_TRANSITIONS: Record<string, readonly string[]> = {
  OPEN: ['ACKNOWLEDGED'],
  ACKNOWLEDGED: ['RESOLVED'],
  RESOLVED: ['CLOSED', 'OPEN'],
  CLOSED: ['OPEN'],
};

const INSPECTION_ACTION_STATUS: Record<string, string> = {
  schedule: 'SCHEDULED',
  start: 'IN_PROGRESS',
  complete: 'COMPLETED',
  cancel: 'CANCELLED',
};

const FINDING_ACTION_STATUS: Record<string, string> = {
  acknowledge: 'ACKNOWLEDGED',
  resolve: 'RESOLVED',
  close: 'CLOSED',
  reopen: 'OPEN',
};

const CORRECTIVE_ACTION_STATUS: Record<string, string> = {
  start: 'IN_PROGRESS',
  complete: 'COMPLETED',
  verify: 'VERIFIED',
  reopen: 'REQUESTED',
};

const CORRECTIVE_ACTION_TRANSITIONS: Record<string, readonly string[]> = {
  REQUESTED: ['IN_PROGRESS', 'OVERDUE'],
  IN_PROGRESS: ['COMPLETED', 'OVERDUE'],
  COMPLETED: ['VERIFIED'],
  VERIFIED: ['REQUESTED'],
  OVERDUE: ['IN_PROGRESS'],
};

@Injectable()
export class InspectionsService {
  constructor(private readonly prisma: PrismaService) {}

  async listReports(query: InspectionFilterInput, context: AccessContext) {
    const clauses: Prisma.InspectionReportWhereInput[] = [inspectionWhere(context)];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.organizationId) clauses.push({ organizationId: query.organizationId });
    if (query.manifestId) clauses.push({ manifestId: query.manifestId });
    if (query.facilityId) clauses.push({ facilityId: query.facilityId });
    if (query.status) clauses.push({ status: query.status });
    const where: Prisma.InspectionReportWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.inspectionReport.findMany({
        where,
        orderBy: { createdAt: query.sort === 'createdAt:asc' ? 'asc' : 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.inspectionReport.count({ where }),
    ]);
    return { items: items.map((item) => this.reportRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async listFindingCategories(query: { includeDemo?: boolean }) {
    const clauses: Prisma.InspectionFindingCategoryWhereInput[] = [{ isActive: true }];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    const where: Prisma.InspectionFindingCategoryWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.inspectionFindingCategory.findMany({
        where,
        orderBy: { code: 'asc' },
      }),
      this.prisma.inspectionFindingCategory.count({ where }),
    ]);
    return {
      items: items.map((item) => ({
        id: item.id,
        code: item.code,
        nameFr: item.nameFr,
        nameEn: item.nameEn,
        nameAr: item.nameAr,
        description: item.description,
        isDemo: item.isDemo,
      })),
      total,
    };
  }

  async findReport(id: string, context: AccessContext) {
    const report = await this.prisma.inspectionReport.findFirst({
      where: { AND: [inspectionWhere(context), { id }] },
      include: { findings: { include: { correctiveActions: true } } },
    });
    if (!report) throw new NotFoundException('Inspection report not found');
    return this.reportRecord(report);
  }

  async createReport(
    input: CreateInspectionReportInput,
    context: AccessContext,
    meta: RequestMeta,
    idempotencyKey?: string,
  ) {
    const payload = {
      organizationId: input.organizationId ?? null,
      manifestId: input.manifestId ?? null,
      facilityId: input.facilityId ?? null,
      scheduledAt: input.scheduledAt ?? null,
      summary: input.summary ?? null,
      metadata: input.metadata,
      actorId: context.user.id,
    };
    const fingerprint = this.hash(payload);
    const reference = idempotencyKey
      ? `INS-${createHash('sha256').update(idempotencyKey).digest('hex').slice(0, 12).toUpperCase()}`
      : `INS-${randomUUID()}`;
    if (idempotencyKey) {
      const existing = await this.prisma.inspectionReport.findUnique({ where: { reference } });
      if (existing) {
        const replay = await this.findReplay(this.prisma, 'inspection-create', existing.id, idempotencyKey, fingerprint);
        if (replay) return this.reportRecord(await this.scopedReport(this.prisma, existing.id, context));
      }
    }

    const target = await this.resolveTarget(this.prisma, input, context);

    try {
      return await this.prisma.$transaction(async (client) => {
        const existing = await client.inspectionReport.findUnique({ where: { reference } });
        if (existing) {
          const replay = await this.findReplay(client, 'inspection-create', existing.id, idempotencyKey, fingerprint);
          if (replay) return this.reportRecord(await this.scopedReport(client, existing.id, context));
        }
        const report = await client.inspectionReport.create({
          data: {
            reference,
            inspectorId: context.user.id,
            organizationId: target.organizationId,
            manifestId: input.manifestId,
            facilityId: input.facilityId,
            status: input.scheduledAt ? 'SCHEDULED' : 'DRAFT',
            scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
            summary: input.summary,
            isDemo: target.isDemo,
          },
        });
        await this.appendEvent(client, context, meta, {
          entityType: 'inspection-create',
          entityId: report.id,
          reportId: report.id,
          eventType: 'InspectionCreated',
          newStatus: report.status,
          organizationId: report.organizationId,
          idempotencyKey,
          fingerprint,
          payload,
          action: AuditAction.INSPECTION_CREATED,
        });
        return this.reportRecord(report);
      });
    } catch (error) {
      if (!idempotencyKey || !(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
      const report = await this.prisma.inspectionReport.findUnique({ where: { reference } });
      if (!report) throw error;
      const replay = await this.findReplay(this.prisma, 'inspection-create', report.id, idempotencyKey, fingerprint);
      if (!replay) throw error;
      return this.reportRecord(await this.scopedReport(this.prisma, report.id, context));
    }
  }

  async inspectionAction(
    id: string,
    action: string,
    input: { version: number; metadata: Metadata },
    context: AccessContext,
    meta: RequestMeta,
    idempotencyKey?: string,
  ) {
    const fingerprint = this.hash({ id, action, metadata: input.metadata, actorId: context.user.id });
    return this.prisma.$transaction(async (client) => {
      const report = await this.scopedReport(client, id, context);
      await this.lockReport(client, report.id);
      const replay = await this.findReplay(client, 'inspection', report.id, idempotencyKey, fingerprint);
      if (replay) return this.reportRecord(report);
      const next = INSPECTION_ACTION_STATUS[action] ?? action.toUpperCase();
      if (!INSPECTION_TRANSITIONS[report.status]?.includes(next)) {
        throw new BadRequestException(`Cannot ${action} an inspection in status ${report.status}`);
      }
      if (next === 'COMPLETED') await this.assertReportClosureReady(client, report.id);
      let updated: InspectionReport;
      try {
        updated = await client.inspectionReport.update({
          where: { id: report.id, version: input.version },
          data: {
            status: next as InspectionReport['status'],
            version: { increment: 1 },
            completedAt: next === 'COMPLETED' ? new Date() : report.completedAt,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw new ConflictException('Inspection was modified by another request');
        }
        throw error;
      }
      await this.appendEvent(client, context, meta, {
        entityType: 'inspection',
        entityId: report.id,
        reportId: report.id,
        eventType: `Inspection${next.charAt(0) + next.slice(1).toLowerCase()}`,
        previousStatus: report.status,
        newStatus: next,
        organizationId: report.organizationId,
        idempotencyKey,
        fingerprint,
        payload: input,
        action: AuditAction.INSPECTION_UPDATED,
      });
      return this.reportRecord(updated);
    });
  }

  async listFindings(query: InspectionFindingFilterInput, context: AccessContext) {
    const clauses: Prisma.InspectionFindingWhereInput[] = [inspectionFindingWhere(context)];
    if (!query.includeDemo) clauses.push({ report: { isDemo: false } });
    if (query.reportId) clauses.push({ reportId: query.reportId });
    if (query.severity) clauses.push({ severity: query.severity });
    if (query.status) clauses.push({ status: query.status });
    const where: Prisma.InspectionFindingWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.inspectionFinding.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.inspectionFinding.count({ where }),
    ]);
    return { items: items.map((item) => this.findingRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async createFinding(
    reportId: string,
    input: CreateInspectionFindingInput,
    context: AccessContext,
    meta: RequestMeta,
    idempotencyKey?: string,
  ) {
    const fingerprint = this.hash({ reportId, ...input, actorId: context.user.id });
    try {
      return await this.prisma.$transaction(async (client) => {
        const report = await this.scopedReport(client, reportId, context);
        await this.lockReport(client, report.id);
        const replay = await this.findReplay(client, 'finding-create', report.id, idempotencyKey, fingerprint);
        if (replay) return this.findingRecord(await this.scopedFinding(client, replay.entityId, context));
        this.assertOpenReport(report.status);
        await this.assertFindingCategory(client, input.category, report.isDemo);
        const finding = await client.inspectionFinding.create({
          data: {
            reportId: report.id,
            category: input.category,
            severity: input.severity,
            description: input.description,
            ruleReference: input.ruleReference,
            isDemo: report.isDemo,
          },
        });
        await this.appendEvent(client, context, meta, {
          entityType: 'finding-create',
          entityId: finding.id,
          scopeId: report.id,
          reportId: report.id,
          eventType: 'InspectionFindingCreated',
          newStatus: finding.status,
          organizationId: report.organizationId,
          idempotencyKey,
          fingerprint,
          payload: input,
          action: AuditAction.GOVERNMENT_INTERVENTION,
        });
        return this.findingRecord(finding);
      });
    } catch (error) {
      if (idempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const report = await this.scopedReport(this.prisma, reportId, context);
        const replay = await this.findReplay(this.prisma, 'finding-create', report.id, idempotencyKey, fingerprint);
        if (replay) return this.findingRecord(await this.scopedFinding(this.prisma, replay.entityId, context));
      }
      throw error;
    }
  }

  async findingAction(
    id: string,
    action: string,
    input: { version: number; metadata: Metadata },
    context: AccessContext,
    meta: RequestMeta,
    idempotencyKey?: string,
  ) {
    const fingerprint = this.hash({ id, action, metadata: input.metadata, actorId: context.user.id });
    return this.prisma.$transaction(async (client) => {
      const finding = await this.scopedFinding(client, id, context);
      const report = await this.scopedReport(client, finding.reportId, context);
      await this.lockReport(client, report.id);
      await this.lockFinding(client, finding.id);
      const replay = await this.findReplay(client, 'finding', finding.id, idempotencyKey, fingerprint);
      if (replay) return this.findingRecord(finding);
      this.assertOpenReport(report.status);
      const next = FINDING_ACTION_STATUS[action] ?? action.toUpperCase();
      if (!FINDING_TRANSITIONS[finding.status]?.includes(next)) {
        throw new BadRequestException(`Cannot ${action} a finding in status ${finding.status}`);
      }
      if (next === 'RESOLVED') await this.assertFindingClosureReady(client, finding.id);
      let updated: InspectionFinding;
      try {
        updated = await client.inspectionFinding.update({
          where: { id: finding.id, version: input.version },
          data: { status: next as InspectionFinding['status'], version: { increment: 1 } },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw new ConflictException('Finding was modified by another request');
        }
        throw error;
      }
      await this.appendEvent(client, context, meta, {
        entityType: 'finding',
        entityId: finding.id,
        reportId: report.id,
        eventType: `Finding${next.charAt(0) + next.slice(1).toLowerCase()}`,
        previousStatus: finding.status,
        newStatus: next,
        organizationId: report.organizationId,
        idempotencyKey,
        fingerprint,
        payload: input,
        action: AuditAction.GOVERNMENT_INTERVENTION,
      });
      return this.findingRecord(updated);
    });
  }

  async listCorrectiveActions(query: CorrectiveActionFilterInput, context: AccessContext) {
    const clauses: Prisma.CorrectiveActionWhereInput[] = [correctiveActionWhere(context)];
    if (!query.includeDemo) clauses.push({ finding: { report: { isDemo: false } } });
    if (query.findingId) clauses.push({ findingId: query.findingId });
    if (query.status) clauses.push({ status: query.status });
    const where: Prisma.CorrectiveActionWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.correctiveAction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.correctiveAction.count({ where }),
    ]);
    return { items: items.map((item) => this.correctiveActionRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async createCorrectiveAction(
    findingId: string,
    input: CreateCorrectiveActionInput,
    context: AccessContext,
    meta: RequestMeta,
    idempotencyKey?: string,
  ) {
    const fingerprint = this.hash({ findingId, ...input, actorId: context.user.id });
    try {
      return await this.prisma.$transaction(async (client) => {
        const finding = await this.scopedFinding(client, findingId, context);
        const report = await this.scopedReport(client, finding.reportId, context);
        await this.lockReport(client, report.id);
        await this.lockFinding(client, finding.id);
        const replay = await this.findReplay(client, 'corrective-action-create', finding.id, idempotencyKey, fingerprint);
        if (replay) return this.correctiveActionRecord(await this.scopedCorrectiveAction(client, replay.entityId, context));
        this.assertOpenReport(report.status);
        if (finding.status === 'CLOSED') throw new BadRequestException('Cannot add actions to a closed finding');
        if (input.assignedToId) await this.assertAssignee(client, input.assignedToId, report.organizationId);
        const dueAt = input.dueAt ? new Date(input.dueAt) : null;
        const action = await client.correctiveAction.create({
          data: {
            findingId: finding.id,
            description: input.description,
            assignedToId: input.assignedToId,
            dueAt,
            status: dueAt && dueAt < new Date() ? 'OVERDUE' : 'REQUESTED',
            isDemo: report.isDemo,
          },
        });
        await this.appendEvent(client, context, meta, {
          entityType: 'corrective-action-create',
          entityId: action.id,
          scopeId: finding.id,
          reportId: report.id,
          eventType: 'CorrectiveActionRequested',
          newStatus: action.status,
          organizationId: report.organizationId,
          idempotencyKey,
          fingerprint,
          payload: input,
          action: AuditAction.GOVERNMENT_INTERVENTION,
        });
        return this.correctiveActionRecord(action);
      });
    } catch (error) {
      if (idempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const finding = await this.scopedFinding(this.prisma, findingId, context);
        const replay = await this.findReplay(this.prisma, 'corrective-action-create', finding.id, idempotencyKey, fingerprint);
        if (replay) return this.correctiveActionRecord(await this.scopedCorrectiveAction(this.prisma, replay.entityId, context));
      }
      throw error;
    }
  }

  async correctiveActionAction(
    id: string,
    action: string,
    input: { version: number; metadata: Metadata },
    context: AccessContext,
    meta: RequestMeta,
    idempotencyKey?: string,
  ) {
    const fingerprint = this.hash({ id, action, metadata: input.metadata, actorId: context.user.id });
    return this.prisma.$transaction(async (client) => {
      const current = await this.scopedCorrectiveAction(client, id, context);
      const finding = await this.scopedFinding(client, current.findingId, context);
      const report = await this.scopedReport(client, finding.reportId, context);
      await this.lockReport(client, report.id);
      await this.lockFinding(client, finding.id);
      const replay = await this.findReplay(client, 'corrective-action', current.id, idempotencyKey, fingerprint);
      if (replay) return this.correctiveActionRecord(current);
      this.assertOpenReport(report.status);
      const next = CORRECTIVE_ACTION_STATUS[action] ?? action.toUpperCase();
      if (!CORRECTIVE_ACTION_TRANSITIONS[current.status]?.includes(next)) {
        throw new BadRequestException(`Cannot ${action} a corrective action in status ${current.status}`);
      }
      let updated: CorrectiveAction;
      try {
        updated = await client.correctiveAction.update({
          where: { id: current.id, version: input.version },
          data: {
            status: next as CorrectiveAction['status'],
            version: { increment: 1 },
            completedAt: next === 'COMPLETED' ? new Date() : current.completedAt,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw new ConflictException('Corrective action was modified by another request');
        }
        throw error;
      }
      await this.appendEvent(client, context, meta, {
        entityType: 'corrective-action',
        entityId: current.id,
        reportId: report.id,
        eventType: `CorrectiveAction${next.charAt(0) + next.slice(1).toLowerCase()}`,
        previousStatus: current.status,
        newStatus: next,
        organizationId: report.organizationId,
        idempotencyKey,
        fingerprint,
        payload: input,
        action: AuditAction.GOVERNMENT_INTERVENTION,
      });
      return this.correctiveActionRecord(updated);
    });
  }

  async listEvents(query: InspectionEventFilterInput, context: AccessContext) {
    if (!query.reportId) throw new BadRequestException('reportId is required');
    const report = await this.scopedReport(this.prisma, query.reportId, context);
    if (!query.includeDemo && report.isDemo) throw new BadRequestException('Demo inspection events require includeDemo=true');
    const clauses: Prisma.InspectionEventWhereInput[] = [{ reportId: report.id }];
    if (query.entityType) clauses.push({ entityType: query.entityType });
    const where: Prisma.InspectionEventWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.inspectionEvent.findMany({
        where,
        orderBy: { createdAt: query.sort === 'createdAt:asc' ? 'asc' : 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.inspectionEvent.count({ where }),
    ]);
    return {
      items: items.map((item) => ({
        id: item.id,
        entityType: item.entityType,
        entityId: item.entityId,
        eventType: item.eventType,
        previousStatus: item.previousStatus,
        newStatus: item.newStatus,
        actorId: item.actorId,
        organizationId: item.organizationId,
        metadata: (() => {
          const metadata = { ...((item.metadata ?? {}) as Metadata) };
          delete metadata.fingerprint;
          return metadata;
        })(),
        createdAt: item.createdAt.toISOString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  private async resolveTarget(client: Client, input: CreateInspectionReportInput, context: AccessContext): Promise<TargetResolution> {
    const organizationIds: string[] = [];
    const demoFlags: boolean[] = [];
    if (input.organizationId) {
      const organization = await client.organization.findUnique({ where: { id: input.organizationId } });
      if (!organization) throw new NotFoundException('Organization not found');
      const accessible = await client.organization.count({
        where: { AND: [inspectionOrganizationWhere(context), { id: organization.id }] },
      });
      if (accessible !== 1) throw new NotFoundException('Organization is outside your inspection scope');
      organizationIds.push(organization.id);
      demoFlags.push(organization.isDemo);
    }
    if (input.manifestId) {
      const manifest = await client.manifest.findUnique({ where: { id: input.manifestId } });
      if (!manifest) throw new NotFoundException('Manifest not found');
      const accessible = await client.manifest.count({
        where: { AND: [{ id: manifest.id }, manifestWhere(context)] },
      });
      if (accessible !== 1) throw new NotFoundException('Manifest is outside your inspection scope');
      organizationIds.push(manifest.producerOrganizationId);
      demoFlags.push(manifest.isDemo);
    }
    if (input.facilityId) {
      const facility = await client.treatmentFacility.findUnique({ where: { id: input.facilityId } });
      if (!facility) throw new NotFoundException('Treatment facility not found');
      const accessible = await client.treatmentFacility.count({
        where: { AND: [{ id: facility.id }, treatmentFacilityWhere(context)] },
      });
      if (accessible !== 1) throw new NotFoundException('Treatment facility is outside your inspection scope');
      organizationIds.push(facility.organizationId);
      demoFlags.push(facility.isDemo);
    }
    const uniqueOrganizations = new Set(organizationIds);
    if (uniqueOrganizations.size !== 1) throw new BadRequestException('All inspection targets must belong to the same organization');
    const organizationId = organizationIds.at(0)!;
    const organization = await client.organization.findUnique({ where: { id: organizationId } });
    if (!organization) throw new NotFoundException('Organization not found');
    return { organizationId, isDemo: organization.isDemo || demoFlags.some(Boolean) };
  }

  private async lockReport(client: Client, id: string): Promise<void> {
    await client.$queryRawUnsafe('SELECT id FROM "InspectionReport" WHERE id = $1 FOR UPDATE', id);
  }

  private async lockFinding(client: Client, id: string): Promise<void> {
    await client.$queryRawUnsafe('SELECT id FROM "InspectionFinding" WHERE id = $1 FOR UPDATE', id);
  }

  private async scopedReport(client: Client, id: string, context: AccessContext): Promise<ReportRow> {
    const report = await client.inspectionReport.findFirst({ where: { AND: [inspectionWhere(context), { id }] } });
    if (!report) throw new NotFoundException('Inspection report not found');
    return report;
  }

  private async scopedFinding(client: Client, id: string, context: AccessContext): Promise<InspectionFinding> {
    const finding = await client.inspectionFinding.findFirst({ where: { AND: [inspectionFindingWhere(context), { id }] } });
    if (!finding) throw new NotFoundException('Inspection finding not found');
    return finding;
  }

  private async scopedCorrectiveAction(client: Client, id: string, context: AccessContext): Promise<CorrectiveAction> {
    const action = await client.correctiveAction.findFirst({ where: { AND: [correctiveActionWhere(context), { id }] } });
    if (!action) throw new NotFoundException('Corrective action not found');
    return action;
  }

  private async assertAssignee(client: Client, userId: string, organizationId: string | null): Promise<void> {
    const user = await client.user.findUnique({
      where: { id: userId },
      include: { memberships: true, governmentRoles: true },
    });
    if (!user) throw new NotFoundException('Assignee not found');
    if (user.governmentRoles.length > 0) return;
    if (!organizationId || !user.memberships.some((membership) => membership.organizationId === organizationId && membership.status === 'ACTIVE')) {
      throw new BadRequestException('Assignee must be an active member of the inspection organization');
    }
  }

  private assertOpenReport(status: string): void {
    if (!['DRAFT', 'SCHEDULED', 'IN_PROGRESS'].includes(status)) {
      throw new BadRequestException('Inspection is closed');
    }
  }

  private async assertFindingCategory(client: Client, code: string, reportIsDemo: boolean): Promise<void> {
    const category = await client.inspectionFindingCategory.findUnique({ where: { code } });
    if (!category || !category.isActive) throw new BadRequestException('Unknown or inactive finding category');
    if (category.isDemo !== reportIsDemo) throw new BadRequestException('Finding category is not valid for this inspection');
  }

  private async assertReportClosureReady(client: Client, reportId: string): Promise<void> {
    const openFindings = await client.inspectionFinding.count({
      where: { reportId, status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
    });
    const openActions = await client.correctiveAction.count({
      where: { finding: { reportId }, status: { in: ['REQUESTED', 'IN_PROGRESS', 'OVERDUE', 'COMPLETED'] } },
    });
    if (openFindings > 0 || openActions > 0) {
      throw new BadRequestException('All findings and corrective actions must be resolved before completing an inspection');
    }
  }

  private async assertFindingClosureReady(client: Client, findingId: string): Promise<void> {
    const openActions = await client.correctiveAction.count({
      where: { findingId, status: { in: ['REQUESTED', 'IN_PROGRESS', 'OVERDUE', 'COMPLETED'] } },
    });
    if (openActions > 0) throw new BadRequestException('All corrective actions must be verified before resolving a finding');
  }

  private async findReplay(
    client: Client,
    entityType: string,
    entityId: string,
    idempotencyKey: string | undefined,
    fingerprint: string,
  ): Promise<InspectionEvent | null> {
    if (!idempotencyKey) return null;
    const event = await client.inspectionEvent.findUnique({
      where: { entityType_scopeId_idempotencyKey: { entityType, scopeId: entityId, idempotencyKey } },
    });
    if (!event) return null;
    if ((event.metadata as Metadata)?.fingerprint !== fingerprint) {
      throw new ConflictException('Idempotency key was reused with a different inspection payload');
    }
    return event;
  }

  private async appendEvent(
    client: Client,
    context: AccessContext,
    meta: RequestMeta,
    options: {
      entityType: string;
      entityId: string;
      scopeId?: string;
      reportId: string;
      eventType: string;
      previousStatus?: string | null;
      newStatus?: string | null;
      organizationId: string | null;
      idempotencyKey?: string;
      fingerprint: string;
      payload: Metadata;
      action: AuditAction;
    },
  ): Promise<void> {
    const eventPayload: Metadata = { ...options.payload, fingerprint: options.fingerprint };
    await client.inspectionEvent.create({
      data: {
        entityType: options.entityType,
        entityId: options.entityId,
        scopeId: options.scopeId ?? options.entityId,
        reportId: options.reportId,
        eventType: options.eventType,
        previousStatus: options.previousStatus ?? null,
        newStatus: options.newStatus ?? null,
        actorId: context.user.id,
        organizationId: options.organizationId,
        metadata: eventPayload as Prisma.InputJsonValue,
        idempotencyKey: options.idempotencyKey ?? null,
      },
    });
    await client.auditLog.create({
      data: {
        action: options.action,
        entityType: 'inspection',
        entityId: options.entityId,
        actorId: context.user.id,
        ...(options.organizationId ? { organizationId: options.organizationId } : {}),
        metadata: { eventType: options.eventType, reportId: options.reportId } as Prisma.InputJsonValue,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      },
    });
    await client.$executeRaw`SELECT set_config('app.outbox', 'on', true)`;
    await client.outboxEvent.create({
      data: {
        aggregateType: 'inspection',
        aggregateId: options.entityId,
        eventType: options.eventType,
        payload: eventPayload as Prisma.InputJsonValue,
      },
    });
  }

  private hash(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }

  private reportRecord(report: ReportRow) {
    return {
      id: report.id,
      reference: report.reference,
      inspectorId: report.inspectorId,
      organizationId: report.organizationId,
      manifestId: report.manifestId,
      facilityId: report.facilityId,
      status: report.status,
      scheduledAt: report.scheduledAt?.toISOString() ?? null,
      completedAt: report.completedAt?.toISOString() ?? null,
      summary: report.summary,
      version: report.version,
      isDemo: report.isDemo,
      createdAt: report.createdAt.toISOString(),
      updatedAt: report.updatedAt.toISOString(),
      ...(report.findings ? { findings: report.findings.map((finding) => this.findingRecord(finding)) } : {}),
    };
  }

  private findingRecord(finding: FindingRow) {
    return {
      id: finding.id,
      reportId: finding.reportId,
      category: finding.category,
      severity: finding.severity,
      description: finding.description,
      ruleReference: finding.ruleReference,
      status: finding.status,
      version: finding.version,
      isDemo: finding.isDemo,
      createdAt: finding.createdAt.toISOString(),
      updatedAt: finding.updatedAt.toISOString(),
      ...(finding.correctiveActions
        ? { correctiveActions: finding.correctiveActions.map((action) => this.correctiveActionRecord(action)) }
        : {}),
    };
  }

  private correctiveActionRecord(action: CorrectiveAction) {
    return {
      id: action.id,
      findingId: action.findingId,
      description: action.description,
      assignedToId: action.assignedToId,
      dueAt: action.dueAt?.toISOString() ?? null,
      status: action.status,
      completedAt: action.completedAt?.toISOString() ?? null,
      version: action.version,
      isDemo: action.isDemo,
      createdAt: action.createdAt.toISOString(),
      updatedAt: action.updatedAt.toISOString(),
    };
  }
}
