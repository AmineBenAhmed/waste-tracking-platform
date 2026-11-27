import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { withMaintenance } from './maintenance';

jest.setTimeout(90000);

const suffix = Date.now().toString(36);
const password = 'Phase7Test123!';
const inspectorEmail = `phase7-inspector-${suffix}@example.test`;
const producerEmail = `phase7-producer-${suffix}@example.test`;
const idempotencyKey = `phase7-create-${suffix}`;

interface AuthBody {
  accessToken: string;
  tokenType: string;
}

interface ReportBody {
  id: string;
  reference: string;
  status: string;
  version: number;
  isDemo: boolean;
}

interface FindingBody {
  id: string;
  status: string;
  version: number;
}

interface CorrectiveActionBody {
  id: string;
  status: string;
  version: number;
}

describe('inspections findings and corrective actions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let inspectorToken: AuthBody;
  let producerToken: AuthBody;
  let organizationId: string;
  let outOfScopeOrganizationId: string;
  let report: ReportBody;
  let finding: FindingBody;
  let correctiveAction: CorrectiveActionBody;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = moduleRef.get(PrismaService);
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();

    const passwordHash = await argon2.hash(password);
    const organization = await prisma.organization.create({
      data: {
        legalName: `DEMO Phase 7 Producer ${suffix}`,
        registrationIdentifier: `DEMO-P7-${suffix}`,
        type: 'PRODUCER',
        addressLine1: 'DEMO — Sfax Industrial Zone',
        city: 'Sfax',
        governorate: 'Sfax',
        delegation: 'Sfax Ville',
        responsibleName: 'DEMO — Phase 7 owner',
        approvalStatus: 'APPROVED',
        isDemo: false,
      },
    });
    organizationId = organization.id;
    const outOfScopeOrganization = await prisma.organization.create({
      data: {
        legalName: `DEMO Phase 7 Out Of Scope ${suffix}`,
        registrationIdentifier: `DEMO-P7-OUT-${suffix}`,
        type: 'PRODUCER',
        addressLine1: 'DEMO — Tunis Industrial Zone',
        city: 'Tunis',
        governorate: 'Tunis',
        delegation: 'Tunis Centre',
        responsibleName: 'DEMO — Phase 7 owner',
        approvalStatus: 'APPROVED',
        isDemo: false,
      },
    });
    outOfScopeOrganizationId = outOfScopeOrganization.id;

    const inspector = await prisma.user.create({
      data: {
        email: inspectorEmail,
        firstName: 'Phase7',
        lastName: 'Inspector',
        passwordHash,
        locale: 'fr',
        emailVerifiedAt: new Date(),
        governmentRoles: {
          create: {
            role: 'INSPECTOR',
            nationalAccess: false,
            scopes: { create: [{ governorate: 'Sfax', delegation: 'Sfax Ville' }] },
          },
        },
      },
    });
    await prisma.user.create({
      data: {
        email: producerEmail,
        firstName: 'Phase7',
        lastName: 'Producer',
        passwordHash,
        locale: 'fr',
        emailVerifiedAt: new Date(),
        memberships: {
          create: [{ organizationId, roles: ['ORGANIZATION_OWNER'], status: 'ACTIVE' }],
        },
      },
    });

    inspectorToken = (await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: inspector.email, password })
      .expect(201)).body as AuthBody;
    producerToken = (await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: producerEmail, password })
      .expect(201)).body as AuthBody;
  });

  afterAll(async () => {
    await withMaintenance(prisma, async (tx) => {
      if (report) {
        const findingIds = (await tx.inspectionFinding.findMany({ where: { reportId: report.id }, select: { id: true } })).map((item) => item.id);
        const actionIds = (await tx.correctiveAction.findMany({ where: { findingId: { in: findingIds } }, select: { id: true } })).map((item) => item.id);
        const entityIds = [report.id, ...findingIds, ...actionIds];
        await tx.auditLog.deleteMany({ where: { entityType: 'inspection', entityId: { in: entityIds } } });
        await tx.outboxEvent.deleteMany({ where: { aggregateType: 'inspection', aggregateId: { in: entityIds } } });
        await tx.inspectionEvent.deleteMany({ where: { reportId: report.id } });
        await tx.inspectionReport.deleteMany({ where: { id: report.id } });
      }
      await tx.user.deleteMany({ where: { email: { in: [inspectorEmail, producerEmail] } } });
      await tx.organization.deleteMany({ where: { id: { in: [organizationId, outOfScopeOrganizationId] } } });
    });
    await app.close();
  });

  it('requires inspection permission and enforces scoped creation with idempotency', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/inspections')
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/inspections')
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-out-of-scope-${suffix}`)
      .send({ organizationId: outOfScopeOrganizationId, summary: 'DEMO out of scope inspection' })
      .expect(404);

    const payload = {
      organizationId,
      scheduledAt: '2026-03-01T08:00:00.000Z',
      summary: 'DEMO scoped inspection',
    };
    const first = await request(app.getHttpServer())
      .post('/api/v1/inspections')
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(201);
    report = first.body as ReportBody;
    expect(report.status).toBe('SCHEDULED');
    expect(report.isDemo).toBe(false);

    const replay = await request(app.getHttpServer())
      .post('/api/v1/inspections')
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(201);
    expect((replay.body as ReportBody).id).toBe(report.id);

    await request(app.getHttpServer())
      .post('/api/v1/inspections')
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send({ ...payload, summary: 'Different payload' })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/v1/inspections/${report.id}/start`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .send({ version: report.version + 99 })
      .expect(409);

    const withoutDemo = await request(app.getHttpServer())
      .get('/api/v1/inspections?pageSize=100')
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .expect(200);
    expect((withoutDemo.body.items as ReportBody[]).some((item) => item.reference === 'DEMO-INSPECTION-0001')).toBe(false);

    const withDemo = await request(app.getHttpServer())
      .get('/api/v1/inspections?pageSize=100&includeDemo=true')
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .expect(200);
    expect((withDemo.body.items as ReportBody[]).some((item) => item.reference === 'DEMO-INSPECTION-0001')).toBe(true);
  });

  it('runs findings and corrective actions through verified closure', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/inspections/${report.id}/findings`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-invalid-category-${suffix}`)
      .send({ category: 'documentation', severity: 'MINOR', description: 'DEMO invalid category' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/inspections/${report.id}/findings`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-demo-category-${suffix}`)
      .send({ category: 'DEMO_DOCUMENTATION', severity: 'MINOR', description: 'DEMO category mismatch' })
      .expect(400);

    finding = (await request(app.getHttpServer())
      .post(`/api/v1/inspections/${report.id}/findings`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-finding-${suffix}`)
      .send({ category: 'DOCUMENTATION', severity: 'MINOR', description: 'DEMO missing attachment' })
      .expect(201)).body as FindingBody;

    correctiveAction = (await request(app.getHttpServer())
      .post(`/api/v1/findings/${finding.id}/corrective-actions`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-action-${suffix}`)
      .send({ description: 'DEMO upload attachment' })
      .expect(201)).body as CorrectiveActionBody;
    const initialActionId = correctiveAction.id;

    const findingReplay = await request(app.getHttpServer())
      .post(`/api/v1/inspections/${report.id}/findings`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-finding-${suffix}`)
      .send({ category: 'DOCUMENTATION', severity: 'MINOR', description: 'DEMO missing attachment' })
      .expect(201);
    expect((findingReplay.body as FindingBody).id).toBe(finding.id);

    const actionCreateReplay = await request(app.getHttpServer())
      .post(`/api/v1/findings/${finding.id}/corrective-actions`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-action-${suffix}`)
      .send({ description: 'DEMO upload attachment' })
      .expect(201);
    expect((actionCreateReplay.body as CorrectiveActionBody).id).toBe(correctiveAction.id);

    await request(app.getHttpServer())
      .post(`/api/v1/findings/${finding.id}/acknowledge`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .send({ version: finding.version + 99 })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/v1/corrective-actions/${correctiveAction.id}/start`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .send({ version: correctiveAction.version + 99 })
      .expect(409);

    const actionStartKey = `phase7-action-start-${suffix}`;
    for (const [entity, path, body, key] of [
      ['action', `corrective-actions/${correctiveAction.id}/start`, { version: correctiveAction.version }, actionStartKey],
      ['action', `corrective-actions/${correctiveAction.id}/complete`, { version: correctiveAction.version + 1 }, `phase7-action-complete-${suffix}`],
      ['action', `corrective-actions/${correctiveAction.id}/verify`, { version: correctiveAction.version + 2 }, `phase7-action-verify-${suffix}`],
      ['finding', `findings/${finding.id}/acknowledge`, { version: finding.version }, `phase7-finding-ack-${suffix}`],
      ['finding', `findings/${finding.id}/resolve`, { version: finding.version + 1 }, `phase7-finding-resolve-${suffix}`],
      ['finding', `findings/${finding.id}/close`, { version: finding.version + 2 }, `phase7-finding-close-${suffix}`],
    ] as const) {
      const response = await request(app.getHttpServer())
        .post(`/api/v1/${path}`)
        .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
        .set('Idempotency-Key', key)
        .send(body);
      expect(response.status).toBe(201);
      if (entity === 'action') correctiveAction = response.body as CorrectiveActionBody;
      else finding = response.body as FindingBody;
    }

    const actionReplay = await request(app.getHttpServer())
      .post(`/api/v1/corrective-actions/${initialActionId}/start`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', actionStartKey)
      .send({ version: correctiveAction.version });
    expect(actionReplay.status).toBe(201);
    expect((actionReplay.body as CorrectiveActionBody).id).toBe(initialActionId);

    await request(app.getHttpServer())
      .post(`/api/v1/inspections/${report.id}/start`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .send({ version: report.version })
      .expect(201);

    const completed = await request(app.getHttpServer())
      .post(`/api/v1/inspections/${report.id}/complete`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .send({ version: report.version + 1 })
      .expect(201);
    expect((completed.body as ReportBody).status).toBe('COMPLETED');

    await request(app.getHttpServer())
      .post(`/api/v1/inspections/${report.id}/findings`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-post-complete-finding-${suffix}`)
      .send({ category: 'DOCUMENTATION', severity: 'MINOR', description: 'DEMO late finding' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/findings/${finding.id}/corrective-actions`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .set('Idempotency-Key', `phase7-post-complete-action-${suffix}`)
      .send({ description: 'DEMO late action' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/findings/${finding.id}/reopen`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .send({ version: finding.version })
      .expect(400);

    const events = await request(app.getHttpServer())
      .get(`/api/v1/inspection-events?reportId=${report.id}&pageSize=100`)
      .set('Authorization', `Bearer ${inspectorToken.accessToken}`)
      .expect(200);
    expect(events.body.total).toBe(11);

    const entityIds = [report.id, finding.id, correctiveAction.id];
    const [auditCount, outboxCount] = await withMaintenance(prisma, async (tx) =>
      Promise.all([
        tx.auditLog.count({ where: { entityType: 'inspection', entityId: { in: entityIds } } }),
        tx.outboxEvent.count({ where: { aggregateType: 'inspection', aggregateId: { in: entityIds } } }),
      ]),
    );
    expect(auditCount).toBe(events.body.total);
    expect(outboxCount).toBe(events.body.total);
  });
});
