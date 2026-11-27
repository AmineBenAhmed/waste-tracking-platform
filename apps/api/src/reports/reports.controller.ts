import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { ReportExportInput, ReportFilterInput } from '@wtp/shared-validation';
import { reportExportSchema, reportFilterSchema } from '@wtp/shared-validation';
import type { AccessContext } from '../identity/access/access.types';
import { RequirePermissions } from '../identity/access/decorators';
import { Access } from '../identity/access/request.decorators';
import { BadRequestException } from '@nestjs/common';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('overview')
  @RequirePermissions('report:read')
  overview(@Query(zodPipe(reportFilterSchema)) query: ReportFilterInput, @Access() access?: AccessContext) {
    return this.reports.overview(query, this.access(access));
  }

  @Get('coverage')
  @RequirePermissions('report:read')
  coverage(@Query(zodPipe(reportFilterSchema)) query: ReportFilterInput, @Access() access?: AccessContext) {
    return this.reports.coverage(query, this.access(access));
  }

  @Get('export')
  @RequirePermissions('report:read')
  async export(
    @Query(zodPipe(reportExportSchema)) query: ReportExportInput,
    @Res() response: Response,
    @Access() access?: AccessContext,
  ) {
    const result = await this.reports.export(query, this.access(access));
    const filename = `waste-report-${result.generatedAt.slice(0, 10)}.${query.format}`;
    if (query.format === 'json') {
      response
        .setHeader('Content-Type', 'application/json; charset=utf-8')
        .setHeader('Content-Disposition', `attachment; filename="${filename}"`)
        .setHeader('X-Report-Truncated', String(result.truncated))
        .send(JSON.stringify(result));
      return;
    }
    response
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader('Content-Disposition', `attachment; filename="${filename}"`)
      .setHeader('X-Report-Truncated', String(result.truncated))
      .send(this.csv(result.rows));
  }

  private access(access?: AccessContext): AccessContext {
    if (!access) throw new BadRequestException('Access context unavailable');
    return access;
  }

  private csv(rows: { reference: string; createdAt: string; status: string; wasteCode: string; quantity: number; unitCode: string; producerOrganization: string; governorate: string; delegation: string | null; isDemo: boolean }[]): string {
    const header = ['reference', 'createdAt', 'status', 'wasteCode', 'quantity', 'unitCode', 'producerOrganization', 'governorate', 'delegation', 'isDemo'];
    const lines = rows.map((row) =>
      header
        .map((key) => this.escapeCsv(String(row[key as keyof typeof row] ?? '')))
        .join(','),
    );
    return `${header.join(',')}\n${lines.join('\n')}`;
  }

  private escapeCsv(value: string): string {
    const formulaRisk = /^[\t\r=+\-@]/.test(value);
    const normalized = value.replaceAll('\r', ' ').replaceAll('\n', ' ');
    const safeValue = formulaRisk ? `'${normalized}` : normalized;
    return `"${safeValue.replaceAll('"', '""')}"`;
  }
}
