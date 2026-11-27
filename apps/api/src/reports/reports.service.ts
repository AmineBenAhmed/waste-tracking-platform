import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type {
  CountByKey,
  DashboardOverview,
  QuantityByUnit,
  ReportCoverage,
  ReportExportResult,
  ReportExportRow,
  ReportScope,
} from '@wtp/shared-types';
import type { ReportExportInput, ReportFilterInput } from '@wtp/shared-validation';
import type { AccessContext } from '../identity/access/access.types';
import { PrismaService } from '../common/prisma/prisma.service';
import { collectionAssignmentWhere, collectionPlanWhere, incidentWhere, transportAssignmentWhere } from '../operations/operations-policy';
import { correctiveActionWhere, inspectionFindingWhere, inspectionWhere } from '../inspections/inspection-policy';
import { treatmentCertificateWhere } from '../treatment/treatment-policy';
import { reportManifestWhere, reportOrganizationWhere, reportScope } from './report-policy';

const EXPORT_LIMIT = 1000;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(query: ReportFilterInput, context: AccessContext): Promise<DashboardOverview> {
    const scope = reportScope(context);
    const generatedAt = new Date().toISOString();
    const createdAt = this.createdAtFilter(query);
    const demo = this.demoFilter(query.includeDemo);
    const manifestScope = { AND: [reportManifestWhere(context, query), ...(createdAt ? [{ createdAt }] : []), demo.manifest] };
    const organizationScope = reportOrganizationWhere(context, query);
    const collectionScope = { AND: [collectionPlanWhere(context), ...(createdAt ? [{ createdAt }] : []), demo.own] };
    const collectionAssignmentScope = { AND: [collectionAssignmentWhere(context), ...(createdAt ? [{ createdAt }] : []), demo.own] };
    const transportScope = { AND: [transportAssignmentWhere(context), ...(createdAt ? [{ createdAt }] : []), demo.own] };
    const incidentScope = { AND: [incidentWhere(context), ...(createdAt ? [{ createdAt }] : []), demo.own] };
    const inspectionScope = { AND: [inspectionWhere(context), ...(createdAt ? [{ createdAt }] : []), demo.own] };
    const findingScope = { AND: [inspectionFindingWhere(context), ...(createdAt ? [{ createdAt }] : []), demo.finding] };
    const actionScope = { AND: [correctiveActionWhere(context), ...(createdAt ? [{ createdAt }] : []), demo.action] };
    const certificateScope = {
      AND: [treatmentCertificateWhere(context), ...(createdAt ? [{ createdAt }] : []), { operation: { manifest: demo.manifest } }],
    };

    const [
      organizations,
      manifests,
      closedManifests,
      collectionPlans,
      collectionAssignments,
      transportAssignments,
      incidents,
      inspections,
      openFindings,
      verifiedActions,
      treatmentCertificates,
      statusGroups,
      wasteGroups,
      unitGroups,
      inspectionGroups,
      severityGroups,
      coverage,
    ] = await Promise.all([
      this.prisma.organization.count({ where: { AND: [organizationScope, { deletedAt: null }, demo.own] } }),
      this.prisma.manifest.count({ where: manifestScope }),
      this.prisma.manifest.count({ where: { AND: [manifestScope, { status: 'CLOSED' }] } }),
      this.prisma.collectionPlan.count({ where: collectionScope }),
      this.prisma.collectionAssignment.count({ where: collectionAssignmentScope }),
      this.prisma.transportAssignment.count({ where: transportScope }),
      this.prisma.incident.count({ where: incidentScope }),
      this.prisma.inspectionReport.count({ where: inspectionScope }),
      this.prisma.inspectionFinding.count({ where: { AND: [findingScope, { status: { in: ['OPEN', 'ACKNOWLEDGED'] } }] } }),
      this.prisma.correctiveAction.count({ where: { AND: [actionScope, { status: 'VERIFIED' }] } }),
      this.prisma.treatmentCertificate.count({ where: certificateScope }),
      this.prisma.manifest.groupBy({ by: ['status'], where: manifestScope, _count: { _all: true } }),
      this.prisma.manifest.groupBy({ by: ['wasteCodeId'], where: manifestScope, _count: { _all: true } }),
      this.prisma.manifest.groupBy({ by: ['unitCode'], where: manifestScope, _sum: { quantity: true } }),
      this.prisma.inspectionReport.groupBy({ by: ['status'], where: inspectionScope, _count: { _all: true } }),
      this.prisma.inspectionFinding.groupBy({ by: ['severity'], where: findingScope, _count: { _all: true } }),
      this.coverage(query, context, generatedAt),
    ]);

    const wasteCodes = await this.prisma.wasteCode.findMany({
      where: { id: { in: wasteGroups.map((item) => item.wasteCodeId) } },
      select: { id: true, code: true },
    });
    const wasteCodeById = new Map(wasteCodes.map((item) => [item.id, item.code]));

    return {
      generatedAt,
      scope,
      includeDemo: query.includeDemo,
      totals: {
        organizations,
        manifests,
        closedManifests,
        collectionPlans,
        collectionAssignments,
        transportAssignments,
        incidents,
        inspections,
        openFindings,
        verifiedActions,
        treatmentCertificates,
      },
      manifestsByStatus: this.counts(statusGroups.map((item) => ({ key: item.status, count: item._count._all }))),
      wasteByCode: this.counts(
        wasteGroups.map((item) => ({ key: wasteCodeById.get(item.wasteCodeId) ?? item.wasteCodeId, count: item._count._all })),
      ),
      quantitiesByUnit: this.quantities(unitGroups.map((item) => ({ unitCode: item.unitCode, quantity: item._sum.quantity ?? 0 }))),
      inspectionsByStatus: this.counts(inspectionGroups.map((item) => ({ key: item.status, count: item._count._all }))),
      findingsBySeverity: this.counts(severityGroups.map((item) => ({ key: item.severity, count: item._count._all }))),
      coverage,
    };
  }

  async coverage(query: ReportFilterInput, context: AccessContext, generatedAt = new Date().toISOString()): Promise<ReportCoverage> {
    const createdAt = this.createdAtFilter(query);
    const scopeWhere = { AND: [reportManifestWhere(context, query), ...(createdAt ? [{ createdAt }] : [])] };
    const [totalRecords, demoRecords] = await Promise.all([
      this.prisma.manifest.count({ where: { AND: [scopeWhere, this.demoFilter(query.includeDemo).manifest] } }),
      this.prisma.manifest.count({ where: { AND: [scopeWhere, { isDemo: true }] } }),
    ]);
    const validatedRecords = await this.prisma.manifest.count({
      where: { AND: [scopeWhere, { status: 'CLOSED' }, this.demoFilter(query.includeDemo).manifest] },
    });
    return {
      totalRecords,
      validatedRecords,
      excludedDemoRecords: demoRecords,
      generatedAt,
      scope: reportScope(context),
      includeDemo: query.includeDemo,
      demoRecords,
    };
  }

  async export(query: ReportExportInput, context: AccessContext): Promise<ReportExportResult> {
    const createdAt = this.createdAtFilter(query);
    const scopeWhere = {
      AND: [reportManifestWhere(context, query), ...(createdAt ? [{ createdAt }] : []), this.demoFilter(query.includeDemo).manifest],
    };
    const [rows, total] = await Promise.all([
      this.prisma.manifest.findMany({
        where: scopeWhere,
        orderBy: { createdAt: 'desc' },
        take: EXPORT_LIMIT,
        select: {
          reference: true,
          createdAt: true,
          status: true,
          quantity: true,
          unitCode: true,
          isDemo: true,
          wasteCode: { select: { code: true } },
          producerOrganization: { select: { legalName: true, governorate: true, delegation: true } },
        },
      }),
      this.prisma.manifest.count({ where: scopeWhere }),
    ]);
    return {
      generatedAt: new Date().toISOString(),
      scope: reportScope(context) as ReportScope,
      includeDemo: query.includeDemo,
      truncated: total > rows.length,
      rows: rows.map((row): ReportExportRow => ({
        reference: row.reference,
        createdAt: row.createdAt.toISOString(),
        status: row.status,
        wasteCode: row.wasteCode.code,
        quantity: Number(row.quantity),
        unitCode: row.unitCode,
        producerOrganization: row.producerOrganization.legalName,
        governorate: row.producerOrganization.governorate,
        delegation: row.producerOrganization.delegation,
        isDemo: row.isDemo,
      })),
    };
  }

  private createdAtFilter(query: ReportFilterInput): Prisma.DateTimeFilter | undefined {
    if (!query.from && !query.to) return undefined;
    return {
      ...(query.from ? { gte: new Date(query.from) } : {}),
      ...(query.to ? { lte: new Date(query.to) } : {}),
    };
  }

  private demoFilter(includeDemo: boolean) {
    return {
      own: includeDemo ? {} : { isDemo: false },
      manifest: includeDemo ? {} : { isDemo: false },
      finding: includeDemo ? {} : { isDemo: false, report: { isDemo: false } },
      action: includeDemo
        ? {}
        : { isDemo: false, finding: { isDemo: false, report: { isDemo: false } } },
    };
  }

  private counts(items: CountByKey[]): CountByKey[] {
    return items
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  }

  private quantities(items: { unitCode: string; quantity: Prisma.Decimal | number }[]): QuantityByUnit[] {
    return items
      .map((item) => ({ ...item, quantity: Number(item.quantity) }))
      .filter((item) => Number.isFinite(item.quantity))
      .sort((a, b) => a.unitCode.localeCompare(b.unitCode));
  }
}
