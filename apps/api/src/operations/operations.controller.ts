import { BadRequestException, Body, Controller, Get, Headers, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  collectionActionSchemas,
  collectionAssignmentFilterSchema,
  collectionPlanFilterSchema,
  createCollectionAssignmentSchema,
  createCollectionPlanSchema,
  createDriverSchema,
  createGpsLocationSchema,
  createIncidentSchema,
  createTransportAssignmentSchema,
  createVehicleSchema,
  driverFilterSchema,
  gpsLocationFilterSchema,
  idempotencyKeySchema,
  incidentActionSchemas,
  incidentFilterSchema,
  transportActionSchemas,
  transportAssignmentFilterSchema,
  transportEventFilterSchema,
  vehicleFilterSchema,
  type CollectionAssignmentFilterInput,
  type CollectionPlanFilterInput,
  type CreateCollectionAssignmentInput,
  type CreateCollectionPlanInput,
  type CreateDriverInput,
  type CreateGpsLocationInput,
  type CreateIncidentInput,
  type CreateTransportAssignmentInput,
  type CreateVehicleInput,
  type DriverFilterInput,
  type GpsLocationFilterInput,
  type IncidentFilterInput,
  type OperationalActionInput,
  type TransportAssignmentFilterInput,
  type TransportEventFilterInput,
  type VehicleFilterInput,
} from '@wtp/shared-validation';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import type { AccessContext } from '../identity/access/access.types';
import { RequirePermissions } from '../identity/access/decorators';
import { Access } from '../identity/access/request.decorators';
import { requestMeta } from '../identity/auth/request-meta';
import { OperationsService } from './operations.service';

function headerIdempotencyKey(headers: Record<string, string | string[] | undefined>): string | undefined {
  const raw = headers['idempotency-key'];
  if (raw === undefined) return undefined;
  return idempotencyKeySchema.parse(Array.isArray(raw) ? raw[0] : raw);
}

@Controller()
export class OperationsController {
  constructor(private readonly operations: OperationsService) {}

  @Post('collections/plans')
  @RequirePermissions('collection:manage')
  createPlan(
    @Body(zodPipe(createCollectionPlanSchema)) body: CreateCollectionPlanInput,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.operations.createPlan(body, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('collections/plans')
  @RequirePermissions('collection:read')
  listPlans(
    @Query(zodPipe(collectionPlanFilterSchema)) query: CollectionPlanFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.operations.listPlans(query, this.access(access));
  }

  @Get('collections/assignments')
  @RequirePermissions('collection:read')
  listCollectionAssignments(
    @Query(zodPipe(collectionAssignmentFilterSchema)) query: CollectionAssignmentFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.operations.listCollectionAssignments(query, this.access(access));
  }

  @Post('collections/plans/:id/assignments')
  @RequirePermissions('collection:manage')
  createCollectionAssignment(
    @Param('id') id: string,
    @Body(zodPipe(createCollectionAssignmentSchema)) body: CreateCollectionAssignmentInput,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.operations.createCollectionAssignment(id, body, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('collections/plans/:id/events')
  @RequirePermissions('collection:read')
  collectionEvents(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.operations.listCollectionEvents(id, this.access(access));
  }

  @Get('collections/plans/:id')
  @RequirePermissions('collection:read')
  findPlan(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.operations.findPlan(id, this.access(access));
  }

  @Post('collections/plans/:id/:action')
  @RequirePermissions('collection:manage')
  collectionAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    const input = this.parseAction(collectionActionSchemas, action, body);
    return this.operations.collectionAction(id, action, input, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Post('transport/assignments')
  @RequirePermissions('transport:manage')
  createTransportAssignment(
    @Body(zodPipe(createTransportAssignmentSchema)) body: CreateTransportAssignmentInput,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.operations.createTransportAssignment(body, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('transport/assignments')
  @RequirePermissions('transport:read')
  listTransportAssignments(
    @Query(zodPipe(transportAssignmentFilterSchema)) query: TransportAssignmentFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.operations.listTransportAssignments(query, this.access(access));
  }

  @Get('transport/events')
  @RequirePermissions('transport:read')
  listTransportEvents(
    @Query(zodPipe(transportEventFilterSchema)) query: TransportEventFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.operations.listTransportEvents(query, this.access(access));
  }

  @Get('transport/assignments/:id')
  @RequirePermissions('transport:read')
  findTransportAssignment(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.operations.findTransportAssignment(id, this.access(access));
  }

  @Post('transport/assignments/:id/:action')
  @RequirePermissions('transport:manage')
  transportAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    const input = this.parseAction(transportActionSchemas, action, body);
    return this.operations.transportAction(id, action, input, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Post('drivers')
  @RequirePermissions('driver:manage')
  createDriver(
    @Body(zodPipe(createDriverSchema)) body: CreateDriverInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.operations.createDriver(body, this.access(access), requestMeta(request!));
  }

  @Get('drivers')
  @RequirePermissions('driver:read')
  listDrivers(@Query(zodPipe(driverFilterSchema)) query: DriverFilterInput, @Access() access?: AccessContext) {
    return this.operations.listDrivers(query, this.access(access));
  }

  @Post('vehicles')
  @RequirePermissions('transport:manage')
  createVehicle(
    @Body(zodPipe(createVehicleSchema)) body: CreateVehicleInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.operations.createVehicle(body, this.access(access), requestMeta(request!));
  }

  @Get('vehicles')
  @RequirePermissions('transport:read')
  listVehicles(@Query(zodPipe(vehicleFilterSchema)) query: VehicleFilterInput, @Access() access?: AccessContext) {
    return this.operations.listVehicles(query, this.access(access));
  }

  @Post('gps/locations')
  @RequirePermissions('transport:read')
  createGpsLocation(
    @Body(zodPipe(createGpsLocationSchema)) body: CreateGpsLocationInput,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.operations.createGpsLocation(body, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('gps/locations')
  @RequirePermissions('transport:read')
  listGpsLocations(
    @Query(zodPipe(gpsLocationFilterSchema)) query: GpsLocationFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.operations.listGpsLocations(query, this.access(access));
  }

  @Post('incidents')
  @RequirePermissions('incident:manage')
  createIncident(
    @Body(zodPipe(createIncidentSchema)) body: CreateIncidentInput,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.operations.createIncident(body, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  @Get('incidents')
  @RequirePermissions('incident:read')
  listIncidents(@Query(zodPipe(incidentFilterSchema)) query: IncidentFilterInput, @Access() access?: AccessContext) {
    return this.operations.listIncidents(query, this.access(access));
  }

  @Get('incidents/:id')
  @RequirePermissions('incident:read')
  findIncident(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.operations.findIncident(id, this.access(access));
  }

  @Post('incidents/:id/:action')
  @RequirePermissions('incident:manage')
  incidentAction(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    const input = this.parseAction(incidentActionSchemas, action, body);
    return this.operations.incidentAction(id, action, input, this.access(access), requestMeta(request!), headerIdempotencyKey(headers));
  }

  private parseAction(schemas: Record<string, { parse: (value: unknown) => unknown }>, action: string, body: unknown): OperationalActionInput {
    const schema = schemas[action];
    if (!schema) throw new BadRequestException(`Unknown operational action: ${action}`);
    return schema.parse(body) as OperationalActionInput;
  }

  private access(access?: AccessContext): AccessContext {
    if (!access) throw new BadRequestException('Access context unavailable');
    return access;
  }
}
