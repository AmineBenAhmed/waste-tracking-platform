import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ManifestStatus } from '../src/generated/prisma/client';
import argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { withMaintenance } from './maintenance';

jest.setTimeout(90000);

const startedAt = new Date();
const suffix = Date.now().toString(36);
const password = 'Phase5Test123!';
const producerEmail = `phase5-producer-${suffix}@example.test`;
const transporterEmail = `phase5-transporter-${suffix}@example.test`;
const driverEmail = `phase5-driver-${suffix}@example.test`;
const otherEmail = `phase5-other-${suffix}@example.test`;
const wasteCode = `OPS-${suffix}`;

interface AuthBody {
  accessToken: string;
  tokenType: string;
}

interface OperationBody {
  id: string;
  status: string;
  version: number;
}

describe('operations (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let producerToken: AuthBody;
  let transporterToken: AuthBody;
  let otherToken: AuthBody;
  let producerOrgId: string;
  let transporterOrgId: string;
  let otherOrgId: string;
  let producerEstablishmentId: string;
  let wasteCodeId: string;
  let driverId: string;
  let vehicleId: string;
  let manifestId: string;
  let planId: string;
  let transportAssignmentId: string;
  let incidentId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = moduleRef.get(PrismaService);
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();

    const passwordHash = await argon2.hash(password);
    const producerUser = await prisma.user.create({
      data: { email: producerEmail, firstName: 'Phase', lastName: 'Producer', passwordHash },
    });
    const transporterUser = await prisma.user.create({
      data: { email: transporterEmail, firstName: 'Phase', lastName: 'Transporter', passwordHash },
    });
    const driverUser = await prisma.user.create({
      data: { email: driverEmail, firstName: 'Phase', lastName: 'Driver', passwordHash },
    });
    const otherUser = await prisma.user.create({
      data: { email: otherEmail, firstName: 'Other', lastName: 'Collector', passwordHash },
    });

    producerOrgId = (
      await prisma.organization.create({
        data: {
          legalName: `Phase5 Producer ${suffix}`,
          registrationIdentifier: `P5P-${suffix}`,
          type: 'PRODUCER',
          addressLine1: '1 Route Test',
          city: 'Tunis',
          governorate: 'Tunis',
          delegation: 'Tunis Centre',
          responsibleName: 'Phase Producer',
          approvalStatus: 'APPROVED',
        },
      })
    ).id;
    transporterOrgId = (
      await prisma.organization.create({
        data: {
          legalName: `Phase5 Transporter ${suffix}`,
          registrationIdentifier: `P5T-${suffix}`,
          type: 'TRANSPORTER',
          addressLine1: '2 Route Test',
          city: 'Sousse',
          governorate: 'Sousse',
          delegation: 'Sousse Jawhara',
          responsibleName: 'Phase Transporter',
          approvalStatus: 'APPROVED',
        },
      })
    ).id;
    otherOrgId = (
      await prisma.organization.create({
        data: {
          legalName: `Phase5 Other Producer ${suffix}`,
          registrationIdentifier: `P5O-${suffix}`,
          type: 'PRODUCER',
          addressLine1: '3 Route Test',
          city: 'Sfax',
          governorate: 'Sfax',
          delegation: 'Sfax Ville',
          responsibleName: 'Other Producer',
          approvalStatus: 'APPROVED',
        },
      })
    ).id;

    await prisma.organizationMember.createMany({
      data: [
        { organizationId: producerOrgId, userId: producerUser.id, roles: ['PRODUCER', 'COLLECTOR'] },
        { organizationId: transporterOrgId, userId: transporterUser.id, roles: ['TRANSPORTER'] },
        { organizationId: transporterOrgId, userId: driverUser.id, roles: ['DRIVER'] },
        { organizationId: otherOrgId, userId: otherUser.id, roles: ['PRODUCER', 'COLLECTOR'] },
      ],
    });

    producerEstablishmentId = (
      await prisma.establishment.create({
        data: {
          organizationId: producerOrgId,
          name: 'Site producteur',
          code: `SITE-P5-${suffix}`,
          type: 'PRODUCTION',
          addressLine1: '1 Route Test',
          city: 'Tunis',
          governorate: 'Tunis',
          delegation: 'Tunis Centre',
        },
      })
    ).id;
    wasteCodeId = (
      await prisma.wasteCode.create({
        data: {
          code: wasteCode,
          nameFr: 'Déchet opérationnel de test',
          nameEn: 'Operational test waste',
          nameAr: 'نفاية اختبار تشغيلية',
          status: 'ACTIVE',
          isDemo: false,
          source: 'PHASE5_TEST',
        },
      })
    ).id;
    driverId = (
      await prisma.driverProfile.create({
        data: {
          userId: driverUser.id,
          organizationId: transporterOrgId,
          employeeCode: `DRV-${suffix}`,
          status: 'ACTIVE',
        },
      })
    ).id;
    vehicleId = (
      await prisma.vehicle.create({
        data: {
          organizationId: transporterOrgId,
          registrationNumber: `V5-${suffix}`,
          type: 'TRUCK',
        },
      })
    ).id;
    manifestId = (
      await prisma.manifest.create({
        data: {
          reference: `OPS-MANIFEST-${suffix}`,
          producerOrganizationId: producerOrgId,
          producerEstablishmentId,
          wasteCodeId,
          description: 'Phase 5 operational manifest',
          quantity: 2.5,
          unitCode: 't',
          status: 'TRANSPORTER_ASSIGNED' as ManifestStatus,
          createdById: producerUser.id,
          transporterOrganizationId: transporterOrgId,
          vehicleId,
          isDemo: false,
        },
      })
    ).id;

    const login = async (email: string): Promise<AuthBody> =>
      (
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ email, password })
          .expect(201)
      ).body as AuthBody;
    producerToken = await login(producerEmail);
    transporterToken = await login(transporterEmail);
    otherToken = await login(otherEmail);
  });

  afterAll(async () => {
    if (prisma) {
      await withMaintenance(prisma, async (tx) => {
        const organizations = await tx.organization.findMany({
          where: { registrationIdentifier: { in: [`P5P-${suffix}`, `P5T-${suffix}`, `P5O-${suffix}`] } },
          select: { id: true },
        });
        const organizationIds = organizations.map((organization) => organization.id);
        const manifests = await tx.manifest.findMany({
          where: { producerOrganizationId: { in: organizationIds } },
          select: { id: true },
        });
        const manifestIds = manifests.map((manifest) => manifest.id);

        await tx.outboxEvent.deleteMany({ where: { createdAt: { gte: startedAt } } });
        await tx.auditLog.deleteMany({ where: { createdAt: { gte: startedAt } } });
        await tx.gpsLocation.deleteMany({ where: { driverId } });
        await tx.incident.deleteMany({ where: { manifestId: { in: manifestIds } } });
        await tx.transportEvent.deleteMany({ where: { transportAssignment: { manifestId: { in: manifestIds } } } });
        await tx.collectionEvent.deleteMany({ where: { collectionPlan: { manifestId: { in: manifestIds } } } });
        await tx.transportAssignment.deleteMany({ where: { manifestId: { in: manifestIds } } });
        await tx.collectionAssignment.deleteMany({ where: { manifestId: { in: manifestIds } } });
        await tx.collectionPlan.deleteMany({ where: { manifestId: { in: manifestIds } } });
        await tx.manifest.deleteMany({ where: { id: { in: manifestIds } } });
        await tx.driverProfile.deleteMany({ where: { organizationId: { in: organizationIds } } });
        await tx.vehicle.deleteMany({ where: { organizationId: { in: organizationIds } } });
        await tx.wasteCode.deleteMany({ where: { id: wasteCodeId } });
        await tx.organizationMember.deleteMany({ where: { organizationId: { in: organizationIds } } });
        await tx.establishment.deleteMany({ where: { organizationId: { in: organizationIds } } });
        await tx.organization.deleteMany({ where: { id: { in: organizationIds } } });
        await tx.user.deleteMany({
          where: { email: { in: [producerEmail, transporterEmail, driverEmail, otherEmail] } },
        });
      });
    }
    await app?.close();
  });

  it('runs collection planning with assignment, idempotency and version checks', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/v1/collections/plans')
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .send({
        manifestId,
        establishmentId: producerEstablishmentId,
        scheduledAt: '2026-03-01T08:00:00.000Z',
        location: 'Tunis plateau',
        notes: 'Phase 5 e2e',
      })
      .expect(201);
    const plan = created.body as OperationBody;
    planId = plan.id;
    expect(plan.status).toBe('PLANNED');
    expect(plan.version).toBe(0);

    const assignmentInput = {
      transporterOrganizationId: transporterOrgId,
      driverId,
      vehicleId,
      scheduledAt: '2026-03-01T08:00:00.000Z',
      quantity: '2.5000',
      unitCode: 't',
    };
    const assignmentKey = `phase5-assign-${suffix}`;
    const assigned = await request(app.getHttpServer())
      .post(`/api/v1/collections/plans/${planId}/assignments`)
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .set('Idempotency-Key', assignmentKey)
      .send(assignmentInput)
      .expect(201);
    const assignment = assigned.body as OperationBody;
    const replay = await request(app.getHttpServer())
      .post(`/api/v1/collections/plans/${planId}/assignments`)
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .set('Idempotency-Key', assignmentKey)
      .send(assignmentInput)
      .expect(201);
    expect((replay.body as OperationBody).id).toBe(assignment.id);

    const action = (name: string, version: number, key: string) =>
      request(app.getHttpServer())
        .post(`/api/v1/collections/plans/${planId}/${name}`)
        .set('Authorization', `Bearer ${producerToken.accessToken}`)
        .set('Idempotency-Key', key)
        .send({ version, metadata: {} });

    const startKey = `phase5-start-${suffix}`;
    const started = await action('start', 1, startKey).expect(201);
    expect((started.body as OperationBody).status).toBe('IN_PROGRESS');
    const replayStart = await action('start', 1, startKey).expect(201);
    expect((replayStart.body as OperationBody).version).toBe(2);

    await request(app.getHttpServer())
      .post(`/api/v1/collections/plans/${planId}/start`)
      .set('Authorization', `Bearer ${otherToken.accessToken}`)
      .set('Idempotency-Key', startKey)
      .send({ version: 1, metadata: {} })
      .expect(404);

    const stale = await action('complete', 1, `phase5-stale-${suffix}`).expect(409);
    expect(stale.body.message).toContain('IN_PROGRESS');
    const completed = await action('complete', 2, `phase5-complete-${suffix}`).expect(201);
    expect((completed.body as OperationBody).status).toBe('COMPLETED');

    const events = await request(app.getHttpServer())
      .get(`/api/v1/collections/plans/${planId}/events`)
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .expect(200);
    expect((events.body.items as Array<{ eventType: string }>).map((event) => event.eventType)).toEqual([
      'CollectionPlanned',
      'CollectionAssigned',
      'CollectionStarted',
      'WasteCollected',
    ]);
  });

  it('runs transport assignments with GPS, idempotency and version checks', async () => {
    const key = `phase5-transport-${suffix}`;
    const created = await request(app.getHttpServer())
      .post('/api/v1/transport/assignments')
      .set('Authorization', `Bearer ${transporterToken.accessToken}`)
      .set('Idempotency-Key', key)
      .send({ manifestId, driverId, vehicleId })
      .expect(201);
    const assignment = created.body as OperationBody;
    transportAssignmentId = assignment.id;
    expect(assignment.status).toBe('ASSIGNED');

    const replay = await request(app.getHttpServer())
      .post('/api/v1/transport/assignments')
      .set('Authorization', `Bearer ${transporterToken.accessToken}`)
      .set('Idempotency-Key', key)
      .send({ manifestId, driverId, vehicleId })
      .expect(201);
    expect((replay.body as OperationBody).id).toBe(assignment.id);

    const action = (name: string, version: number, actionKey: string, metadata: Record<string, unknown> = {}) =>
      request(app.getHttpServer())
        .post(`/api/v1/transport/assignments/${transportAssignmentId}/${name}`)
        .set('Authorization', `Bearer ${transporterToken.accessToken}`)
        .set('Idempotency-Key', actionKey)
        .send({ version, metadata });

    const departed = await action('depart', 0, `phase5-depart-${suffix}`, { latitude: 36.8, longitude: 10.2 }).expect(201);
    expect((departed.body as OperationBody).status).toBe('DEPARTED');
    const replayDepart = await action('depart', 0, `phase5-depart-${suffix}`).expect(201);
    expect((replayDepart.body as OperationBody).version).toBe(1);

    const stale = await action('deliver', 0, `phase5-stale-transport-${suffix}`).expect(409);
    expect(stale.body.message).toContain('DEPARTED');
    const delivered = await action('deliver', 1, `phase5-deliver-${suffix}`, {
      deliveredQuantity: '2.5000',
      latitude: 35.8,
      longitude: 10.6,
    }).expect(201);
    expect((delivered.body as OperationBody).status).toBe('DELIVERED');

    const gpsKey = `phase5-gps-${suffix}`;
    const gpsBody = {
      transportAssignmentId,
      driverId,
      latitude: 36.8065,
      longitude: 10.1815,
      recordedAt: '2026-03-01T09:00:00.000Z',
    };
    const gps = await request(app.getHttpServer())
      .post('/api/v1/gps/locations')
      .set('Authorization', `Bearer ${transporterToken.accessToken}`)
      .set('Idempotency-Key', gpsKey)
      .send(gpsBody)
      .expect(201);
    const gpsReplay = await request(app.getHttpServer())
      .post('/api/v1/gps/locations')
      .set('Authorization', `Bearer ${transporterToken.accessToken}`)
      .set('Idempotency-Key', gpsKey)
      .send(gpsBody)
      .expect(201);
    expect((gpsReplay.body as OperationBody).id).toBe((gps.body as OperationBody).id);

    const events = await request(app.getHttpServer())
      .get(`/api/v1/transport/events?transportAssignmentId=${transportAssignmentId}`)
      .set('Authorization', `Bearer ${transporterToken.accessToken}`)
      .expect(200);
    expect((events.body.items as Array<{ eventType: string }>).map((event) => event.eventType)).toEqual([
      'TransportAssigned',
      'TransportDeparted',
      'TransportDelivered',
    ]);
  });

  it('reports and resolves incidents with version checks and scope isolation', async () => {
    const key = `phase5-incident-${suffix}`;
    const incidentBody = {
      transportAssignmentId,
      manifestId,
      type: 'DELAY',
      severity: 'HIGH',
      description: 'Retard détecté pendant le transport',
      occurredAt: '2026-03-01T10:00:00.000Z',
    };
    const created = await request(app.getHttpServer())
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${transporterToken.accessToken}`)
      .set('Idempotency-Key', key)
      .send(incidentBody)
      .expect(201);
    const incident = created.body as OperationBody;
    incidentId = incident.id;
    expect(incident.status).toBe('OPEN');

    const replay = await request(app.getHttpServer())
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${transporterToken.accessToken}`)
      .set('Idempotency-Key', key)
      .send(incidentBody)
      .expect(201);
    expect((replay.body as OperationBody).id).toBe(incident.id);

    const action = (name: string, version: number, actionKey: string, metadata: Record<string, unknown> = {}) =>
      request(app.getHttpServer())
        .post(`/api/v1/incidents/${incidentId}/${name}`)
        .set('Authorization', `Bearer ${transporterToken.accessToken}`)
        .set('Idempotency-Key', actionKey)
        .send({ version, metadata });

    const investigateKey = `phase5-incident-investigate-${suffix}`;
    const investigating = await action('investigate', 0, investigateKey).expect(201);
    expect((investigating.body as OperationBody).status).toBe('INVESTIGATING');
    const investigatingReplay = await action('investigate', 0, investigateKey).expect(201);
    expect((investigatingReplay.body as OperationBody).version).toBe(1);
    const stale = await action('resolve', 0, `phase5-incident-stale-${suffix}`, { notes: 'Cause identifiée' }).expect(409);
    expect(stale.body.message).toContain('INVESTIGATING');
    const resolved = await action('resolve', 1, `phase5-incident-resolve-${suffix}`, { notes: 'Cause identifiée et corrigée' }).expect(201);
    expect((resolved.body as OperationBody).status).toBe('RESOLVED');
    const closed = await action('close', 2, `phase5-incident-close-${suffix}`, { notes: 'Dossier clôturé' }).expect(201);
    expect((closed.body as OperationBody).status).toBe('CLOSED');

    const visible = await request(app.getHttpServer())
      .get('/api/v1/incidents')
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .expect(200);
    expect((visible.body.items as OperationBody[]).some((item) => item.id === incidentId)).toBe(true);

    await request(app.getHttpServer())
      .get(`/api/v1/collections/plans/${planId}`)
      .set('Authorization', `Bearer ${otherToken.accessToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/incidents/${incidentId}`)
      .set('Authorization', `Bearer ${otherToken.accessToken}`)
      .expect(404);
  });

  it('writes audit and outbox records for operational mutations', async () => {
    const [audits, outbox] = await withMaintenance(prisma, async (tx) =>
      Promise.all([
        tx.auditLog.findMany({
          where: { entityId: { in: [planId, transportAssignmentId, incidentId] }, createdAt: { gte: startedAt } },
        }),
        tx.outboxEvent.findMany({
          where: { aggregateId: { in: [planId, transportAssignmentId, incidentId] }, createdAt: { gte: startedAt } },
        }),
      ]),
    );
    expect(audits.some((audit) => audit.action === 'COLLECTION_CREATED')).toBe(true);
    expect(audits.some((audit) => audit.action === 'TRANSPORT_UPDATED')).toBe(true);
    expect(audits.some((audit) => audit.action === 'INCIDENT_CREATED')).toBe(true);

    expect(outbox.some((event) => event.eventType === 'collection.complete')).toBe(true);
    expect(outbox.some((event) => event.eventType === 'transport.deliver')).toBe(true);
    expect(outbox.some((event) => event.eventType === 'incident.close')).toBe(true);
  });
});
