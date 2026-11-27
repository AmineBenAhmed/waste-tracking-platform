import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AuditAction,
  Prisma,
  type CollectionAssignment,
  type CollectionEvent,
  type CollectionPlan,
  type DriverProfile,
  type GpsLocation,
  type Incident,
  type TransportAssignment,
  type TransportEvent,
  type Vehicle,
} from '../generated/prisma/client';
import { randomUUID } from 'node:crypto';
import type {
  CollectionAssignmentRecord,
  CollectionEventRecord,
  CollectionPlanRecord,
  DriverRecord,
  GpsLocationRecord,
  IncidentRecord,
  TransportAssignmentRecord,
  TransportEventRecord,
  VehicleRecord,
} from '@wtp/shared-types';
import type {
  CollectionAssignmentFilterInput,
  CollectionPlanFilterInput,
  CreateCollectionAssignmentInput,
  CreateCollectionPlanInput,
  CreateDriverInput,
  CreateGpsLocationInput,
  CreateIncidentInput,
  CreateTransportAssignmentInput,
  CreateVehicleInput,
  DriverFilterInput,
  GpsLocationFilterInput,
  IncidentFilterInput,
  OperationalActionInput,
  TransportAssignmentFilterInput,
  TransportEventFilterInput,
  VehicleFilterInput,
} from '@wtp/shared-validation';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../common/prisma/prisma.service';
import { OutboxService } from '../common/outbox/outbox.service';
import type { AccessContext } from '../identity/access/access.types';
import { ScopeService } from '../identity/access/scope.service';
import type { RequestMeta } from '../identity/auth/auth.service';
import { manifestWhere } from '../manifests/manifest-policy';
import {
  collectionAssignmentWhere,
  collectionPlanWhere,
  fleetWhere,
  gpsLocationWhere,
  incidentWhere,
  jsonObject,
  transportAssignmentWhere,
} from './operations-policy';

type Client = PrismaService | Prisma.TransactionClient;

@Injectable()
export class OperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async createPlan(input: CreateCollectionPlanInput, context: AccessContext, meta: RequestMeta, headerKey?: string): Promise<CollectionPlanRecord> {
    const key = headerKey ?? input.idempotencyKey ?? randomUUID();
    return this.prisma.$transaction(async (tx) => {
      const replayed = await tx.collectionEvent.findFirst({
        where: { idempotencyKey: key, collectionPlan: collectionPlanWhere(context) },
        include: { collectionPlan: true },
      });
      if (replayed) return this.planRecord(replayed.collectionPlan);

      const establishment = await tx.establishment.findUnique({
        where: { id: input.establishmentId },
        include: { organization: true },
      });
      if (!establishment) throw new NotFoundException('Establishment not found');
      await this.assertManageOrganization(context, establishment.organization, 'collection:manage');

      if (input.manifestId) {
        const manifest = await tx.manifest.findFirst({
          where: { id: input.manifestId, AND: [manifestWhere(context)] },
        });
        if (!manifest || manifest.producerOrganizationId !== establishment.organizationId) {
          throw new BadRequestException('Manifest does not belong to the collection establishment');
        }
      }

      const plan = await tx.collectionPlan.create({
        data: {
          manifestId: input.manifestId,
          organizationId: establishment.organizationId,
          establishmentId: establishment.id,
          status: 'PLANNED',
          scheduledAt: new Date(input.scheduledAt),
          location: input.location,
          notes: input.notes,
          createdById: context.user.id,
          isDemo: establishment.isDemo,
        },
      });
      const payload = { action: 'create', planId: plan.id, status: plan.status, scheduledAt: plan.scheduledAt.toISOString() };
      await tx.collectionEvent.create({
        data: {
          collectionPlanId: plan.id,
          eventType: 'CollectionPlanned',
          actorId: context.user.id,
          metadata: payload as Prisma.InputJsonValue,
          idempotencyKey: key,
        },
      });
      await this.record(tx, context, meta, AuditAction.COLLECTION_CREATED, 'collection.plan.created', plan.id, establishment.organizationId, payload);
      return this.planRecord(plan);
    });
  }

  async listPlans(query: CollectionPlanFilterInput, context: AccessContext) {
    const clauses: Prisma.CollectionPlanWhereInput[] = [collectionPlanWhere(context)];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.status) clauses.push({ status: query.status });
    if (query.organizationId) clauses.push({ organizationId: query.organizationId });
    if (query.from || query.to) {
      clauses.push({
        scheduledAt: {
          ...(query.from ? { gte: new Date(query.from) } : {}),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        },
      });
    }
    const where: Prisma.CollectionPlanWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.collectionPlan.findMany({
        where,
        orderBy: query.sort === 'scheduledAt:asc' ? { scheduledAt: 'asc' } : { scheduledAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.collectionPlan.count({ where }),
    ]);
    return { items: items.map((item) => this.planRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async findPlan(id: string, context: AccessContext): Promise<CollectionPlanRecord> {
    return this.planRecord(await this.scopedPlan(id, context));
  }

  async createCollectionAssignment(
    planId: string,
    input: CreateCollectionAssignmentInput,
    context: AccessContext,
    meta: RequestMeta,
    headerKey?: string,
  ): Promise<CollectionAssignmentRecord> {
    const key = headerKey ?? input.idempotencyKey ?? randomUUID();
    const replayWhere: Prisma.CollectionAssignmentWhereInput = {
      AND: [{ collectionPlanId: planId, idempotencyKey: key }, collectionAssignmentWhere(context)],
    };
    try {
      return await this.prisma.$transaction(async (tx) => {
        const replayed = await tx.collectionAssignment.findFirst({ where: replayWhere });
        if (replayed) return this.assignmentRecord(replayed);

        const plan = await this.scopedPlan(planId, context, tx);
        if (['COMPLETED', 'CANCELLED'].includes(plan.status)) {
          throw new UnprocessableEntityException(`Cannot assign a collection plan in ${plan.status}`);
        }
        if (!plan.manifestId) throw new BadRequestException('Collection plan has no linked manifest');
        const planOrganization = await tx.organization.findUniqueOrThrow({ where: { id: plan.organizationId } });
        await this.assertManageOrganization(context, planOrganization, 'collection:manage');

        const transporter = await tx.organization.findUnique({
          where: { id: input.transporterOrganizationId },
        });
        if (!transporter || transporter.type !== 'TRANSPORTER' || transporter.approvalStatus !== 'APPROVED') {
          throw new BadRequestException('Transporter organization is not approved');
        }
        const manifest = await tx.manifest.findUnique({ where: { id: plan.manifestId } });
        if (!manifest || manifest.status !== 'TRANSPORTER_ASSIGNED' || manifest.transporterOrganizationId !== transporter.id) {
          throw new BadRequestException('Transporter does not match the collection manifest');
        }
        await this.assertActiveResource(tx, 'driver', input.driverId, transporter.id);
        await this.assertActiveResource(tx, 'vehicle', input.vehicleId, transporter.id);

        const assignment = await tx.collectionAssignment.create({
          data: {
            collectionPlanId: plan.id,
            manifestId: plan.manifestId,
            transporterOrganizationId: transporter.id,
            driverId: input.driverId,
            vehicleId: input.vehicleId,
            status: 'ASSIGNED',
            scheduledAt: new Date(input.scheduledAt),
            quantity: input.quantity,
            unitCode: input.unitCode,
            isDemo: plan.isDemo || transporter.isDemo,
            idempotencyKey: key,
          },
        });
        await this.updatePlanStatus(tx, plan, 'ASSIGNED');
        const payload = { action: 'assign', assignmentId: assignment.id, status: assignment.status, transporterOrganizationId: transporter.id };
        await tx.collectionEvent.create({
          data: {
            collectionPlanId: plan.id,
            assignmentId: assignment.id,
            eventType: 'CollectionAssigned',
            actorId: context.user.id,
            metadata: payload as Prisma.InputJsonValue,
            idempotencyKey: key,
          },
        });
        await this.record(tx, context, meta, AuditAction.COLLECTION_UPDATED, 'collection.assignment.created', plan.id, plan.organizationId, payload);
        return this.assignmentRecord(assignment);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.prisma.collectionAssignment.findFirst({ where: replayWhere });
        if (existing) return this.assignmentRecord(existing);
      }
      throw error;
    }
  }

  async listCollectionAssignments(query: CollectionAssignmentFilterInput, context: AccessContext) {
    const clauses: Prisma.CollectionAssignmentWhereInput[] = [collectionAssignmentWhere(context)];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.status) clauses.push({ status: query.status });
    if (query.transporterOrganizationId) clauses.push({ transporterOrganizationId: query.transporterOrganizationId });
    if (query.driverId) clauses.push({ driverId: query.driverId });
    if (query.collectionPlanId) clauses.push({ collectionPlanId: query.collectionPlanId });
    const where: Prisma.CollectionAssignmentWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.collectionAssignment.findMany({
        where,
        orderBy: { scheduledAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.collectionAssignment.count({ where }),
    ]);
    return { items: items.map((item) => this.assignmentRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async collectionAction(
    planId: string,
    action: string,
    input: OperationalActionInput,
    context: AccessContext,
    meta: RequestMeta,
    headerKey?: string,
  ): Promise<CollectionPlanRecord> {
    const key = headerKey ?? input.idempotencyKey ?? randomUUID();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const plan = await this.scopedPlan(planId, context, tx);
        await this.assertManageOrganization(
          context,
          await tx.organization.findUniqueOrThrow({ where: { id: plan.organizationId } }),
          'collection:manage',
        );
        const replayed = await tx.collectionEvent.findUnique({
          where: { collectionPlanId_idempotencyKey: { collectionPlanId: planId, idempotencyKey: key } },
          include: { collectionPlan: true },
        });
        if (replayed) return this.planRecord(replayed.collectionPlan);

        if (input.version !== plan.version) {
          throw new ConflictException(`Collection plan is ${plan.status} at version ${plan.version}; retry with the current version`);
        }
        const transition = this.collectionTransition(action, plan.status);
        const updated = await this.updatePlanStatus(tx, plan, transition.status, transition.confirmed);
        await tx.collectionAssignment.updateMany({
          where: { collectionPlanId: plan.id, status: { not: 'CANCELLED' } },
          data: { status: transition.assignmentStatus, confirmedAt: transition.confirmed, version: { increment: 1 } },
        });
        const payload = { action, from: plan.status, to: transition.status, version: updated.version, metadata: input.metadata };
        await tx.collectionEvent.create({
          data: {
            collectionPlanId: plan.id,
            eventType: transition.eventType,
            actorId: context.user.id,
            metadata: payload as Prisma.InputJsonValue,
            idempotencyKey: key,
          },
        });
        await this.record(tx, context, meta, AuditAction.COLLECTION_UPDATED, `collection.${action}`, plan.id, plan.organizationId, payload);
        return this.planRecord(updated);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.scopedPlan(planId, context);
        return this.planRecord(existing);
      }
      throw error;
    }
  }

  async listCollectionEvents(planId: string, context: AccessContext) {
    await this.scopedPlan(planId, context);
    const events = await this.prisma.collectionEvent.findMany({
      where: { collectionPlanId: planId, collectionPlan: { isDemo: false } },
      orderBy: { createdAt: 'asc' },
    });
    return { items: events.map((event) => this.collectionEventRecord(event)), total: events.length };
  }

  async createTransportAssignment(
    input: CreateTransportAssignmentInput,
    context: AccessContext,
    meta: RequestMeta,
    headerKey?: string,
  ): Promise<TransportAssignmentRecord> {
    const key = headerKey ?? randomUUID();
    const replayWhere: Prisma.TransportAssignmentWhereInput = {
      AND: [{ manifestId: input.manifestId, idempotencyKey: key }, transportAssignmentWhere(context)],
    };
    try {
      return await this.prisma.$transaction(async (tx) => {
        const replayed = await tx.transportAssignment.findFirst({ where: replayWhere });
        if (replayed) return this.transportAssignmentRecord(replayed);

        const manifest = await tx.manifest.findFirst({
          where: { id: input.manifestId, AND: [manifestWhere(context)] },
        });
        if (!manifest) throw new NotFoundException('Manifest not found');
        if (manifest.status !== 'TRANSPORTER_ASSIGNED') {
          throw new UnprocessableEntityException('Manifest is not ready for transport assignment');
        }
        const organization = await tx.organization.findUniqueOrThrow({
          where: { id: manifest.transporterOrganizationId ?? '' },
        });
        if (organization.type !== 'TRANSPORTER' || organization.approvalStatus !== 'APPROVED') {
          throw new BadRequestException('Transporter organization is not approved');
        }
        await this.assertManageOrganization(context, organization, 'transport:manage');
        await this.assertDriver(tx, input.driverId, organization.id);
        await this.assertVehicle(tx, input.vehicleId, organization.id);

        const assignment = await tx.transportAssignment.create({
          data: {
            manifestId: manifest.id,
            transporterOrganizationId: organization.id,
            driverId: input.driverId,
            vehicleId: input.vehicleId,
            status: 'ASSIGNED',
            isDemo: manifest.isDemo || organization.isDemo,
            idempotencyKey: key,
          },
        });
        const payload = { action: 'create', assignmentId: assignment.id, manifestId: manifest.id, driverId: input.driverId, vehicleId: input.vehicleId };
        await tx.transportEvent.create({
          data: {
            transportAssignmentId: assignment.id,
            eventType: 'TransportAssigned',
            actorId: context.user.id,
            metadata: payload as Prisma.InputJsonValue,
            idempotencyKey: key,
          },
        });
        await this.record(tx, context, meta, AuditAction.TRANSPORT_CREATED, 'transport.assignment.created', assignment.id, organization.id, payload);
        return this.transportAssignmentRecord(assignment);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.prisma.transportAssignment.findFirst({ where: replayWhere });
        if (existing) return this.transportAssignmentRecord(existing);
      }
      throw error;
    }
  }

  async listTransportAssignments(query: TransportAssignmentFilterInput, context: AccessContext) {
    const clauses: Prisma.TransportAssignmentWhereInput[] = [transportAssignmentWhere(context)];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.status) clauses.push({ status: query.status });
    if (query.transporterOrganizationId) clauses.push({ transporterOrganizationId: query.transporterOrganizationId });
    if (query.driverId) clauses.push({ driverId: query.driverId });
    if (query.manifestId) clauses.push({ manifestId: query.manifestId });
    const where: Prisma.TransportAssignmentWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.transportAssignment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.transportAssignment.count({ where }),
    ]);
    return { items: items.map((item) => this.transportAssignmentRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async findTransportAssignment(id: string, context: AccessContext): Promise<TransportAssignmentRecord> {
    return this.transportAssignmentRecord(await this.scopedTransportAssignment(id, context));
  }

  async transportAction(
    id: string,
    action: string,
    input: OperationalActionInput,
    context: AccessContext,
    meta: RequestMeta,
    headerKey?: string,
  ): Promise<TransportAssignmentRecord> {
    const key = headerKey ?? input.idempotencyKey ?? randomUUID();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const assignment = await this.scopedTransportAssignment(id, context, tx);
        await this.assertManageOrganization(
          context,
          await tx.organization.findUniqueOrThrow({ where: { id: assignment.transporterOrganizationId } }),
          'transport:manage',
        );
        const replayed = await tx.transportEvent.findUnique({
          where: { transportAssignmentId_idempotencyKey: { transportAssignmentId: id, idempotencyKey: key } },
          include: { transportAssignment: true },
        });
        if (replayed) return this.transportAssignmentRecord(replayed.transportAssignment);

        if (input.version !== assignment.version) {
          throw new ConflictException(`Transport assignment is ${assignment.status} at version ${assignment.version}`);
        }
        const transition = this.transportTransition(action, assignment.status, input.metadata);
        const updated = await tx.transportAssignment.updateMany({
          where: { id, version: assignment.version },
          data: transition.data,
        });
        if (updated.count !== 1) throw new ConflictException('Transport assignment was updated concurrently');
        const payload = { action, from: assignment.status, to: transition.status, metadata: input.metadata };
        await tx.transportEvent.create({
          data: {
            transportAssignmentId: id,
            eventType: transition.eventType,
            actorId: context.user.id,
            metadata: payload as Prisma.InputJsonValue,
            idempotencyKey: key,
          },
        });
        await this.record(tx, context, meta, AuditAction.TRANSPORT_UPDATED, `transport.${action}`, id, assignment.transporterOrganizationId, payload);
        return this.transportAssignmentRecord(await tx.transportAssignment.findUniqueOrThrow({ where: { id } }));
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.scopedTransportAssignment(id, context);
        return this.transportAssignmentRecord(existing);
      }
      throw error;
    }
  }

  async listTransportEvents(query: TransportEventFilterInput, context: AccessContext) {
    const clauses: Prisma.TransportEventWhereInput[] = [
      { transportAssignment: transportAssignmentWhere(context) },
    ];
    if (!query.includeDemo) clauses.push({ transportAssignment: { isDemo: false } });
    if (query.transportAssignmentId) clauses.push({ transportAssignmentId: query.transportAssignmentId });
    if (query.from || query.to) {
      clauses.push({
        createdAt: {
          ...(query.from ? { gte: new Date(query.from) } : {}),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        },
      });
    }
    const where: Prisma.TransportEventWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.transportEvent.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.transportEvent.count({ where }),
    ]);
    return { items: items.map((item) => this.transportEventRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async createDriver(input: CreateDriverInput, context: AccessContext, meta: RequestMeta): Promise<DriverRecord> {
    const organizationId = this.requireActiveOrganization(context);
    return this.prisma.$transaction(async (tx) => {
      const membership = await tx.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId, userId: input.userId } },
        include: { user: true, organization: true },
      });
      if (!membership || membership.status !== 'ACTIVE' || !membership.roles.includes('DRIVER') || membership.user.status !== 'ACTIVE') {
        throw new BadRequestException('Driver user must be an active driver member of the organization');
      }
      await this.assertManageOrganization(context, membership.organization, 'driver:manage');
      const driver = await tx.driverProfile.create({
        data: {
          userId: input.userId,
          organizationId,
          employeeCode: input.employeeCode,
          licenseNumber: input.licenseNumber,
          licenseExpiry: input.licenseExpiry ? new Date(input.licenseExpiry) : null,
          phone: input.phone,
          status: 'ACTIVE',
          isDemo: membership.organization.isDemo,
        },
      });
      await this.record(tx, context, meta, AuditAction.DRIVER_CREATED, 'driver.created', driver.id, organizationId, { driverId: driver.id });
      return this.driverRecord(driver);
    });
  }

  async listDrivers(query: DriverFilterInput, context: AccessContext) {
    const clauses: Prisma.DriverProfileWhereInput[] = [{ organization: fleetWhere(context) }];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.organizationId) clauses.push({ organizationId: query.organizationId });
    if (query.status) clauses.push({ status: query.status });
    const where: Prisma.DriverProfileWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.driverProfile.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.driverProfile.count({ where }),
    ]);
    return { items: items.map((item) => this.driverRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async createVehicle(input: CreateVehicleInput, context: AccessContext, meta: RequestMeta): Promise<VehicleRecord> {
    const organizationId = this.requireActiveOrganization(context);
    return this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.findUniqueOrThrow({ where: { id: organizationId } });
      await this.assertManageOrganization(context, organization, 'transport:manage');
      const vehicle = await tx.vehicle.create({
        data: {
          organizationId,
          registrationNumber: input.registrationNumber,
          type: input.type,
          capacity: input.capacity,
          capacityUnitCode: input.capacityUnitCode,
          authorizationReference: input.authorizationReference,
          authorizationExpiry: input.authorizationExpiry ? new Date(input.authorizationExpiry) : null,
          status: 'ACTIVE',
          isDemo: organization.isDemo,
        },
      });
      await this.record(tx, context, meta, AuditAction.VEHICLE_CREATED, 'vehicle.created', vehicle.id, organizationId, { vehicleId: vehicle.id });
      return this.vehicleRecord(vehicle);
    });
  }

  async listVehicles(query: VehicleFilterInput, context: AccessContext) {
    const clauses: Prisma.VehicleWhereInput[] = [{ organization: fleetWhere(context) }];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.organizationId) clauses.push({ organizationId: query.organizationId });
    if (query.status) clauses.push({ status: query.status });
    const where: Prisma.VehicleWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.vehicle.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.vehicle.count({ where }),
    ]);
    return { items: items.map((item) => this.vehicleRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async createGpsLocation(input: CreateGpsLocationInput, context: AccessContext, meta: RequestMeta, headerKey?: string): Promise<GpsLocationRecord> {
    const key = headerKey ?? input.idempotencyKey ?? randomUUID();
    const assignmentKey: Prisma.GpsLocationWhereInput = input.transportAssignmentId
      ? { transportAssignmentId: input.transportAssignmentId, idempotencyKey: key }
      : { collectionAssignmentId: input.collectionAssignmentId ?? '', idempotencyKey: key };
    const replayWhere: Prisma.GpsLocationWhereInput = { AND: [assignmentKey, gpsLocationWhere(context)] };
    try {
      return await this.prisma.$transaction(async (tx) => {
        const replayed = await tx.gpsLocation.findFirst({ where: replayWhere });
        if (replayed) return this.gpsRecord(replayed);

        let organizationId: string;
        let assignmentIsDemo: boolean;
        if (input.transportAssignmentId) {
          const assignment = await this.scopedTransportAssignment(input.transportAssignmentId, context, tx);
          if (input.driverId !== assignment.driverId) throw new BadRequestException('GPS driver does not match the assigned driver');
          await this.assertDriverAccess(tx, context, assignment.driverId, assignment.transporterOrganizationId);
          organizationId = assignment.transporterOrganizationId;
          assignmentIsDemo = assignment.isDemo;
        } else if (input.collectionAssignmentId) {
          const assignment = await tx.collectionAssignment.findFirst({
            where: { id: input.collectionAssignmentId, AND: [collectionAssignmentWhere(context)] },
          });
          if (!assignment) throw new NotFoundException('Collection assignment not found');
          if (assignment.driverId) {
            if (input.driverId !== assignment.driverId) throw new BadRequestException('GPS driver does not match the assigned driver');
            await this.assertDriverAccess(tx, context, assignment.driverId, assignment.transporterOrganizationId);
          } else {
            await this.assertManageOrganization(context, await tx.organization.findUniqueOrThrow({ where: { id: assignment.transporterOrganizationId } }), 'transport:manage');
          }
          organizationId = assignment.transporterOrganizationId;
          assignmentIsDemo = assignment.isDemo;
        } else {
          throw new BadRequestException('An assignment id is required');
        }
        const driver = await tx.driverProfile.findUnique({ where: { id: input.driverId } });
        if (!driver || driver.organizationId !== organizationId) throw new BadRequestException('Driver does not belong to the assignment organization');

        const location = await tx.gpsLocation.create({
          data: {
            transportAssignmentId: input.transportAssignmentId,
            collectionAssignmentId: input.collectionAssignmentId,
            driverId: input.driverId,
            latitude: input.latitude,
            longitude: input.longitude,
            accuracyMeters: input.accuracyMeters,
            recordedAt: new Date(input.recordedAt),
            isDemo: assignmentIsDemo,
            idempotencyKey: key,
          },
        });
        await this.record(tx, context, meta, AuditAction.GPS_RECORDED, 'gps.recorded', location.id, organizationId, { locationId: location.id });
        return this.gpsRecord(location);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.prisma.gpsLocation.findFirst({ where: replayWhere });
        if (existing) return this.gpsRecord(existing);
      }
      throw error;
    }
  }

  async listGpsLocations(query: GpsLocationFilterInput, context: AccessContext) {
    const clauses: Prisma.GpsLocationWhereInput[] = [gpsLocationWhere(context)];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.transportAssignmentId) clauses.push({ transportAssignmentId: query.transportAssignmentId });
    if (query.collectionAssignmentId) clauses.push({ collectionAssignmentId: query.collectionAssignmentId });
    if (query.driverId) clauses.push({ driverId: query.driverId });
    if (query.from || query.to) {
      clauses.push({
        recordedAt: {
          ...(query.from ? { gte: new Date(query.from) } : {}),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        },
      });
    }
    const where: Prisma.GpsLocationWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.gpsLocation.findMany({
        where,
        orderBy: { recordedAt: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.gpsLocation.count({ where }),
    ]);
    return { items: items.map((item) => this.gpsRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async createIncident(input: CreateIncidentInput, context: AccessContext, meta: RequestMeta, headerKey?: string): Promise<IncidentRecord> {
    const key = headerKey ?? randomUUID();
    const replayWhere: Prisma.IncidentWhereInput = { AND: [{ idempotencyKey: key }, incidentWhere(context)] };
    try {
      return await this.prisma.$transaction(async (tx) => {
        const replayed = await tx.incident.findFirst({ where: replayWhere });
        if (replayed) return this.incidentRecord(replayed);

        let manifestId = input.manifestId ?? null;
        const transportAssignmentId = input.transportAssignmentId ?? null;
        let organizationId: string | undefined;
        let isDemo = false;

        if (transportAssignmentId) {
          const assignment = await this.scopedTransportAssignment(transportAssignmentId, context, tx);
          if (input.manifestId && input.manifestId !== assignment.manifestId) {
            throw new BadRequestException('Manifest does not match the transport assignment');
          }
          manifestId = manifestId ?? assignment.manifestId;
          organizationId = assignment.transporterOrganizationId;
          isDemo = assignment.isDemo;
        }
        if (manifestId) {
          const manifest = await tx.manifest.findFirst({ where: { id: manifestId, AND: [manifestWhere(context)] } });
          if (!manifest) throw new NotFoundException('Manifest not found');
          if (!transportAssignmentId) organizationId = context.activeOrganizationId ?? manifest.producerOrganizationId;
          isDemo = isDemo || manifest.isDemo;
        } else if (!transportAssignmentId) {
          throw new BadRequestException('An incident must reference a manifest or transport assignment');
        }
        if (!organizationId) throw new BadRequestException('Incident organization could not be resolved');
        const organization = await tx.organization.findUniqueOrThrow({ where: { id: organizationId } });
        if (!this.scope.canAccessOrganization(context, organization)) {
          throw new ForbiddenException('Incident is outside the assigned scope');
        }
        await this.assertManageOrganization(context, organization, 'incident:manage');
        isDemo = isDemo || organization.isDemo;

        const incident = await tx.incident.create({
          data: {
            manifestId,
            transportAssignmentId,
            organizationId,
            reportedById: context.user.id,
            type: input.type,
            description: input.description,
            severity: input.severity,
            status: 'OPEN',
            occurredAt: new Date(input.occurredAt),
            metadata: input.metadata as Prisma.InputJsonValue,
            version: 0,
            isDemo,
            idempotencyKey: key,
          },
        });
        const payload = { action: 'create', incidentId: incident.id, severity: incident.severity, type: incident.type };
        await this.record(tx, context, meta, AuditAction.INCIDENT_CREATED, 'incident.created', incident.id, organizationId, payload);
        return this.incidentRecord(incident);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.prisma.incident.findFirst({ where: replayWhere });
        if (existing) return this.incidentRecord(existing);
      }
      throw error;
    }
  }

  async listIncidents(query: IncidentFilterInput, context: AccessContext) {
    const clauses: Prisma.IncidentWhereInput[] = [incidentWhere(context)];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.status) clauses.push({ status: query.status });
    if (query.severity) clauses.push({ severity: query.severity });
    if (query.type) clauses.push({ type: query.type });
    if (query.manifestId) clauses.push({ manifestId: query.manifestId });
    if (query.transportAssignmentId) clauses.push({ transportAssignmentId: query.transportAssignmentId });
    if (query.from || query.to) {
      clauses.push({
        occurredAt: {
          ...(query.from ? { gte: new Date(query.from) } : {}),
          ...(query.to ? { lte: new Date(query.to) } : {}),
        },
      });
    }
    const where: Prisma.IncidentWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.incident.findMany({
        where,
        orderBy: query.sort === 'occurredAt:asc' ? { occurredAt: 'asc' } : { occurredAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.incident.count({ where }),
    ]);
    return { items: items.map((item) => this.incidentRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async findIncident(id: string, context: AccessContext): Promise<IncidentRecord> {
    return this.incidentRecord(await this.scopedIncident(id, context));
  }

  async incidentAction(
    id: string,
    action: string,
    input: OperationalActionInput,
    context: AccessContext,
    meta: RequestMeta,
    headerKey?: string,
  ): Promise<IncidentRecord> {
    const key = headerKey ?? input.idempotencyKey ?? randomUUID();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const incident = await this.scopedIncident(id, context, tx);
        await this.assertManageOrganization(
          context,
          await tx.organization.findUniqueOrThrow({ where: { id: incident.organizationId } }),
          'incident:manage',
        );
        const replayed = await tx.incidentEvent.findUnique({
          where: { incidentId_idempotencyKey: { incidentId: id, idempotencyKey: key } },
          include: { incident: true },
        });
        if (replayed) return this.incidentRecord(replayed.incident);

        if (input.version !== incident.version) {
          throw new ConflictException(`Incident is ${incident.status} at version ${incident.version}`);
        }
        const transition = this.incidentTransition(action, incident.status);
        const updated = await tx.incident.updateMany({
          where: { id, version: incident.version },
          data: {
            status: transition.status,
            resolvedAt: transition.status === 'RESOLVED' || transition.status === 'CLOSED' ? new Date() : null,
            resolutionNotes: typeof input.metadata.notes === 'string' ? input.metadata.notes : null,
            version: { increment: 1 },
          },
        });
        if (updated.count !== 1) throw new ConflictException('Incident was updated concurrently');
        const payload = { action, from: incident.status, to: transition.status, metadata: input.metadata };
        await tx.incidentEvent.create({
          data: {
            incidentId: id,
            eventType: `incident.${action}`,
            actorId: context.user.id,
            metadata: payload as Prisma.InputJsonValue,
            idempotencyKey: key,
          },
        });
        await this.record(tx, context, meta, AuditAction.INCIDENT_UPDATED, `incident.${action}`, id, incident.organizationId, payload);
        return this.incidentRecord(await tx.incident.findUniqueOrThrow({ where: { id } }));
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.scopedIncident(id, context);
        return this.incidentRecord(existing);
      }
      throw error;
    }
  }

  private async assertManageOrganization(context: AccessContext, organization: { id: string; governorate: string; delegation: string }, permission: 'collection:manage' | 'transport:manage' | 'driver:manage' | 'incident:manage'): Promise<void> {
    if (!this.scope.canManageOrganization(context, organization, permission)) {
      throw new ForbiddenException(`Missing permission or scope: ${permission}`);
    }
  }

  private requireActiveOrganization(context: AccessContext): string {
    if (!context.activeOrganizationId) throw new ForbiddenException('An active organization is required');
    return context.activeOrganizationId;
  }

  private async assertActiveResource(client: Client, kind: 'driver' | 'vehicle', id: string | undefined, organizationId: string): Promise<void> {
    if (!id) return;
    if (kind === 'driver') await this.assertDriver(client, id, organizationId);
    else await this.assertVehicle(client, id, organizationId);
  }

  private async assertDriver(client: Client, id: string, organizationId: string, context?: AccessContext): Promise<void> {
    const driver = await client.driverProfile.findUnique({ where: { id } });
    if (!driver || driver.organizationId !== organizationId || driver.status !== 'ACTIVE') {
      throw new BadRequestException('Driver is not active for the transporter');
    }
    if (context && !this.scope.canAccessOrganization(context, await client.organization.findUniqueOrThrow({ where: { id: organizationId } }))) {
      throw new ForbiddenException('Driver organization is outside the assigned scope');
    }
  }

  private async assertVehicle(client: Client, id: string, organizationId: string, context?: AccessContext): Promise<void> {
    const vehicle = await client.vehicle.findUnique({ where: { id } });
    if (!vehicle || vehicle.organizationId !== organizationId || vehicle.status !== 'ACTIVE') {
      throw new BadRequestException('Vehicle is not active for the transporter');
    }
    if (context && !this.scope.canAccessOrganization(context, await client.organization.findUniqueOrThrow({ where: { id: organizationId } }))) {
      throw new ForbiddenException('Vehicle organization is outside the assigned scope');
    }
  }

  private async assertDriverAccess(client: Client, context: AccessContext, driverId: string, organizationId: string): Promise<void> {
    const driver = await client.driverProfile.findUnique({ where: { id: driverId } });
    if (driver?.userId === context.user.id) return;
    await this.assertManageOrganization(
      context,
      await client.organization.findUniqueOrThrow({ where: { id: organizationId } }),
      'transport:manage',
    );
  }

  private async scopedPlan(id: string, context: AccessContext, client: Client = this.prisma): Promise<CollectionPlan> {
    const plan = await client.collectionPlan.findFirst({ where: { AND: [{ id }, collectionPlanWhere(context)] } });
    if (!plan) throw new NotFoundException('Collection plan not found');
    return plan;
  }

  private async scopedTransportAssignment(id: string, context: AccessContext, client: Client = this.prisma): Promise<TransportAssignment> {
    const assignment = await client.transportAssignment.findFirst({
      where: { AND: [{ id }, transportAssignmentWhere(context)] },
    });
    if (!assignment) throw new NotFoundException('Transport assignment not found');
    return assignment;
  }

  private async scopedIncident(id: string, context: AccessContext, client: Client = this.prisma): Promise<Incident> {
    const incident = await client.incident.findFirst({ where: { AND: [{ id }, incidentWhere(context)] } });
    if (!incident) throw new NotFoundException('Incident not found');
    return incident;
  }

  private collectionTransition(action: string, status: string): { status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'; assignmentStatus: string; eventType: 'CollectionStarted' | 'WasteCollected' | 'CollectionCancelled'; confirmed: Date | null } {
    if (action === 'start' && status === 'ASSIGNED') {
      return { status: 'IN_PROGRESS', assignmentStatus: 'IN_PROGRESS', eventType: 'CollectionStarted', confirmed: null };
    }
    if (action === 'complete' && status === 'IN_PROGRESS') {
      return { status: 'COMPLETED', assignmentStatus: 'COLLECTED', eventType: 'WasteCollected', confirmed: new Date() };
    }
    if (action === 'cancel' && !['COMPLETED', 'CANCELLED'].includes(status)) {
      return { status: 'CANCELLED', assignmentStatus: 'CANCELLED', eventType: 'CollectionCancelled', confirmed: null };
    }
    throw new UnprocessableEntityException(`Cannot ${action} a collection plan in ${status}`);
  }

  private transportTransition(action: string, status: string, metadata: Record<string, unknown>): { status: 'ASSIGNED' | 'DEPARTED' | 'DELIVERED' | 'CANCELLED'; eventType: 'TransportDeparted' | 'TransportDelivered' | 'TransportCancelled'; data: Prisma.TransportAssignmentUncheckedUpdateInput } {
    if (action === 'depart' && status === 'ASSIGNED') {
      return {
        status: 'DEPARTED',
        eventType: 'TransportDeparted',
        data: {
          status: 'DEPARTED',
          departureAt: new Date(),
          departureLatitude: typeof metadata.latitude === 'number' ? metadata.latitude : null,
          departureLongitude: typeof metadata.longitude === 'number' ? metadata.longitude : null,
          version: { increment: 1 },
        },
      };
    }
    if (action === 'deliver' && status === 'DEPARTED') {
      return {
        status: 'DELIVERED',
        eventType: 'TransportDelivered',
        data: {
          status: 'DELIVERED',
          arrivalAt: new Date(),
          arrivalLatitude: typeof metadata.latitude === 'number' ? metadata.latitude : null,
          arrivalLongitude: typeof metadata.longitude === 'number' ? metadata.longitude : null,
          ...(typeof metadata.deliveredQuantity === 'string' ? { deliveredQuantity: metadata.deliveredQuantity } : {}),
          version: { increment: 1 },
        },
      };
    }
    if (action === 'cancel' && !['DELIVERED', 'CANCELLED'].includes(status)) {
      return { status: 'CANCELLED', eventType: 'TransportCancelled', data: { status: 'CANCELLED', version: { increment: 1 } } };
    }
    throw new UnprocessableEntityException(`Cannot ${action} a transport assignment in ${status}`);
  }

  private incidentTransition(action: string, status: string): { status: 'INVESTIGATING' | 'RESOLVED' | 'CLOSED' } {
    if (action === 'investigate' && ['OPEN', 'INVESTIGATING'].includes(status)) return { status: 'INVESTIGATING' };
    if (action === 'resolve' && ['OPEN', 'INVESTIGATING'].includes(status)) return { status: 'RESOLVED' };
    if (action === 'close' && status === 'RESOLVED') return { status: 'CLOSED' };
    throw new UnprocessableEntityException(`Cannot ${action} an incident in ${status}`);
  }

  private async updatePlanStatus(client: Client, plan: CollectionPlan, status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED', confirmed: Date | null = null): Promise<CollectionPlan> {
    const updated = await client.collectionPlan.updateMany({
      where: { id: plan.id, version: plan.version },
      data: { status, confirmedAt: confirmed, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw new ConflictException('Collection plan was updated concurrently');
    return client.collectionPlan.findUniqueOrThrow({ where: { id: plan.id } });
  }

  private async record(client: Client, context: AccessContext, meta: RequestMeta, action: AuditAction, eventType: string, entityId: string, organizationId: string, payload: Record<string, unknown>): Promise<void> {
    const aggregateType = eventType.split('.')[0] ?? eventType;
    await this.audit.log(client, {
      action,
      entityType: aggregateType,
      entityId,
      actorId: context.user.id,
      organizationId,
      metadata: payload as Prisma.InputJsonValue,
      ...meta,
    });
    await this.outbox.write(client, {
      aggregateType,
      aggregateId: entityId,
      eventType,
      payload: payload as Prisma.InputJsonValue,
    });
  }

  private planRecord(plan: CollectionPlan): CollectionPlanRecord {
    return {
      id: plan.id,
      manifestId: plan.manifestId,
      organizationId: plan.organizationId,
      establishmentId: plan.establishmentId,
      status: plan.status as CollectionPlanRecord['status'],
      scheduledAt: plan.scheduledAt.toISOString(),
      confirmedAt: plan.confirmedAt?.toISOString() ?? null,
      location: plan.location,
      notes: plan.notes,
      version: plan.version,
      isDemo: plan.isDemo,
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
    };
  }

  private assignmentRecord(assignment: CollectionAssignment): CollectionAssignmentRecord {
    return {
      id: assignment.id,
      collectionPlanId: assignment.collectionPlanId,
      manifestId: assignment.manifestId,
      transporterOrganizationId: assignment.transporterOrganizationId,
      driverId: assignment.driverId,
      vehicleId: assignment.vehicleId,
      status: assignment.status as CollectionAssignmentRecord['status'],
      scheduledAt: assignment.scheduledAt.toISOString(),
      confirmedAt: assignment.confirmedAt?.toISOString() ?? null,
      quantity: assignment.quantity?.toString() ?? null,
      unitCode: assignment.unitCode,
      version: assignment.version,
      isDemo: assignment.isDemo,
      createdAt: assignment.createdAt.toISOString(),
      updatedAt: assignment.updatedAt.toISOString(),
    };
  }

  private collectionEventRecord(event: CollectionEvent): CollectionEventRecord {
    return {
      id: event.id,
      collectionPlanId: event.collectionPlanId,
      assignmentId: event.assignmentId,
      eventType: event.eventType as CollectionEventRecord['eventType'],
      actorId: event.actorId,
      metadata: jsonObject(event.metadata),
      createdAt: event.createdAt.toISOString(),
    };
  }

  private driverRecord(driver: DriverProfile): DriverRecord {
    return {
      id: driver.id,
      userId: driver.userId,
      organizationId: driver.organizationId,
      employeeCode: driver.employeeCode,
      licenseNumber: driver.licenseNumber,
      licenseExpiry: driver.licenseExpiry?.toISOString() ?? null,
      phone: driver.phone,
      status: driver.status as DriverRecord['status'],
      version: driver.version,
      isDemo: driver.isDemo,
      createdAt: driver.createdAt.toISOString(),
      updatedAt: driver.updatedAt.toISOString(),
    };
  }

  private vehicleRecord(vehicle: Vehicle): VehicleRecord {
    return {
      id: vehicle.id,
      organizationId: vehicle.organizationId,
      registrationNumber: vehicle.registrationNumber,
      type: vehicle.type,
      capacity: vehicle.capacity?.toString() ?? null,
      capacityUnitCode: vehicle.capacityUnitCode,
      authorizationReference: vehicle.authorizationReference,
      authorizationExpiry: vehicle.authorizationExpiry?.toISOString() ?? null,
      status: vehicle.status as VehicleRecord['status'],
      version: vehicle.version,
      isDemo: vehicle.isDemo,
      createdAt: vehicle.createdAt.toISOString(),
      updatedAt: vehicle.updatedAt.toISOString(),
    };
  }

  private transportAssignmentRecord(assignment: TransportAssignment): TransportAssignmentRecord {
    return {
      id: assignment.id,
      manifestId: assignment.manifestId,
      transporterOrganizationId: assignment.transporterOrganizationId,
      driverId: assignment.driverId,
      vehicleId: assignment.vehicleId,
      status: assignment.status as TransportAssignmentRecord['status'],
      departureAt: assignment.departureAt?.toISOString() ?? null,
      arrivalAt: assignment.arrivalAt?.toISOString() ?? null,
      departureLatitude: assignment.departureLatitude?.toString() ?? null,
      departureLongitude: assignment.departureLongitude?.toString() ?? null,
      arrivalLatitude: assignment.arrivalLatitude?.toString() ?? null,
      arrivalLongitude: assignment.arrivalLongitude?.toString() ?? null,
      deliveredQuantity: assignment.deliveredQuantity?.toString() ?? null,
      version: assignment.version,
      isDemo: assignment.isDemo,
      createdAt: assignment.createdAt.toISOString(),
      updatedAt: assignment.updatedAt.toISOString(),
    };
  }

  private transportEventRecord(event: TransportEvent): TransportEventRecord {
    return {
      id: event.id,
      transportAssignmentId: event.transportAssignmentId,
      eventType: event.eventType as TransportEventRecord['eventType'],
      actorId: event.actorId,
      metadata: jsonObject(event.metadata),
      createdAt: event.createdAt.toISOString(),
    };
  }

  private gpsRecord(location: GpsLocation): GpsLocationRecord {
    return {
      id: location.id,
      transportAssignmentId: location.transportAssignmentId,
      collectionAssignmentId: location.collectionAssignmentId,
      driverId: location.driverId,
      latitude: location.latitude.toString(),
      longitude: location.longitude.toString(),
      accuracyMeters: location.accuracyMeters?.toString() ?? null,
      recordedAt: location.recordedAt.toISOString(),
      isDemo: location.isDemo,
      createdAt: location.createdAt.toISOString(),
    };
  }

  private incidentRecord(incident: Incident): IncidentRecord {
    return {
      id: incident.id,
      manifestId: incident.manifestId,
      transportAssignmentId: incident.transportAssignmentId,
      organizationId: incident.organizationId,
      reportedById: incident.reportedById,
      type: incident.type as IncidentRecord['type'],
      description: incident.description,
      severity: incident.severity as IncidentRecord['severity'],
      status: incident.status as IncidentRecord['status'],
      occurredAt: incident.occurredAt.toISOString(),
      resolvedAt: incident.resolvedAt?.toISOString() ?? null,
      resolutionNotes: incident.resolutionNotes,
      metadata: jsonObject(incident.metadata),
      version: incident.version,
      isDemo: incident.isDemo,
      createdAt: incident.createdAt.toISOString(),
      updatedAt: incident.updatedAt.toISOString(),
    };
  }
}
