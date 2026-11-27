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
  type Manifest,
  type ManifestEvent,
} from '../generated/prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import {
  manifestActions,
  type ManifestEventRecord,
  type ManifestRecord,
  type Permission,
} from '@wtp/shared-types';
import type {
  CreateManifestInput,
  ManifestFilterInput,
  WorkflowActionInput,
} from '@wtp/shared-validation';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../common/prisma/prisma.service';
import { OutboxService } from '../common/outbox/outbox.service';
import type { AccessContext } from '../identity/access/access.types';
import { ScopeService } from '../identity/access/scope.service';
import type { RequestMeta } from '../identity/auth/auth.service';
import { TreatmentService } from '../treatment/treatment.service';
import {
  assertTransitionAllowed,
  jsonObject,
  manifestWhere,
  type ManifestRelationshipTarget,
} from './manifest-policy';

type ManifestClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class ManifestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly scope: ScopeService,
    private readonly treatment: TreatmentService,
  ) {}

  async create(
    input: CreateManifestInput,
    idempotencyKey: string | undefined,
    context: AccessContext,
    meta: RequestMeta,
  ): Promise<ManifestRecord> {
    this.assertIdempotencyKey(idempotencyKey);
    const reference = this.referenceFor(idempotencyKey);
    const requestHash = this.requestHashFor(input);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const establishment = await tx.establishment.findUnique({
          where: { id: input.producerEstablishmentId },
          include: { organization: true },
        });
        if (!establishment) throw new NotFoundException('Producer establishment not found');

        await this.validateReferences(tx, input, establishment.organizationId, input.supportingDocumentIds);
        const transition = await this.requireTransition(tx, 'create', 'DRAFT');
        this.assertPermission(context, transition.requiredPermission);
        await this.assertRelationship(
          tx,
          transition.requiredRelationship,
          {
            producerOrganizationId: establishment.organizationId,
            transporterOrganizationId: input.transporterOrganizationId ?? null,
            destinationFacilityId: input.destinationFacilityId ?? null,
          },
          context,
        );

        const created = await tx.manifest.create({
          data: {
            reference,
            producerOrganizationId: establishment.organizationId,
            producerEstablishmentId: establishment.id,
            wasteCodeId: input.wasteCodeId,
            description: input.description,
            quantity: input.quantity,
            unitCode: input.unitCode,
            packagingInfo: input.packagingInfo,
            collectionDate: input.collectionDate ? new Date(input.collectionDate) : null,
            transporterOrganizationId: input.transporterOrganizationId,
            destinationFacilityId: input.destinationFacilityId,
            expectedTreatmentMethodId: input.expectedTreatmentMethodId,
            createdById: context.user.id,
            isDemo: false,
          },
        });

        if (input.supportingDocumentIds.length > 0) {
          await tx.document.updateMany({
            where: { id: { in: input.supportingDocumentIds } },
            data: { manifestId: created.id },
          });
        }

        const payload = {
          action: 'create',
          reference: created.reference,
          status: created.status,
          version: created.version,
          producerOrganizationId: created.producerOrganizationId,
          actorId: context.user.id,
          organizationId: context.activeOrganizationId ?? created.producerOrganizationId,
          supportingDocumentIds: input.supportingDocumentIds,
          requestHash,
        };
        await tx.manifestEvent.create({
          data: {
            manifestId: created.id,
            eventType: transition.eventType,
            previousStatus: null,
            newStatus: created.status,
            actorId: context.user.id,
            organizationId: context.activeOrganizationId ?? created.producerOrganizationId,
            metadata: payload as Prisma.InputJsonValue,
            idempotencyKey: idempotencyKey ?? null,
          },
        });
        await this.record(
          tx,
          context,
          meta,
          AuditAction.MANIFEST_CREATED,
          'manifest.created',
          created,
          payload,
        );
        return this.toRecord(created);
      });
    } catch (error) {
      if (
        idempotencyKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const replayed = await this.prisma.manifestEvent.findFirst({
          where: {
            idempotencyKey,
            eventType: 'ManifestCreated',
            manifest: manifestWhere(context),
          },
          include: { manifest: true },
        });
        if (replayed) {
          if (jsonObject(replayed.metadata).requestHash !== requestHash) {
            throw new ConflictException('Idempotency key was used with a different create payload');
          }
          return this.toRecord(replayed.manifest);
        }
      }
      throw error;
    }
  }

  async list(query: ManifestFilterInput, context: AccessContext) {
    const clauses: Prisma.ManifestWhereInput[] = [
      manifestWhere(context, query.organizationId),
    ];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.status) clauses.push({ status: query.status });
    if (query.wasteCodeId) clauses.push({ wasteCodeId: query.wasteCodeId });
    if (query.from || query.to) {
      const createdAt: Prisma.DateTimeFilter = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
      clauses.push({ createdAt });
    }

    const where: Prisma.ManifestWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.manifest.findMany({
        where,
        orderBy: this.parseSort(query.sort),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.manifest.count({ where }),
    ]);
    return {
      items: items.map((item) => this.toRecord(item)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async find(id: string, context: AccessContext): Promise<ManifestRecord> {
    return this.toRecord(await this.scopedManifest(id, context));
  }

  async events(id: string, context: AccessContext): Promise<{ items: ManifestEventRecord[]; total: number }> {
    const manifest = await this.scopedManifest(id, context);
    const events = await this.prisma.manifestEvent.findMany({
      where: { manifestId: manifest.id },
      orderBy: { createdAt: 'asc' },
    });
    return { items: events.map((event) => this.toEventRecord(event)), total: events.length };
  }

  async transition(
    id: string,
    action: string,
    input: WorkflowActionInput,
    context: AccessContext,
    meta: RequestMeta,
    headerIdempotencyKey?: string,
  ): Promise<ManifestRecord> {
    if (!manifestActions.some((item) => item === action) || action === 'create') {
      throw new BadRequestException('Unknown manifest action');
    }
    const idempotencyKey = headerIdempotencyKey ?? input.idempotencyKey;
    this.assertIdempotencyKey(idempotencyKey);
    const requestHash = idempotencyKey ? this.transitionRequestHash(action, input.version, input.metadata) : null;
    const manifest = await this.scopedManifest(id, context);

    return this.prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        const replayed = await tx.manifestEvent.findUnique({
          where: {
            manifestId_idempotencyKey: { manifestId: id, idempotencyKey },
          },
          include: { manifest: true },
        });
        if (replayed) {
          if (jsonObject(replayed.metadata).requestHash !== requestHash) {
            throw new ConflictException('Idempotency key was used with a different transition payload');
          }
          return this.toRecord(replayed.manifest);
        }
      }

      if (input.version !== manifest.version) {
        throw new ConflictException(
          `Manifest is ${manifest.status} at version ${manifest.version}; retry with the current version`,
        );
      }

      const transition = await this.requireTransition(tx, action, manifest.status);
      this.assertPermission(context, transition.requiredPermission);
      await this.assertRelationship(tx, transition.requiredRelationship, manifest, context);
      assertTransitionAllowed(manifest.status, transition.toStatus, manifest.version);

      const prepared = await this.prepareActionData(tx, action, input.metadata, manifest, context, meta);
      const result = await tx.manifest.updateMany({
        where: { id, version: manifest.version },
        data: {
          status: transition.toStatus,
          version: { increment: 1 },
          ...prepared.data,
        },
      });
      if (result.count !== 1) {
        const current = await tx.manifest.findUnique({ where: { id } });
        throw new ConflictException(
          `Manifest is ${current?.status ?? manifest.status} at version ${current?.version ?? manifest.version}; retry with the current version`,
        );
      }

      const updated = await tx.manifest.findUniqueOrThrow({ where: { id } });
      const organizationId = context.activeOrganizationId ?? manifest.producerOrganizationId;
      const payload = {
        action,
        reference: updated.reference,
        previousStatus: manifest.status,
        newStatus: updated.status,
        version: updated.version,
        actorId: context.user.id,
        organizationId,
        ...prepared.metadata,
        requestHash,
      };
      await tx.manifestEvent.create({
        data: {
          manifestId: id,
          eventType: transition.eventType,
          previousStatus: manifest.status,
          newStatus: updated.status,
          actorId: context.user.id,
          organizationId,
          metadata: payload as Prisma.InputJsonValue,
          idempotencyKey: idempotencyKey ?? null,
        },
      });
      await this.record(
        tx,
        context,
        meta,
        AuditAction.MANIFEST_TRANSITION,
        `manifest.${action}`,
        updated,
        payload,
      );
      return this.toRecord(updated);
    });
  }

  private assertIdempotencyKey(key: string | undefined): void {
    if (key && (key.length < 8 || key.length > 128)) {
      throw new BadRequestException('Idempotency-Key must be between 8 and 128 characters');
    }
  }

  private referenceFor(key: string | undefined): string {
    const suffix = key
      ? createHash('sha256').update(key).digest('hex').slice(0, 16)
      : randomUUID().replace(/-/g, '').slice(0, 16);
    return `MFT-${suffix.toUpperCase()}`;
  }

  private requestHashFor(input: CreateManifestInput): string {
    return createHash('sha256').update(JSON.stringify({
      producerEstablishmentId: input.producerEstablishmentId,
      wasteCodeId: input.wasteCodeId,
      description: input.description,
      quantity: input.quantity,
      unitCode: input.unitCode,
      packagingInfo: input.packagingInfo ?? null,
      collectionDate: input.collectionDate ?? null,
      transporterOrganizationId: input.transporterOrganizationId ?? null,
      destinationFacilityId: input.destinationFacilityId ?? null,
      expectedTreatmentMethodId: input.expectedTreatmentMethodId ?? null,
      supportingDocumentIds: [...input.supportingDocumentIds].sort(),
    })).digest('hex');
  }

  private transitionRequestHash(action: string, version: number, metadata: Record<string, unknown>): string {
    return createHash('sha256').update(JSON.stringify({
      action,
      version,
      metadata: this.stableJson(metadata),
    })).digest('hex');
  }

  private stableJson(value: unknown): unknown {
    if (Array.isArray(value)) return value.map((item) => this.stableJson(item));
    if (value && typeof value === 'object') {
      return Object.keys(value as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((result, key) => {
          result[key] = this.stableJson((value as Record<string, unknown>)[key]);
          return result;
        }, {});
    }
    return value;
  }

  private async requireTransition(client: ManifestClient, action: string, fromStatus: Manifest['status']) {
    const transitions = await client.workflowTransition.findMany({
      where: {
        action,
        enabled: true,
        OR: [{ fromStatus }, { fromStatus: null }],
      },
    });
    const transition =
      transitions.find((item) => item.fromStatus === fromStatus) ??
      transitions.find((item) => item.fromStatus === null);
    if (!transition) {
      throw new UnprocessableEntityException(`No enabled ${action} transition from ${fromStatus}`);
    }
    return transition;
  }

  private assertPermission(context: AccessContext, permission: string): void {
    if (!context.permissions.includes(permission as Permission)) {
      throw new ForbiddenException(`Missing permission: ${permission}`);
    }
  }

  private async validateReferences(
    client: ManifestClient,
    input: CreateManifestInput,
    producerOrganizationId: string,
    documentIds: string[],
  ): Promise<void> {
    const wasteCode = await client.wasteCode.findUnique({ where: { id: input.wasteCodeId } });
    if (!wasteCode || wasteCode.status === 'DEPRECATED') {
      throw new BadRequestException('Waste code is not available for manifests');
    }

    if (input.transporterOrganizationId) {
      const transporter = await client.organization.findUnique({
        where: { id: input.transporterOrganizationId },
      });
      if (!transporter || transporter.type !== 'TRANSPORTER' || transporter.approvalStatus !== 'APPROVED') {
        throw new BadRequestException('Transporter organization is not approved');
      }
    }
    if (input.destinationFacilityId) {
      const facility = await client.treatmentFacility.findUnique({
        where: { id: input.destinationFacilityId },
      });
      if (!facility) throw new BadRequestException('Destination facility not found');
    }
    if (input.expectedTreatmentMethodId) {
      const method = await client.treatmentMethod.findUnique({
        where: { id: input.expectedTreatmentMethodId },
      });
      if (!method || !method.isActive) {
        throw new BadRequestException('Expected treatment method is not active');
      }
    }
    if (documentIds.length > 0) {
      const documents = await client.document.findMany({
        where: { id: { in: documentIds } },
        select: { id: true, organizationId: true },
      });
      if (
        documents.length !== documentIds.length ||
        documents.some((document) => document.organizationId !== producerOrganizationId)
      ) {
        throw new BadRequestException('Supporting documents must belong to the producer organization');
      }
    }
  }

  private isMemberOf(context: AccessContext, organizationId: string): boolean {
    return (
      context.activeOrganizationId === organizationId &&
      context.memberships.some((membership) => membership.organizationId === organizationId)
    );
  }

  private async isTransportMember(
    client: ManifestClient,
    context: AccessContext,
    target: ManifestRelationshipTarget,
  ): Promise<boolean> {
    if (!target.transporterOrganizationId) return false;
    if (this.isMemberOf(context, target.transporterOrganizationId)) return true;
    const driver = await client.driverProfile.findUnique({ where: { userId: context.user.id } });
    return driver?.organizationId === target.transporterOrganizationId;
  }

  private async assertRelationship(
    client: ManifestClient,
    relationship: string,
    target: ManifestRelationshipTarget,
    context: AccessContext,
  ): Promise<void> {
    const facility = target.destinationFacilityId
      ? await client.treatmentFacility.findUnique({
          where: { id: target.destinationFacilityId },
          include: { organization: true },
        })
      : null;

    if (relationship === 'PRODUCER_MEMBER' || relationship === 'PRODUCER_OR_ADMIN_MEMBER') {
      if (!this.isMemberOf(context, target.producerOrganizationId)) {
        throw new ForbiddenException('Producer membership required');
      }
      return;
    }

    if (relationship === 'TRANSPORT_MEMBER') {
      if (!(await this.isTransportMember(client, context, target))) {
        throw new ForbiddenException('Assigned transport membership required');
      }
      return;
    }

    if (relationship === 'FACILITY_MEMBER') {
      if (!facility || !this.isMemberOf(context, facility.organizationId)) {
        throw new ForbiddenException('Destination facility membership required');
      }
      return;
    }

    if (relationship === 'FACILITY_OR_GOVERNMENT_MEMBER') {
      if (facility && this.isMemberOf(context, facility.organizationId)) return;
      if (context.governmentRoles.length === 0) {
        throw new ForbiddenException('Facility or government membership required');
      }
      const producer = await client.organization.findUnique({
        where: { id: target.producerOrganizationId },
      });
      if (!producer || !this.scope.canAccessOrganization(context, producer)) {
        throw new ForbiddenException('Manifest is outside the assigned geographic scope');
      }
      if (facility && !this.scope.canAccessOrganization(context, facility.organization)) {
        throw new ForbiddenException('Destination facility is outside the assigned geographic scope');
      }
      return;
    }

    if (relationship === 'TRANSPORT_MEMBER_OR_INSPECTOR') {
      if (await this.isTransportMember(client, context, target)) return;
      const isInspector = context.governmentRoles.some((role) => role.role === 'INSPECTOR');
      if (!isInspector) throw new ForbiddenException('Transport membership or inspector role required');
      const producer = await client.organization.findUnique({
        where: { id: target.producerOrganizationId },
      });
      if (!producer || !this.scope.canAccessOrganization(context, producer)) {
        throw new ForbiddenException('Manifest is outside the assigned geographic scope');
      }
      return;
    }

    throw new ForbiddenException(`Unsupported workflow relationship: ${relationship}`);
  }

  private async prepareActionData(
    client: ManifestClient,
    action: string,
    metadata: Record<string, unknown>,
    manifest: Manifest,
    context: AccessContext,
    meta: RequestMeta,
  ): Promise<{ data: Prisma.ManifestUncheckedUpdateInput; metadata: Record<string, unknown> }> {
    const safe = this.pickMetadata(metadata, [
      'reason',
      'location',
      'documentIds',
      'receivedQuantity',
      'acceptedQuantity',
      'rejectedQuantity',
      'unitCode',
      'methodId',
      'treatmentDate',
      'processedQuantity',
      'residualQuantity',
      'residualUnitCode',
      'destinationName',
      'destinationType',
      'address',
      'destinationQuantity',
      'destinationUnitCode',
      'certificateNumber',
      'notes',
      'transporterOrganizationId',
      'transporterEstablishmentId',
      'vehicleId',
    ]);

    if (action === 'reject' || action === 'reportIncident') {
      const reason = safe.reason;
      if (typeof reason !== 'string' || reason.trim().length < 3) {
        throw new BadRequestException('A reason is required for this action');
      }
    }

    if (action === 'receive' || action === 'partiallyReceive') {
      await this.treatment.recordReception(client, action, metadata, manifest, context, meta);
    } else if (action === 'startTreatment') {
      await this.treatment.startOperation(client, metadata, manifest, context, meta);
    } else if (action === 'completeTreatment') {
      await this.treatment.completeOperation(client, metadata, manifest, context, meta);
    } else if (action === 'close') {
      await this.treatment.assertClosureReady(client, manifest.id);
    }

    if (action !== 'assignTransporter') {
      return { data: {}, metadata: safe };
    }

    const transporterOrganizationId =
      typeof safe.transporterOrganizationId === 'string'
        ? safe.transporterOrganizationId
        : manifest.transporterOrganizationId;
    if (!transporterOrganizationId) {
      throw new BadRequestException('transporterOrganizationId is required');
    }
    const transporter = await client.organization.findUnique({
      where: { id: transporterOrganizationId },
    });
    if (!transporter || transporter.type !== 'TRANSPORTER' || transporter.approvalStatus !== 'APPROVED') {
      throw new BadRequestException('Transporter organization is not approved');
    }

    const transporterEstablishmentId =
      typeof safe.transporterEstablishmentId === 'string'
        ? safe.transporterEstablishmentId
        : manifest.transporterEstablishmentId;
    if (transporterEstablishmentId) {
      const establishment = await client.establishment.findUnique({
        where: { id: transporterEstablishmentId },
      });
      if (!establishment || establishment.organizationId !== transporterOrganizationId) {
        throw new BadRequestException('Transporter establishment does not belong to the transporter');
      }
    }

    const vehicleId = typeof safe.vehicleId === 'string' ? safe.vehicleId : manifest.vehicleId;
    if (vehicleId) {
      const vehicle = await client.vehicle.findUnique({ where: { id: vehicleId } });
      if (!vehicle || vehicle.organizationId !== transporterOrganizationId) {
        throw new BadRequestException('Vehicle does not belong to the transporter');
      }
    }

    return {
      data: {
        transporterOrganizationId,
        transporterEstablishmentId,
        vehicleId,
      },
      metadata: {
        ...safe,
        transporterOrganizationId,
        transporterEstablishmentId,
        vehicleId,
      },
    };
  }

  private pickMetadata(
    metadata: Record<string, unknown>,
    keys: string[],
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const key of keys) {
      const value = metadata[key];
      if (value !== undefined) result[key] = value;
    }
    return result;
  }

  private async scopedManifest(id: string, context: AccessContext): Promise<Manifest> {
    const manifest = await this.prisma.manifest.findFirst({
      where: { AND: [{ id }, manifestWhere(context)] },
    });
    if (!manifest) throw new NotFoundException('Manifest not found');
    return manifest;
  }

  private parseSort(sort: string | undefined): Prisma.ManifestOrderByWithRelationInput {
    const [field, direction] = (sort ?? '').split(':');
    const allowed = ['createdAt', 'updatedAt', 'reference', 'status', 'quantity'] as const;
    if (!field || !allowed.some((item) => item === field)) return { createdAt: 'desc' };
    const order = direction === 'asc' ? 'asc' : 'desc';
    return { [field]: order } as Prisma.ManifestOrderByWithRelationInput;
  }

  private toRecord(manifest: Manifest): ManifestRecord {
    return {
      id: manifest.id,
      reference: manifest.reference,
      status: manifest.status,
      version: manifest.version,
      producerOrganizationId: manifest.producerOrganizationId,
      producerEstablishmentId: manifest.producerEstablishmentId,
      wasteCodeId: manifest.wasteCodeId,
      description: manifest.description,
      quantity: manifest.quantity.toString(),
      unitCode: manifest.unitCode,
      packagingInfo: manifest.packagingInfo,
      collectionDate: manifest.collectionDate?.toISOString() ?? null,
      transporterOrganizationId: manifest.transporterOrganizationId,
      transporterEstablishmentId: manifest.transporterEstablishmentId,
      vehicleId: manifest.vehicleId,
      destinationFacilityId: manifest.destinationFacilityId,
      expectedTreatmentMethodId: manifest.expectedTreatmentMethodId,
      isDemo: manifest.isDemo,
      createdAt: manifest.createdAt.toISOString(),
      updatedAt: manifest.updatedAt.toISOString(),
    };
  }

  private toEventRecord(event: ManifestEvent): ManifestEventRecord {
    return {
      id: event.id,
      manifestId: event.manifestId,
      eventType: event.eventType,
      previousStatus: event.previousStatus,
      newStatus: event.newStatus,
      actorId: event.actorId,
      organizationId: event.organizationId,
      metadata: jsonObject(event.metadata),
      createdAt: event.createdAt.toISOString(),
    };
  }

  private async record(
    client: ManifestClient,
    context: AccessContext,
    meta: RequestMeta,
    action: AuditAction,
    eventType: string,
    manifest: Manifest,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.audit.log(client, {
      action,
      entityType: 'manifest',
      entityId: manifest.id,
      actorId: context.user.id,
      organizationId: context.activeOrganizationId ?? manifest.producerOrganizationId,
      metadata: payload as Prisma.InputJsonValue,
      ...meta,
    });
    await this.outbox.write(client, {
      aggregateType: 'manifest',
      aggregateId: manifest.id,
      eventType,
      payload: payload as Prisma.InputJsonValue,
    });
  }
}
