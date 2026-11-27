import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { withMaintenance } from './maintenance';

jest.setTimeout(90000);

const suffix = Date.now().toString(36);
const password = 'Phase8Test123!';
const regulatorEmail = `phase8-regulator-${suffix}@example.test`;
const producerEmail = `phase8-producer-${suffix}@example.test`;
const scope = { governorate: 'Sfax', delegation: 'Sfax Ville' };

interface AuthBody {
  accessToken: string;
  tokenType: string;
}

describe('reports overview coverage and exports (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let regulatorToken: AuthBody;
  let producerToken: AuthBody;
  let organizationId: string;
  let establishmentId: string;
  let wasteCodeId: string;
  let manifestIds: string[] = [];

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
        legalName: `DEMO Phase 8 Producer ${suffix}`,
        registrationIdentifier: `DEMO-P8-${suffix}`,
        type: 'PRODUCER',
        addressLine1: 'DEMO — Sfax Industrial Zone',
        city: 'Sfax',
        governorate: scope.governorate,
        delegation: scope.delegation,
        responsibleName: 'DEMO — Phase 8 owner',
        approvalStatus: 'APPROVED',
        isDemo: false,
      },
    });
    organizationId = organization.id;

    const establishment = await prisma.establishment.create({
      data: {
        organizationId,
        name: `DEMO Phase 8 Plant ${suffix}`,
        code: `P8-${suffix}`,
        type: 'PRODUCER',
        addressLine1: 'DEMO — Sfax Industrial Zone',
        city: 'Sfax',
        governorate: scope.governorate,
        delegation: scope.delegation,
        isDemo: false,
      },
    });
    establishmentId = establishment.id;

    const wasteCode = await prisma.wasteCode.create({
      data: {
        code: `P8-${suffix}`,
        nameFr: `DEMO Phase 8 waste ${suffix}`,
        nameEn: `DEMO Phase 8 waste ${suffix}`,
        nameAr: `DEMO Phase 8 waste ${suffix}`,
        status: 'ACTIVE',
        source: 'VALIDATED',
        isDemo: false,
      },
    });
    wasteCodeId = wasteCode.id;

    const regulator = await prisma.user.create({
      data: {
        email: regulatorEmail,
        firstName: 'Phase8',
        lastName: 'Regulator',
        passwordHash,
        locale: 'fr',
        emailVerifiedAt: new Date(),
        governmentRoles: {
          create: { role: 'REGULATORY_OFFICER', nationalAccess: true },
        },
      },
    });
    const producer = await prisma.user.create({
      data: {
        email: producerEmail,
        firstName: 'Phase8',
        lastName: 'Producer',
        passwordHash,
        locale: 'fr',
        emailVerifiedAt: new Date(),
        memberships: {
          create: [{ organizationId, roles: ['PRODUCER'], status: 'ACTIVE' }],
        },
      },
    });

    const productionManifest = await prisma.manifest.create({
      data: {
        reference: `DEMO-P8-PRODUCTION-${suffix}`,
        producerOrganizationId: organizationId,
        producerEstablishmentId: establishmentId,
        wasteCodeId,
        description: 'DEMO production manifest',
        quantity: 12,
        unitCode: 'KG',
        status: 'CLOSED',
        createdById: regulator.id,
        isDemo: false,
      },
    });
    const demoManifest = await prisma.manifest.create({
      data: {
        reference: `DEMO-P8-DEMO-${suffix}`,
        producerOrganizationId: organizationId,
        producerEstablishmentId: establishmentId,
        wasteCodeId,
        description: 'DEMO sample manifest',
        quantity: 99,
        unitCode: 'KG',
        status: 'DRAFT',
        createdById: regulator.id,
        isDemo: true,
      },
    });
    manifestIds = [productionManifest.id, demoManifest.id];

    regulatorToken = (await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: regulator.email, password })
      .expect(201)).body as AuthBody;
    producerToken = (await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: producer.email, password })
      .expect(201)).body as AuthBody;
  });

  afterAll(async () => {
    await withMaintenance(prisma, async (tx) => {
      await tx.manifest.deleteMany({ where: { id: { in: manifestIds } } });
      await tx.user.deleteMany({ where: { email: { in: [regulatorEmail, producerEmail] } } });
      await tx.establishment.deleteMany({ where: { id: establishmentId } });
      await tx.organization.deleteMany({ where: { id: organizationId } });
      await tx.wasteCode.deleteMany({ where: { id: wasteCodeId } });
    });
    await app.close();
  });

  it('requires report permission and exposes scoped overviews', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/reports/overview')
      .set('Authorization', `Bearer ${producerToken.accessToken}`)
      .expect(403);

    const response = await request(app.getHttpServer())
      .get('/api/v1/reports/overview')
      .query(scope)
      .set('Authorization', `Bearer ${regulatorToken.accessToken}`)
      .expect(200);
    expect(response.body.scope).toBe('NATIONAL');
    expect(response.body.includeDemo).toBe(false);
    expect(response.body.totals.manifests).toBeGreaterThanOrEqual(1);
    expect(response.body.coverage).toMatchObject({
      totalRecords: expect.any(Number),
      validatedRecords: expect.any(Number),
      excludedDemoRecords: expect.any(Number),
      generatedAt: expect.any(String),
    });
  });

  it('excludes demo records from production coverage and exports by default', async () => {
    const production = await request(app.getHttpServer())
      .get('/api/v1/reports/coverage')
      .query(scope)
      .set('Authorization', `Bearer ${regulatorToken.accessToken}`)
      .expect(200);
    expect(production.body).toMatchObject({
      totalRecords: expect.any(Number),
      validatedRecords: expect.any(Number),
      excludedDemoRecords: expect.any(Number),
      includeDemo: false,
    });
    expect(production.body.excludedDemoRecords).toBeGreaterThanOrEqual(1);

    const withDemo = await request(app.getHttpServer())
      .get('/api/v1/reports/coverage')
      .query({ ...scope, includeDemo: 'true' })
      .set('Authorization', `Bearer ${regulatorToken.accessToken}`)
      .expect(200);
    expect(withDemo.body.includeDemo).toBe(true);
    expect(withDemo.body.demoRecords).toBeGreaterThanOrEqual(1);
    expect(withDemo.body.totalRecords).toBeGreaterThan(production.body.totalRecords);

    const csv = await request(app.getHttpServer())
      .get('/api/v1/reports/export')
      .query({ ...scope, format: 'csv' })
      .set('Authorization', `Bearer ${regulatorToken.accessToken}`)
      .expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain('DEMO-P8-PRODUCTION-');
    expect(csv.text).not.toContain('DEMO-P8-DEMO-');

    const json = await request(app.getHttpServer())
      .get('/api/v1/reports/export')
      .query({ ...scope, format: 'json', includeDemo: 'true' })
      .set('Authorization', `Bearer ${regulatorToken.accessToken}`)
      .expect(200);
    expect(json.body.rows.some((row: { reference: string }) => row.reference.startsWith('DEMO-P8-DEMO-'))).toBe(true);
    expect(json.body.truncated).toBe(false);
  });

  it('rejects invalid report filters', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/reports/overview')
      .query({ from: '2026-03-02T00:00:00.000Z', to: '2026-03-01T00:00:00.000Z' })
      .set('Authorization', `Bearer ${regulatorToken.accessToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/v1/reports/export')
      .query({ format: 'pdf' })
      .set('Authorization', `Bearer ${regulatorToken.accessToken}`)
      .expect(400);
  });
});
