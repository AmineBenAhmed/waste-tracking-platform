import { BadRequestException, Body, Controller, Get, Headers, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { ZodTypeAny } from 'zod';
import type {
  CorrectiveActionFilterInput,
  CreateCorrectiveActionInput,
  CreateInspectionFindingInput,
  CreateInspectionReportInput,
  InspectionEventFilterInput,
  InspectionFindingCategoryFilterInput,
  InspectionFindingFilterInput,
  InspectionFilterInput,
} from '@wtp/shared-validation';
import {
  correctiveActionActionSchemas,
  correctiveActionFilterSchema,
  createCorrectiveActionSchema,
  createInspectionFindingSchema,
  createInspectionReportSchema,
  findingActionSchemas,
  idempotencyKeySchema,
  inspectionActionSchemas,
  inspectionEventFilterSchema,
  inspectionFindingCategoryFilterSchema,
  inspectionFindingFilterSchema,
  inspectionFilterSchema,
} from '@wtp/shared-validation';
import type { AccessContext } from '../identity/access/access.types';
import { RequirePermissions } from '../identity/access/decorators';
import { Access } from '../identity/access/request.decorators';
import { requestMeta } from '../identity/auth/request-meta';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import { InspectionsService } from './inspections.service';

type ActionInput = { version: number; metadata: Record<string, unknown> };

function headerIdempotencyKey(headers: Record<string, string | string[] | undefined>): string | undefined {
  const raw = headers['idempotency-key'];
  if (raw === undefined) return undefined;
  return idempotencyKeySchema.parse(Array.isArray(raw) ? raw[0] : raw);
}

@Controller()
export class InspectionsController {
  constructor(private readonly inspections: InspectionsService) {}

  @Get('inspections')
  @RequirePermissions('inspection:read')
  listReports(@Query(zodPipe(inspectionFilterSchema)) query: InspectionFilterInput, @Access() access?: AccessContext) {
    return this.inspections.listReports(query, this.access(access));
  }

  @Post('inspections')
  @RequirePermissions('inspection:manage')
  createReport(
    @Body(zodPipe(createInspectionReportSchema)) body: CreateInspectionReportInput,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.inspections.createReport(body, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('inspection-finding-categories')
  @RequirePermissions('inspection:read')
  findingCategories(
    @Query(zodPipe(inspectionFindingCategoryFilterSchema)) query: InspectionFindingCategoryFilterInput,
  ) {
    return this.inspections.listFindingCategories(query);
  }

  @Get('inspections/:id')
  @RequirePermissions('inspection:read')
  findReport(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.inspections.findReport(id, this.access(access));
  }

  @Get('inspections/:id/findings')
  @RequirePermissions('inspection:read')
  listFindings(
    @Param('id') id: string,
    @Query(zodPipe(inspectionFindingFilterSchema)) query: InspectionFindingFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.inspections.listFindings({ ...query, reportId: id }, this.access(access));
  }

  @Post('inspections/:id/findings')
  @RequirePermissions('inspection:manage')
  createFinding(
    @Param('id') id: string,
    @Body(zodPipe(createInspectionFindingSchema)) body: CreateInspectionFindingInput,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.inspections.createFinding(id, body, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Post('inspections/:id/:action')
  @RequirePermissions('inspection:manage')
  inspectionAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    const input = this.parseAction(inspectionActionSchemas, action, body);
    return this.inspections.inspectionAction(id, action, input, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('findings')
  @RequirePermissions('inspection:read')
  allFindings(@Query(zodPipe(inspectionFindingFilterSchema)) query: InspectionFindingFilterInput, @Access() access?: AccessContext) {
    return this.inspections.listFindings(query, this.access(access));
  }

  @Post('findings/:id/corrective-actions')
  @RequirePermissions('inspection:manage')
  createCorrectiveAction(
    @Param('id') id: string,
    @Body(zodPipe(createCorrectiveActionSchema)) body: CreateCorrectiveActionInput,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.inspections.createCorrectiveAction(id, body, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Post('findings/:id/:action')
  @RequirePermissions('inspection:manage')
  findingAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    const input = this.parseAction(findingActionSchemas, action, body);
    return this.inspections.findingAction(id, action, input, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('corrective-actions')
  @RequirePermissions('inspection:read')
  correctiveActions(
    @Query(zodPipe(correctiveActionFilterSchema)) query: CorrectiveActionFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.inspections.listCorrectiveActions(query, this.access(access));
  }

  @Post('corrective-actions/:id/:action')
  @RequirePermissions('inspection:manage')
  correctiveActionAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    const input = this.parseAction(correctiveActionActionSchemas, action, body);
    return this.inspections.correctiveActionAction(id, action, input, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('inspection-events')
  @RequirePermissions('inspection:read')
  events(@Query(zodPipe(inspectionEventFilterSchema)) query: InspectionEventFilterInput, @Access() access?: AccessContext) {
    return this.inspections.listEvents(query, this.access(access));
  }

  private parseAction(schemas: Record<string, ZodTypeAny>, action: string, body: unknown): ActionInput {
    const schema = schemas[action];
    if (!schema) throw new BadRequestException(`Unknown inspection action: ${action}`);
    return schema.parse(body) as ActionInput;
  }

  private access(access?: AccessContext): AccessContext {
    if (!access) throw new BadRequestException('Access context unavailable');
    return access;
  }
}
