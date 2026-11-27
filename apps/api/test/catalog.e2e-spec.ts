import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuditAction } from '../src/generated/prisma/client';
import argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { withMaintenance } from './maintenance';

jest.setTimeout(30000);

const startedAt = new Date();
const suffix = Date.now().toString(36);
const govEmail = `phase3-gov-${suffix}@example.test`;
const userEmail = `phase3-user-${suffix}@example.test`;
const password = 'Phase3Test123!';
const categoryCode = `CAT-${suffix}`;
const demoCategoryCode = `CATD-${suffix}`;
const subcategoryCode = `SUB-${suffix}`;
const wasteCode = `WST-${suffix}`;
const ruleCode = `RULE-${suffix}`;

interface AuthBody {
  accessToken: string;
  tokenType: string;
}

interface Identified {
  id: string;
}

function authHeader(body: AuthBody): string {
  return `Bearer ${body.accessToken}`;
}

describe('catalog administration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let governmentToken: AuthBody;
  let categoryId: string;
  let subcategoryId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = moduleRef.get(PrismaService);
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    await app.init();

    const governmentUser = await prisma.user.create({
      data: {
        email: govEmail,
        firstName: 'Phase',
        lastName: 'Government',
        passwordHash: await argon2.hash(password),
      },
    });
    await prisma.governmentRoleAssignment.create({
      data: { userId: governmentUser.id, role: 'GOVERNMENT_ADMIN', nationalAccess: true },
    });
    governmentToken = (
      await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email: govEmail, password }).expect(201)
    ).body as AuthBody;
  });

  afterAll(async () => {
    if (prisma) {
      await withMaintenance(prisma, async (tx) => {
        const users = await tx.user.findMany({
          where: { email: { in: [govEmail, userEmail] } },
          select: { id: true },
        });
        const userIds = users.map((user) => user.id);
        const organizations = await tx.organization.findMany({
          where: { registrationIdentifier: `PHASE3-${suffix}` },
          select: { id: true },
        });
        const organizationIds = organizations.map((organization) => organization.id);

        await tx.outboxEvent.deleteMany({ where: { createdAt: { gte: startedAt } } });
        await tx.auditLog.deleteMany({ where: { createdAt: { gte: startedAt } } });
        await tx.invitation.deleteMany({ where: { email: { in: [govEmail, userEmail] } } });
        await tx.organizationMember.deleteMany({ where: { organizationId: { in: organizationIds } } });
        await tx.organization.deleteMany({ where: { id: { in: organizationIds } } });
        await tx.catalogRule.deleteMany({ where: { code: ruleCode } });
        await tx.wasteCode.deleteMany({ where: { code: wasteCode } });
        await tx.wasteSubcategory.deleteMany({ where: { code: subcategoryCode } });
        await tx.wasteCategory.deleteMany({ where: { code: { in: [categoryCode, demoCategoryCode] } } });
        await tx.user.deleteMany({ where: { id: { in: userIds } } });
      });
    }
    await app?.close();
  });

  it('administers catalog entries with demo filtering and conflict protection', async () => {
    const category = await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('Authorization', authHeader(governmentToken))
      .send({
        code: categoryCode,
        nameFr: `Catégorie ${suffix}`,
        nameEn: `Category ${suffix}`,
        nameAr: `فئة ${suffix}`,
        isDemo: false,
      })
      .expect(201);
    categoryId = (category.body as Identified).id;

    await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('Authorization', authHeader(governmentToken))
      .send({
        code: demoCategoryCode,
        nameFr: `Démo ${suffix}`,
        nameEn: `Demo ${suffix}`,
        nameAr: `عرض ${suffix}`,
        isDemo: true,
      })
      .expect(201);

    const visible = await request(app.getHttpServer())
      .get('/api/v1/catalog/categories')
      .set('Authorization', authHeader(governmentToken))
      .query({ search: categoryCode, includeDemo: 'false' })
      .expect(200);
    expect(visible.body.items).toHaveLength(1);
    expect(visible.body.items[0].code).toBe(categoryCode);

    const withDemo = await request(app.getHttpServer())
      .get('/api/v1/catalog/categories')
      .set('Authorization', authHeader(governmentToken))
      .query({ search: suffix, includeDemo: 'true' })
      .expect(200);
    expect(withDemo.body.items.length).toBeGreaterThanOrEqual(2);
    expect(withDemo.body.items.some((item: { isDemo: boolean }) => item.isDemo)).toBe(true);

    const subcategory = await request(app.getHttpServer())
      .post('/api/v1/catalog/subcategories')
      .set('Authorization', authHeader(governmentToken))
      .send({
        categoryId,
        code: subcategoryCode,
        nameFr: `Sous-catégorie ${suffix}`,
        nameEn: `Subcategory ${suffix}`,
        nameAr: `فئة فرعية ${suffix}`,
        isDemo: false,
      })
      .expect(201);
    subcategoryId = (subcategory.body as Identified).id;

    await request(app.getHttpServer())
      .post('/api/v1/catalog/waste-codes')
      .set('Authorization', authHeader(governmentToken))
      .send({
        subcategoryId,
        code: wasteCode,
        nameFr: `Déchet ${suffix}`,
        nameEn: `Waste ${suffix}`,
        nameAr: `نفاية ${suffix}`,
        status: 'ACTIVE',
        isDemo: false,
        source: 'TEST_AUTHORITY',
        propertyIds: [],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/catalog/waste-codes')
      .set('Authorization', authHeader(governmentToken))
      .send({
        code: wasteCode,
        nameFr: 'Doublon',
        nameEn: 'Duplicate',
        nameAr: 'مكرر',
        isDemo: false,
        source: 'TEST_AUTHORITY',
      })
      .expect(409);

    await request(app.getHttpServer())
      .delete(`/api/v1/catalog/categories/${categoryId}`)
      .set('Authorization', authHeader(governmentToken))
      .expect(409);

    const [audit, outbox] = await withMaintenance(prisma, async (tx) =>
      Promise.all([
        tx.auditLog.findFirst({
          where: { action: AuditAction.CATALOG_CREATED, entityType: 'waste_code', entityId: { not: null } },
          orderBy: { createdAt: 'desc' },
        }),
        tx.outboxEvent.findFirst({
          where: { eventType: 'catalog.waste_code.created' },
          orderBy: { createdAt: 'desc' },
        }),
      ]),
    );
    expect(audit?.action).toBe(AuditAction.CATALOG_CREATED);

    expect(outbox?.eventType).toBe('catalog.waste_code.created');
  });

  it('allows read-only catalog access to enterprise users but blocks mutations', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: userEmail, password, firstName: 'Phase', lastName: 'User', locale: 'en' })
      .expect(201);

    const organization = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', authHeader(governmentToken))
      .send({
        legalName: `Phase Three ${suffix}`,
        registrationIdentifier: `PHASE3-${suffix}`,
        type: 'PRODUCER',
        addressLine1: '1 Test Street',
        city: 'Tunis',
        governorate: 'Tunis',
        delegation: 'Tunis Centre',
        responsibleName: 'Phase Three',
      })
      .expect(201);
    const organizationId = (organization.body as Identified).id;

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${organizationId}/members`)
      .set('Authorization', authHeader(governmentToken))
      .send({ email: userEmail, roles: ['PRODUCER'] })
      .expect(201);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: userEmail, password })
      .expect(201);
    const userToken = login.body as AuthBody;

    const codes = await request(app.getHttpServer())
      .get('/api/v1/catalog/waste-codes')
      .set('Authorization', authHeader(userToken))
      .query({ search: wasteCode })
      .expect(200);
    expect(codes.body.items).toEqual([
      expect.objectContaining({ code: wasteCode, status: 'ACTIVE', isDemo: false }),
    ]);

    await request(app.getHttpServer())
      .post('/api/v1/catalog/categories')
      .set('Authorization', authHeader(userToken))
      .send({
        code: `BAD-${suffix}`,
        nameFr: 'Interdit',
        nameEn: 'Forbidden',
        nameAr: 'ممنوع',
      })
      .expect(403);
  });

  it('creates immutable, versioned catalog rules', async () => {
    const effectiveFrom = new Date(Date.now() - 86_400_000).toISOString();
    const nextEffectiveFrom = new Date(Date.now() + 86_400_000).toISOString();

    const first = await request(app.getHttpServer())
      .post('/api/v1/catalog/rules')
      .set('Authorization', authHeader(governmentToken))
      .send({
        code: ruleCode,
        nameFr: `Règle ${suffix}`,
        nameEn: `Rule ${suffix}`,
        nameAr: `قاعدة ${suffix}`,
        scope: 'GLOBAL',
        ruleConfig: { maxQuantityKg: 1000 },
        effectiveFrom,
        isDemo: false,
        source: 'TEST_AUTHORITY',
      })
      .expect(201);
    expect(first.body.version).toBe(1);

    const second = await request(app.getHttpServer())
      .post(`/api/v1/catalog/rules/${(first.body as Identified).id}/versions`)
      .set('Authorization', authHeader(governmentToken))
      .send({ ruleConfig: { maxQuantityKg: 500 }, effectiveFrom: nextEffectiveFrom })
      .expect(201);
    expect(second.body.version).toBe(2);
    expect(second.body.isActive).toBe(true);
    expect(second.body.ruleConfig).toEqual({ maxQuantityKg: 500 });

    const versions = await request(app.getHttpServer())
      .get('/api/v1/catalog/rules')
      .set('Authorization', authHeader(governmentToken))
      .query({ code: ruleCode, includeDemo: 'true' })
      .expect(200);
    expect(versions.body.items).toHaveLength(2);
    expect(versions.body.items.find((item: { version: number }) => item.version === 1).isActive).toBe(false);
    expect(versions.body.items.find((item: { version: number }) => item.version === 2).isActive).toBe(true);

    await request(app.getHttpServer())
      .patch(`/api/v1/catalog/rules/${(second.body as Identified).id}`)
      .set('Authorization', authHeader(governmentToken))
      .send({ isActive: false })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/catalog/rules/${(second.body as Identified).id}`)
      .set('Authorization', authHeader(governmentToken))
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/catalog/rules/${(first.body as Identified).id}`)
      .set('Authorization', authHeader(governmentToken))
      .expect(200);
  });
});
