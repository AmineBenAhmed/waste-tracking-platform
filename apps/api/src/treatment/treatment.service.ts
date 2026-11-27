import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AuditAction,
  Prisma,
  type FinalDestinationRecord,
  type Manifest,
  type ManifestEvent,
  type ReceptionRecord,
  type TreatmentCertificate,
  type TreatmentFacility,
  type TreatmentOperation,
} from '../generated/prisma/client';
import {
  type FacilityOperatingStatus,
  type FinalDestinationRecordItem,
  type ReceptionRecordItem,
  type TreatmentCertificateRecord,
  type TreatmentEventRecord,
  type TreatmentFacilityRecord,
  type TreatmentOperationRecord,
} from '@wtp/shared-types';
import type {
  FinalDestinationFilterInput,
  ReceptionFilterInput,
  TreatmentCertificateFilterInput,
  TreatmentEventFilterInput,
  TreatmentFacilityFilterInput,
  TreatmentOperationFilterInput,
} from '@wtp/shared-validation';
import type { AccessContext } from '../identity/access/access.types';
import type { RequestMeta } from '../identity/auth/auth.service';
import { PrismaService } from '../common/prisma/prisma.service';
import {
  finalDestinationWhere,
  receptionWhere,
  treatmentCertificateWhere,
  treatmentEventWhere,
  treatmentFacilityWhere,
  treatmentOperationWhere,
} from './treatment-policy';

type Client = Prisma.TransactionClient | PrismaService;
type Metadata = Record<string, unknown>;
type FacilityWithOrganization = Prisma.TreatmentFacilityGetPayload<{ include: { organization: true } }>;

@Injectable()
export class TreatmentService {
  constructor(private readonly prisma: PrismaService) {}

  async listFacilities(query: TreatmentFacilityFilterInput, context: AccessContext) {
    const clauses: Prisma.TreatmentFacilityWhereInput[] = [treatmentFacilityWhere(context)];
    if (!query.includeDemo) clauses.push({ isDemo: false });
    if (query.organizationId) clauses.push({ organizationId: query.organizationId });
    if (query.operatingStatus) clauses.push({ operatingStatus: query.operatingStatus });
    const where: Prisma.TreatmentFacilityWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.treatmentFacility.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.treatmentFacility.count({ where }),
    ]);
    return { items: items.map((item) => this.facilityRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async listReceptions(query: ReceptionFilterInput, context: AccessContext) {
    const clauses: Prisma.ReceptionRecordWhereInput[] = [receptionWhere(context)];
    if (!query.includeDemo) clauses.push({ manifest: { isDemo: false } });
    if (query.facilityId) clauses.push({ facilityId: query.facilityId });
    if (query.manifestId) clauses.push({ manifestId: query.manifestId });
    const where: Prisma.ReceptionRecordWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.receptionRecord.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.receptionRecord.count({ where }),
    ]);
    return { items: items.map((item) => this.receptionRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async listOperations(query: TreatmentOperationFilterInput, context: AccessContext) {
    const clauses: Prisma.TreatmentOperationWhereInput[] = [treatmentOperationWhere(context)];
    if (!query.includeDemo) clauses.push({ manifest: { isDemo: false } });
    if (query.facilityId) clauses.push({ facilityId: query.facilityId });
    if (query.manifestId) clauses.push({ manifestId: query.manifestId });
    if (query.status) clauses.push({ status: query.status });
    const where: Prisma.TreatmentOperationWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.treatmentOperation.findMany({
        where,
        orderBy: { treatmentDate: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.treatmentOperation.count({ where }),
    ]);
    return { items: items.map((item) => this.operationRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async listCertificates(query: TreatmentCertificateFilterInput, context: AccessContext) {
    const clauses: Prisma.TreatmentCertificateWhereInput[] = [treatmentCertificateWhere(context)];
    if (!query.includeDemo) clauses.push({ operation: { manifest: { isDemo: false } } });
    if (query.operationId) clauses.push({ operationId: query.operationId });
    const where: Prisma.TreatmentCertificateWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.treatmentCertificate.findMany({
        where,
        orderBy: { issuedAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.treatmentCertificate.count({ where }),
    ]);
    return { items: items.map((item) => this.certificateRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async listDestinations(query: FinalDestinationFilterInput, context: AccessContext) {
    const clauses: Prisma.FinalDestinationRecordWhereInput[] = [finalDestinationWhere(context)];
    if (!query.includeDemo) clauses.push({ operation: { manifest: { isDemo: false } } });
    if (query.operationId) clauses.push({ operationId: query.operationId });
    const where: Prisma.FinalDestinationRecordWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.finalDestinationRecord.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.finalDestinationRecord.count({ where }),
    ]);
    return { items: items.map((item) => this.destinationRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async listEvents(query: TreatmentEventFilterInput, context: AccessContext) {
    const clauses: Prisma.ManifestEventWhereInput[] = [treatmentEventWhere(context)];
    if (!query.includeDemo) clauses.push({ manifest: { isDemo: false } });
    if (query.manifestId) clauses.push({ manifestId: query.manifestId });
    if (query.eventType) clauses.push({ eventType: query.eventType });
    const where: Prisma.ManifestEventWhereInput = { AND: clauses };
    const [items, total] = await Promise.all([
      this.prisma.manifestEvent.findMany({
        where,
        include: { manifest: true },
        orderBy: { createdAt: query.sort === 'createdAt:asc' ? 'asc' : 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.manifestEvent.count({ where }),
    ]);
    return { items: items.map((item) => this.eventRecord(item)), total, page: query.page, pageSize: query.pageSize };
  }

  async recordReception(client: Client, action: string, metadata: Metadata, manifest: Manifest, context: AccessContext, meta: RequestMeta) {
    const facilityId = this.requiredString(manifest.destinationFacilityId, 'destinationFacilityId');
    const facility = await this.assertFacilityReady(client, facilityId, manifest.wasteCodeId);

    const received = this.decimal(this.requiredString(metadata.receivedQuantity, 'receivedQuantity'), 'receivedQuantity');
    const accepted = this.decimal(this.requiredString(metadata.acceptedQuantity, 'acceptedQuantity'), 'acceptedQuantity');
    const rejected = this.decimal(this.stringValue(metadata.rejectedQuantity) ?? '0', 'rejectedQuantity');
    const unitCode = this.stringValue(metadata.unitCode) ?? manifest.unitCode;
    if (
      received.lessThanOrEqualTo(0) ||
      accepted.lessThan(0) ||
      rejected.lessThan(0) ||
      !accepted.plus(rejected).equals(received) ||
      received.greaterThan(manifest.quantity) ||
      unitCode !== manifest.unitCode
    ) {
      throw new BadRequestException('Reception quantities are inconsistent');
    }

    const reception = await client.receptionRecord.create({
      data: {
        manifestId: manifest.id,
        facilityId,
        receivedAt: new Date(this.stringValue(metadata.receivedAt) ?? new Date().toISOString()),
        receivedQuantity: received,
        acceptedQuantity: accepted,
        rejectedQuantity: rejected,
        unitCode,
        acceptedById: context.user.id,
        notes: this.stringValue(metadata.notes),
      },
    });
    await this.audit(client, context, meta, `treatment.${action}`, reception.id, facility.organizationId, {
      manifestId: manifest.id,
      facilityId,
      receivedQuantity: reception.receivedQuantity.toString(),
      acceptedQuantity: reception.acceptedQuantity.toString(),
      rejectedQuantity: reception.rejectedQuantity.toString(),
    });
    return reception;
  }

  async startOperation(client: Client, metadata: Metadata, manifest: Manifest, context: AccessContext, meta: RequestMeta) {
    const reception = await client.receptionRecord.findUnique({ where: { manifestId: manifest.id } });
    if (!reception || reception.acceptedQuantity.lessThanOrEqualTo(0)) {
      throw new BadRequestException('A reception with accepted quantity is required before treatment');
    }
    const facility = await this.assertFacilityReady(client, reception.facilityId, manifest.wasteCodeId);
    const methodId = this.stringValue(metadata.methodId) ?? manifest.expectedTreatmentMethodId;
    if (!methodId) throw new BadRequestException('Treatment method is required');
    const method = await client.treatmentMethod.findUnique({ where: { id: methodId } });
    if (!method || !method.isActive) throw new BadRequestException('Treatment method is not active');
    const documentIds = this.stringArray(metadata.documentIds);
    await this.assertEvidenceDocuments(client, documentIds, facility.organizationId);

    const operation = await client.treatmentOperation.create({
      data: {
        manifestId: manifest.id,
        facilityId: reception.facilityId,
        receptionId: reception.id,
        methodId,
        treatmentDate: new Date(this.stringValue(metadata.treatmentDate) ?? new Date().toISOString()),
        processedQuantity: reception.acceptedQuantity,
        unitCode: reception.unitCode,
        status: 'IN_PROGRESS',
        evidenceDocumentIds: documentIds,
        createdById: context.user.id,
      },
    });
    await this.audit(client, context, meta, 'treatment.started', operation.id, facility.organizationId, {
      manifestId: manifest.id,
      methodId,
    });
    return operation;
  }

  async completeOperation(client: Client, metadata: Metadata, manifest: Manifest, context: AccessContext, meta: RequestMeta) {
    const operation = await client.treatmentOperation.findFirst({
      where: { manifestId: manifest.id },
      orderBy: { createdAt: 'desc' },
    });
    if (!operation || operation.status !== 'IN_PROGRESS') {
      throw new BadRequestException('An in-progress treatment operation is required');
    }
    const facility = await this.assertFacilityReady(client, operation.facilityId, manifest.wasteCodeId);
    const reception = await client.receptionRecord.findUnique({ where: { manifestId: manifest.id } });
    if (!reception) throw new BadRequestException('A reception is required before completing treatment');
    const processed = this.decimal(this.requiredString(metadata.processedQuantity, 'processedQuantity'), 'processedQuantity');
    if (processed.lessThanOrEqualTo(0)) throw new BadRequestException('processedQuantity must be positive');
    if (!processed.equals(reception.acceptedQuantity)) {
      throw new BadRequestException('processedQuantity must reconcile with the accepted reception quantity');
    }
    const residualValue = this.stringValue(metadata.residualQuantity)
      ? this.decimal(this.requiredString(metadata.residualQuantity, 'residualQuantity'), 'residualQuantity')
      : this.decimal('0', 'residualQuantity');
    const destination = this.decimal(
      this.stringValue(metadata.destinationQuantity) ?? processed.toString(),
      'destinationQuantity',
    );
    if (!destination.plus(residualValue).equals(processed)) {
      throw new BadRequestException('Destination and residual quantities must equal the processed quantity');
    }
    const destinationUnitCode = this.stringValue(metadata.destinationUnitCode) ?? operation.unitCode;
    const residualUnitCode = this.stringValue(metadata.residualUnitCode) ?? operation.unitCode;
    if (destinationUnitCode !== operation.unitCode || residualUnitCode !== operation.unitCode) {
      throw new BadRequestException('Treatment quantities must use the reception unit');
    }
    const documentIds = this.stringArray(metadata.documentIds);
    await this.assertEvidenceDocuments(client, documentIds, facility.organizationId);

    const updated = await client.treatmentOperation.update({
      where: { id: operation.id },
      data: {
        status: 'COMPLETED',
        processedQuantity: processed,
        residualQuantity: this.stringValue(metadata.residualQuantity) ? residualValue : null,
        residualUnitCode: this.stringValue(metadata.residualQuantity) ? residualUnitCode : null,
        evidenceDocumentIds: documentIds,
      },
    });
    await client.finalDestinationRecord.create({
      data: {
        operationId: operation.id,
        destinationName: this.requiredString(metadata.destinationName, 'destinationName'),
        destinationType: this.requiredString(metadata.destinationType, 'destinationType'),
        address: this.requiredString(metadata.address, 'address'),
        quantity: destination,
        unitCode: destinationUnitCode,
        notes: this.stringValue(metadata.notes),
      },
    });
    const certificateNumber = this.stringValue(metadata.certificateNumber) ?? `TC-${manifest.reference}`;
    await client.treatmentCertificate.create({
      data: {
        operationId: operation.id,
        certificateNumber,
        issuedAt: new Date(),
        issuedById: context.user.id,
        documentId: documentIds[0],
        metadata: {
          manifestId: manifest.id,
          manifestReference: manifest.reference,
          methodId: operation.methodId,
          processedQuantity: processed.toString(),
        } as Prisma.InputJsonValue,
      },
    });
    await this.audit(client, context, meta, 'treatment.completed', operation.id, facility.organizationId, {
      manifestId: manifest.id,
      certificateNumber,
      processedQuantity: processed.toString(),
    });
    return updated;
  }

  async assertClosureReady(client: Client, manifestId: string): Promise<void> {
    const reception = await client.receptionRecord.findUnique({ where: { manifestId } });
    const operation = await client.treatmentOperation.findFirst({
      where: { manifestId, status: 'COMPLETED' },
      orderBy: { createdAt: 'desc' },
    });
    if (!reception || !operation) throw new BadRequestException('Reception and completed treatment are required before closing');
    const certificate = await client.treatmentCertificate.findUnique({ where: { operationId: operation.id } });
    const destination = await client.finalDestinationRecord.findUnique({ where: { operationId: operation.id } });
    if (!certificate || !destination) {
      throw new BadRequestException('Treatment certificate and final destination are required before closing');
    }
  }

  private async assertFacilityReady(client: Client, facilityId: string, wasteCodeId: string): Promise<FacilityWithOrganization> {
    const facility = await client.treatmentFacility.findUnique({
      where: { id: facilityId },
      include: { organization: true },
    });
    if (!facility || facility.operatingStatus !== 'ACTIVE' || facility.organization.approvalStatus !== 'APPROVED') {
      throw new BadRequestException('Destination facility is not approved for treatment');
    }
    await this.assertAuthorizedWaste(client, facilityId, wasteCodeId);
    return facility;
  }

  private async assertEvidenceDocuments(client: Client, documentIds: string[], organizationId: string): Promise<void> {
    if (documentIds.length === 0) return;
    const found = await client.document.findMany({
      where: { id: { in: documentIds }, organizationId },
      select: { id: true },
    });
    if (new Set(found.map((document) => document.id)).size !== new Set(documentIds).size) {
      throw new BadRequestException('Evidence documents must belong to the treatment organization');
    }
  }

  private async assertAuthorizedWaste(client: Client, facilityId: string, wasteCodeId: string): Promise<void> {
    const authorization = await client.facilityAuthorizedWaste.findUnique({
      where: { facilityId_wasteCodeId: { facilityId, wasteCodeId } },
    });
    const now = new Date();
    if (
      !authorization ||
      authorization.status !== 'ACTIVE' ||
      (authorization.validFrom && authorization.validFrom > now) ||
      (authorization.validTo && authorization.validTo < now)
    ) {
      throw new BadRequestException('Facility is not authorized for this waste code');
    }
  }

  private async audit(client: Client, context: AccessContext, meta: RequestMeta, eventType: string, entityId: string, organizationId: string | null, payload: Metadata) {
    await client.auditLog.create({
      data: {
        action: AuditAction.MANIFEST_UPDATED,
        entityType: 'treatment',
        entityId,
        actorId: context.user.id,
        ...(organizationId ? { organizationId } : {}),
        metadata: { eventType, ...payload } as Prisma.InputJsonValue,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      },
    });
    await client.$executeRaw`SELECT set_config('app.outbox', 'on', true)`;
    await client.outboxEvent.create({
      data: {
        aggregateType: 'treatment',
        aggregateId: entityId,
        eventType,
        payload: payload as Prisma.InputJsonValue,
      },
    });
  }

  private requiredString(value: unknown, field: string): string {
    const result = this.stringValue(value);
    if (!result) throw new BadRequestException(`${field} is required`);
    return result;
  }

  private stringValue(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
  }

  private stringArray(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  }

  private decimal(value: string, field: string): Prisma.Decimal {
    try {
      return new Prisma.Decimal(value);
    } catch {
      throw new BadRequestException(`${field} must be a decimal value`);
    }
  }

  private facilityRecord(item: TreatmentFacility
): TreatmentFacilityRecord {
    return {
      id: item.id,
      organizationId: item.organizationId,
      establishmentId: item.establishmentId,
      facilityType: item.facilityType,
      processingCapacity: item.processingCapacity?.toString() ?? null,
      capacityUnitCode: item.capacityUnitCode,
      operatingStatus: item.operatingStatus as FacilityOperatingStatus,
      isDemo: item.isDemo,
    };
  }

  private receptionRecord(item: ReceptionRecord
): ReceptionRecordItem {
    return {
      id: item.id,
      manifestId: item.manifestId,
      facilityId: item.facilityId,
      receivedAt: item.receivedAt.toISOString(),
      receivedQuantity: item.receivedQuantity.toString(),
      acceptedQuantity: item.acceptedQuantity.toString(),
      rejectedQuantity: item.rejectedQuantity.toString(),
      unitCode: item.unitCode,
      acceptedById: item.acceptedById,
      notes: item.notes,
    };
  }

  private operationRecord(item: TreatmentOperation
): TreatmentOperationRecord {
    return {
      id: item.id,
      manifestId: item.manifestId,
      facilityId: item.facilityId,
      receptionId: item.receptionId,
      methodId: item.methodId,
      treatmentDate: item.treatmentDate.toISOString(),
      processedQuantity: item.processedQuantity.toString(),
      unitCode: item.unitCode,
      residualQuantity: item.residualQuantity?.toString() ?? null,
      residualUnitCode: item.residualUnitCode,
      status: item.status,
      evidenceDocumentIds: item.evidenceDocumentIds,
    };
  }

  private certificateRecord(item: TreatmentCertificate
): TreatmentCertificateRecord {
    return {
      id: item.id,
      operationId: item.operationId,
      certificateNumber: item.certificateNumber,
      issuedAt: item.issuedAt.toISOString(),
      issuedById: item.issuedById,
      documentId: item.documentId,
      metadata: item.metadata as Record<string, unknown>,
    };
  }

  private destinationRecord(item: FinalDestinationRecord
): FinalDestinationRecordItem {
    return {
      id: item.id,
      operationId: item.operationId,
      destinationName: item.destinationName,
      destinationType: item.destinationType,
      address: item.address,
      quantity: item.quantity.toString(),
      unitCode: item.unitCode,
      notes: item.notes,
    };
  }

  private eventRecord(item: ManifestEvent & { manifest: Manifest }): TreatmentEventRecord {
    return {
      id: item.id,
      manifestId: item.manifestId,
      manifestReference: item.manifest.reference,
      eventType: item.eventType as TreatmentEventRecord['eventType'],
      previousStatus: item.previousStatus,
      newStatus: item.newStatus,
      organizationId: item.organizationId,
      metadata: item.metadata as Record<string, unknown>,
      createdAt: item.createdAt.toISOString(),
    };
  }
}
