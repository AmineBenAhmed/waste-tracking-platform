import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ManifestEventType, ManifestStatus } from '../src/generated/prisma/client';
import argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { withMaintenance } from './maintenance';

jest.setTimeout(90000);

const startedAt = new Date();
const suffix = Date.now().toString(36);
const password = 'Phase4Test123!';
const producerEmail = `phase4-producer-${suffix}@example.test`;
const transporterEmail = `phase4-transporter-${suffix}@example.test`;
const facilityEmail = `phase4-facility-${suffix}@example.test`;
const otherEmail = `phase4-other-${suffix}@example.test`;
const wasteCode = `W4-${suffix}`;

interface AuthBody {
  accessToken: string;
  tokenType: string;
}

interface ManifestBody {
  id: string;
  reference: string;
  status: string;
  version: number;
}

const transitionDefs: Array<{
  fromStatus: ManifestStatus;
  toStatus: ManifestStatus;
  action: string;
  requiredPermission: string;
  requiredRelationship: string;
  eventType: ManifestEventType;
}> = [
  { fromStatus: 'DRAFT', toStatus: 'DRAFT', action: 'create', requiredPermission: 'manifest:create', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ManifestCreated' },
  { fromStatus: 'DRAFT', toStatus: 'SUBMITTED', action: 'submit', requiredPermission: 'manifest:submit', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ManifestSubmitted' },
  { fromStatus: 'SUBMITTED', toStatus: 'PRODUCER_CONFIRMED', action: 'confirm', requiredPermission: 'manifest:confirm', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ProducerConfirmed' },
  { fromStatus: 'PRODUCER_CONFIRMED', toStatus: 'TRANSPORTER_ASSIGNED', action: 'assignTransporter', requiredPermission: 'manifest:assign-transporter', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'TransporterAssigned' },
  { fromStatus: 'TRANSPORTER_ASSIGNED', toStatus: 'COLLECTED', action: 'collect', requiredPermission: 'manifest:collect', requiredRelationship: 'TRANSPORT_MEMBER', eventType: 'WasteCollected' },
  { fromStatus: 'COLLECTED', toStatus: 'IN_TRANSIT', action: 'depart', requiredPermission: 'manifest:collect', requiredRelationship: 'TRANSPORT_MEMBER', eventType: 'TransportDeparted' },
  { fromStatus: 'IN_TRANSIT', toStatus: 'RECEIVED', action: 'receive', requiredPermission: 'manifest:receive', requiredRelationship: 'FACILITY_MEMBER', eventType: 'WasteReceived' },
  { fromStatus: 'RECEIVED', toStatus: 'TREATMENT_IN_PROGRESS', action: 'startTreatment', requiredPermission: 'manifest:treat', requiredRelationship: 'FACILITY_MEMBER', eventType: 'TreatmentStarted' },
  { fromStatus: 'TREATMENT_IN_PROGRESS', toStatus: 'TREATMENT_COMPLETED', action: 'completeTreatment', requiredPermission: 'manifest:treat', requiredRelationship: 'FACILITY_MEMBER', eventType: 'TreatmentCompleted' },
  { fromStatus: 'TREATMENT_COMPLETED', toStatus: 'CLOSED', action: 'close', requiredPermission: 'manifest:close', requiredRelationship: 'FACILITY_OR_GOVERNMENT_MEMBER', eventType: 'ManifestClosed' },
  { fromStatus: 'IN_TRANSIT', toStatus: 'REJECTED', action: 'reject', requiredPermission: 'manifest:reject', requiredRelationship: 'FACILITY_OR_GOVERNMENT_MEMBER', eventType: 'WasteRejected' },
  { fromStatus: 'DRAFT', toStatus: 'CANCELLED', action: 'cancel', requiredPermission: 'manifest:cancel', requiredRelationship: 'PRODUCER_MEMBER', eventType: 'ManifestCancelled' },
  { fromStatus: 'COLLECTED', toStatus: 'INCIDENT_REPORTED', action: 'reportIncident', requiredPermission: 'manifest:incident', requiredRelationship: 'TRANSPORT_MEMBER_OR_INSPECTOR', eventType: 'IncidentReported' },
  { fromStatus: 'REJECTED', toStatus: 'RETURNED', action: 'return', requiredPermission: 'manifest:return', requiredRelationship: 'TRANSPORT_MEMBER', eventType: 'WasteReturned' },
];

describe('manifest workflow (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let producerToken: AuthBody;
  let transporterToken: AuthBody;
  let facilityToken: AuthBody;
  let otherToken: AuthBody;
  let producerOrgId: string;
  let transporterOrgId: string;
  let facilityOrgId: string;
  let producerEstablishmentId: string;
  let facilityId: string;
  let treatmentMethodId: string;
  let wasteCodeId: string;
  let manifestId: string;
  let manifestReference: string;
  let otherProducerOrgId: string;
  let transitionSnapshots: Array<{
    where: { fromStatus: ManifestStatus; toStatus: ManifestStatus; action: string };
    previous: { requiredPermission: string; requiredRelationship: string; eventType: ManifestEventType; enabled: boolean } | null;
  }> = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = moduleRef.get(PrismaService);
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();

    transitionSnapshots = [];
    for (const transition of transitionDefs) {
      const where = {
        fromStatus: transition.fromStatus,
        toStatus: transition.toStatus,
        action: transition.action,
      };
      const previous = await prisma.workflowTransition.findUnique({ where: { fromStatus_toStatus_action: where } });
      transitionSnapshots.push({
        where,
        previous: previous
          ? {
            requiredPermission: previous.requiredPermission,
            requiredRelationship: previous.requiredRelationship,
            eventType: previous.eventType,
            enabled: previous.enabled,
          }
          : null,
      });
      await prisma.workflowTransition.upsert({
        where: {
          fromStatus_toStatus_action: where,
        },
        update: {
          requiredPermission: transition.requiredPermission,
          requiredRelationship: transition.requiredRelationship,
          eventType: transition.eventType,
          enabled: true,
        },
        create: transition,
      });
    }

    const passwordHash = await argon2.hash(password);
    const producerUser = await prisma.user.create({
      data: { email: producerEmail, firstName: 'Phase', lastName: 'Producer', passwordHash },
    });
    const transporterUser = await prisma.user.create({
      data: { email: transporterEmail, firstName: 'Phase', lastName: 'Transporter', passwordHash },
    });
    const facilityUser = await prisma.user.create({
      data: { email: facilityEmail, firstName: 'Phase', lastName: 'Facility', passwordHash },
    });
    const otherUser = await prisma.user.create({
      data: { email: otherEmail, firstName: 'Other', lastName: 'Producer', passwordHash },
    });

    const producerOrg = await prisma.organization.create({
      data: {
        legalName: `Phase4 Producer ${suffix}`,
        registrationIdentifier: `P4P-${suffix}`,
        type: 'PRODUCER',
        addressLine1: '1 Route Test',
        city: 'Tunis',
        governorate: 'Tunis',
        delegation: 'Tunis Centre',
        responsibleName: 'Phase Producer',
        approvalStatus: 'APPROVED',
      },
    });
    producerOrgId = producerOrg.id;
    otherProducerOrgId = (
      await prisma.organization.create({
        data: {
          legalName: `Phase4 Other Producer ${suffix}`,
          registrationIdentifier: `P4O-${suffix}`,
          type: 'PRODUCER',
          addressLine1: '2 Route Test',
          city: 'Sfax',
          governorate: 'Sfax',
          delegation: 'Sfax Ville',
          responsibleName: 'Other Producer',
          approvalStatus: 'APPROVED',
        },
      })
    ).id;
    const transporterOrg = await prisma.organization.create({
      data: {
        legalName: `Phase4 Transporter ${suffix}`,
        registrationIdentifier: `P4T-${suffix}`,
        type: 'TRANSPORTER',
        addressLine1: '3 Route Test',
        city: 'Sousse',
        governorate: 'Sousse',
        delegation: 'Sousse Jawhara',
        responsibleName: 'Phase Transporter',
        approvalStatus: 'APPROVED',
      },
    });
    transporterOrgId = transporterOrg.id;
    const facilityOrg = await prisma.organization.create({
      data: {
        legalName: `Phase4 Facility ${suffix}`,
        registrationIdentifier: `P4F-${suffix}`,
        type: 'TREATMENT_FACILITY',
        addressLine1: '4 Route Test',
        city: 'Monastir',
        governorate: 'Monastir',
        delegation: 'Monastir',
        responsibleName: 'Phase Facility',
        approvalStatus: 'APPROVED',
      },
    });
    facilityOrgId = facilityOrg.id;

    await prisma.organizationMember.createMany({
      data: [
        { organizationId: producerOrgId, userId: producerUser.id, roles: ['PRODUCER'] },
        { organizationId: otherProducerOrgId, userId: otherUser.id, roles: ['PRODUCER'] },
        { organizationId: transporterOrgId, userId: transporterUser.id, roles: ['TRANSPORTER'] },
        { organizationId: facilityOrgId, userId: facilityUser.id, roles: ['TREATMENT_OPERATOR'] },
      ],
    });

    producerEstablishmentId = (
      await prisma.establishment.create({
        data: {
          organizationId: producerOrgId,
          name: 'Site producteur',
          code: `SITE-P-${suffix}`,
          type: 'PRODUCTION',
          addressLine1: '1 Route Test',
          city: 'Tunis',
          governorate: 'Tunis',
          delegation: 'Tunis Centre',
        },
      })
    ).id;
    const facilityEstablishmentId = (
      await prisma.establishment.create({
        data: {
          organizationId: facilityOrgId,
          name: 'Centre de traitement',
          code: `SITE-F-${suffix}`,
          type: 'TREATMENT',
          addressLine1: '4 Route Test',
          city: 'Monastir',
          governorate: 'Monastir',
          delegation: 'Monastir',
        },
      })
    ).id;
    facilityId = (
      await prisma.treatmentFacility.create({
        data: {
          organizationId: facilityOrgId,
          establishmentId: facilityEstablishmentId,
          facilityType: 'RECYCLING',
        },
      })
    ).id;
    treatmentMethodId = (
      await prisma.treatmentMethod.create({
        data: {
          code: `METHOD-${suffix}`,
          nameFr: 'Méthode de test',
          nameEn: 'Test method',
          nameAr: 'طريقة اختبار',
          category: 'RECYCLING',
        },
      })
    ).id;
    wasteCodeId = (
      await prisma.wasteCode.create({
        data: {
          code: wasteCode,
          nameFr: 'Déchet de test',
          nameEn: 'Test waste',
          nameAr: 'نفاية اختبار',
          status: 'ACTIVE',
          isDemo: false,
          source: 'PHASE4_TEST',
        },
      })
    ).id;
    await prisma.facilityAuthorizedWaste.create({
      data: { facilityId, wasteCodeId, status: 'ACTIVE' },
    });
    await prisma.vehicle.create({
      data: {
        organizationId: transporterOrgId,
        registrationNumber: `V4-${suffix}`,
        type: 'TRUCK',
      },
    });

    const login = async (email: string): Promise<AuthBody> =>
      (
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ email, password })
          .expect(201)
      ).body as AuthBody;
    producerToken = await login(producerEmail);
    transporterToken = await login(transporterEmail);
    facilityToken = await login(facilityEmail);
    otherToken = await login(otherEmail);
  });

  afterAll(async () => {
    if (prisma) {
      await withMaintenance(prisma, async (tx) => {
        const organizations = await tx.organization.findMany({
          where: {
            registrationIdentifier: {
              in: [`P4P-${suffix}`, `P4O-${suffix}`, `P4T-${suffix}`, `P4F-${suffix}`],
            },
          },
          select: { id: true },
        });
        const organizationIds = organizations.map((organization) => organization.id);
        const manifests = await tx.manifest.findMany({
          where: { producerOrganizationId: { in: organizationIds } },
          select: { id: true },
        });
        const manifestIds = manifests.map((manifest) => manifest.id);
        const operations = await tx.treatmentOperation.findMany({
          where: { manifestId: { in: manifestIds } },
          select: { id: true },
        });
        const operationIds = operations.map((operation) => operation.id);
        const receptions = await tx.receptionRecord.findMany({
          where: { manifestId: { in: manifestIds } },
          select: { id: true },
        });
        const certificates = await tx.treatmentCertificate.findMany({
          where: { operationId: { in: operationIds } },
          select: { id: true },
        });
        const destinations = await tx.finalDestinationRecord.findMany({
          where: { operationId: { in: operationIds } },
          select: { id: true },
        });
        const users = await tx.user.findMany({
          where: { email: { in: [producerEmail, transporterEmail, facilityEmail, otherEmail] } },
          select: { id: true },
        });
        const entityIds = [
          ...manifestIds,
          ...operationIds,
          ...receptions.map((item) => item.id),
          ...certificates.map((item) => item.id),
          ...destinations.map((item) => item.id),
        ];

        await tx.outboxEvent.deleteMany({ where: { aggregateId: { in: entityIds } } });
        await tx.auditLog.deleteMany({
          where: {
            OR: [
              { entityId: { in: entityIds } },
              { actorId: { in: users.map((user) => user.id) } },
            ],
          },
        });
        await tx.finalDestinationRecord.deleteMany({ where: { operationId: { in: operationIds } } });
        await tx.treatmentCertificate.deleteMany({ where: { operationId: { in: operationIds } } });
        await tx.treatmentOperation.deleteMany({ where: { id: { in: operationIds } } });
        await tx.receptionRecord.deleteMany({ where: { manifestId: { in: manifestIds } } });
        await tx.manifestEvent.deleteMany({ where: { manifestId: { in: manifestIds } } });
        await tx.manifest.deleteMany({ where: { id: { in: manifestIds } } });
        await tx.vehicle.deleteMany({ where: { organizationId: { in: organizationIds } } });
        if (facilityId) await tx.facilityAuthorizedWaste.deleteMany({ where: { facilityId } });
        await tx.treatmentFacility.deleteMany({ where: { organizationId: { in: organizationIds } } });
        if (treatmentMethodId) await tx.treatmentMethod.deleteMany({ where: { id: treatmentMethodId } });
        if (wasteCodeId) await tx.wasteCode.deleteMany({ where: { id: wasteCodeId } });
        await tx.organizationMember.deleteMany({ where: { organizationId: { in: organizationIds } } });
        await tx.establishment.deleteMany({ where: { organizationId: { in: organizationIds } } });
        await tx.organization.deleteMany({ where: { id: { in: organizationIds } } });
        await tx.user.deleteMany({
          where: { email: { in: [producerEmail, transporterEmail, facilityEmail, otherEmail] } },
        });
        for (const snapshot of transitionSnapshots) {
          const where = { fromStatus_toStatus_action: snapshot.where };
          if (snapshot.previous) {
            await tx.workflowTransition.update({ where, data: snapshot.previous });
          } else {
            await tx.workflowTransition.delete({ where });
          }
        }
      });
    }
    await app?.close();
  });

  it('runs the manifest happy path with idempotency, versioning and a timeline', async () => {
    const createBody = {
      producerEstablishmentId,
      wasteCodeId,
      description: 'Phase 4 test manifest',
      quantity: '2.5000',
      unitCode: 't',
      destinationFacilityId: facilityId,
      expectedTreatmentMethodId: treatmentMethodId,
    };
    const createKey = `phase4-create-${suffix}`;
    const created = await request(app.getHttpServer())
      .post('/api/v1/manifests')
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .set('Idempotency-Key', createKey)
      .send(createBody)
      .expect(201);
    const createdBody = created.body as ManifestBody;
    manifestId = createdBody.id;
    manifestReference = createdBody.reference;
    expect(createdBody.status).toBe('DRAFT');
    expect(createdBody.version).toBe(0);

    const replay = await request(app.getHttpServer())
      .post('/api/v1/manifests')
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .set('Idempotency-Key', createKey)
      .send(createBody)
      .expect(201);
    expect((replay.body as ManifestBody).id).toBe(manifestId);

    const action = (
      token: AuthBody,
      name: string,
      version: number,
      idempotencyKey: string,
      metadata: Record<string, unknown> = {},
    ) =>
      request(app.getHttpServer())
        .post(`/api/v1/manifests/${manifestId}/${name}`)
        .set('Authorization', `Bearer ${token.accessToken}`)
        .set('Idempotency-Key', idempotencyKey)
        .send({ version, metadata });

    const submitKey = `phase4-submit-${suffix}`;
    const submitted = await action(producerToken, 'submit', 0, submitKey).expect(201);
    expect((submitted.body as ManifestBody).status).toBe('SUBMITTED');
    expect((submitted.body as ManifestBody).version).toBe(1);
    const replaySubmit = await action(producerToken, 'submit', 0, submitKey).expect(201);
    expect((replaySubmit.body as ManifestBody).version).toBe(1);

    const stale = await action(producerToken, 'confirm', 0, `phase4-stale-${suffix}`).expect(409);
    expect(stale.body.message).toContain('SUBMITTED');
    await action(producerToken, 'confirm', 1, `phase4-confirm-${suffix}`).expect(201);
    await action(
      producerToken,
      'assignTransporter',
      2,
      `phase4-assign-${suffix}`,
      { transporterOrganizationId: transporterOrgId },
    ).expect(201);
    await action(transporterToken, 'collect', 3, `phase4-collect-${suffix}`).expect(201);
    await action(transporterToken, 'depart', 4, `phase4-depart-${suffix}`).expect(201);
    await action(
      facilityToken,
      'receive',
      5,
      `phase4-receive-${suffix}`,
      { receivedQuantity: '2.5000', acceptedQuantity: '2.3000', rejectedQuantity: '0.2000', unitCode: 't', location: 'Centre de traitement' },
    ).expect(201);
    await action(facilityToken, 'startTreatment', 6, `phase4-start-${suffix}`, { methodId: treatmentMethodId }).expect(201);
    await action(facilityToken, 'completeTreatment', 7, `phase4-complete-${suffix}`, {
      processedQuantity: '2.3000',
      destinationQuantity: '2.1000',
      residualQuantity: '0.2000',
      residualUnitCode: 't',
      destinationName: 'Centre de valorisation',
      destinationType: 'MATERIAL_RECOVERY',
      address: '4 Route Test, Monastir',
    }).expect(201);
    const closed = await action(facilityToken, 'close', 8, `phase4-close-${suffix}`).expect(201);
    expect((closed.body as ManifestBody).status).toBe('CLOSED');
    expect((closed.body as ManifestBody).version).toBe(9);

    const events = await request(app.getHttpServer())
      .get(`/api/v1/manifests/${manifestId}/events`)
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .expect(200);
    const eventTypes = (events.body.items as Array<{ eventType: string }>).map((event) => event.eventType);
    expect(eventTypes).toHaveLength(10);
    expect(eventTypes[0]).toBe('ManifestCreated');
    expect(eventTypes[eventTypes.length - 1]).toBe('ManifestClosed');

    const receptions = await request(app.getHttpServer())
      .get('/api/v1/treatment/receptions')
      .set('Authorization', `Bearer ${facilityToken.accessToken}`)
      .expect(200);
    expect((receptions.body.items as Array<{ manifestId: string }>).some((item) => item.manifestId === manifestId)).toBe(true);
    const operationsList = await request(app.getHttpServer())
      .get('/api/v1/treatment/operations')
      .set('Authorization', `Bearer ${facilityToken.accessToken}`)
      .expect(200);
    expect((operationsList.body.items as Array<{ status: string }>).some((item) => item.status === 'COMPLETED')).toBe(true);
    const certificates = await request(app.getHttpServer())
      .get('/api/v1/treatment/certificates')
      .set('Authorization', `Bearer ${facilityToken.accessToken}`)
      .expect(200);
    expect(certificates.body.total).toBeGreaterThan(0);
    const destinations = await request(app.getHttpServer())
      .get('/api/v1/treatment/destinations')
      .set('Authorization', `Bearer ${facilityToken.accessToken}`)
      .expect(200);
    expect((destinations.body.items as Array<{ destinationName: string }>).some((item) => item.destinationName === 'Centre de valorisation')).toBe(true);

    const list = await request(app.getHttpServer())
      .get('/api/v1/manifests')
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .expect(200);
    expect((list.body.items as ManifestBody[]).some((item) => item.reference === manifestReference)).toBe(true);
  });

  it('rejects illegal transitions and hides manifests outside the caller scope', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/manifests')
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .set('Idempotency-Key', `phase4-illegal-create-${suffix}`)
      .send({
        producerEstablishmentId,
        wasteCodeId,
        description: 'Phase 4 illegal transition manifest',
        quantity: '1',
        unitCode: 't',
        destinationFacilityId: facilityId,
      })
      .expect(201);
    const illegalId = (created.body as ManifestBody).id;
    const illegal = await request(app.getHttpServer())
      .post(`/api/v1/manifests/${illegalId}/receive`)
      .set('Authorization', `Bearer ${facilityToken.accessToken}`)
      .set('Idempotency-Key', `phase4-illegal-receive-${suffix}`)
      .send({ version: 0, metadata: { receivedQuantity: '1', acceptedQuantity: '1' } })
      .expect(422);
    expect(illegal.body.message).toContain('DRAFT');

    await request(app.getHttpServer())
      .get(`/api/v1/manifests/${manifestId}`)
      .set('Authorization', `Bearer ${otherToken.accessToken}`)
      .expect(404);
  });

  it('writes audit and outbox records for manifest mutations', async () => {
    const [audits, events] = await withMaintenance(prisma, async (tx) =>
      Promise.all([
        tx.auditLog.findMany({
          where: { entityType: 'manifest', entityId: manifestId, createdAt: { gte: startedAt } },
        }),
        tx.outboxEvent.findMany({
          where: { aggregateType: 'manifest', aggregateId: manifestId, createdAt: { gte: startedAt } },
        }),
      ]),
    );
    expect(audits.some((audit) => audit.action === 'MANIFEST_CREATED')).toBe(true);
    expect(audits.some((audit) => audit.action === 'MANIFEST_TRANSITION')).toBe(true);

    expect(events.some((event) => event.eventType === 'manifest.created')).toBe(true);
    expect(events.some((event) => event.eventType === 'manifest.submit')).toBe(true);
    expect(events.some((event) => event.eventType === 'manifest.close')).toBe(true);
  });
});
