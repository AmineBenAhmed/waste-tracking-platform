import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { withMaintenance } from './maintenance';

jest.setTimeout(30000);

const startedAt = new Date();
const suffix = Date.now().toString(36);
const govEmail = `phase2-gov-${suffix}@example.test`;
const emailA = `phase2-a-${suffix}@example.test`;
const emailB = `phase2-b-${suffix}@example.test`;
const password = 'Phase2Test123!';

interface AuthBody {
  accessToken: string;
  tokenType: string;
}

function authHeader(body: AuthBody): string {
  return `Bearer ${body.accessToken}`;
}

describe('identity and organization isolation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tokenB: string;
  let organizationId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = moduleRef.get(PrismaService);
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.use(cookieParser());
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
  });

  afterAll(async () => {
    if (prisma) {
      await withMaintenance(prisma, async (tx) => {
        const users = await tx.user.findMany({
          where: { email: { in: [govEmail, emailA, emailB] } },
          select: { id: true },
        });
        const userIds = users.map((user) => user.id);
        await tx.outboxEvent.deleteMany({ where: { createdAt: { gte: startedAt } } });
        await tx.auditLog.deleteMany({
          where: {
            OR: [
              { actorId: { in: userIds } },
              { organizationId: organizationId ?? '__none__' },
            ],
          },
        });
        await tx.invitation.deleteMany({ where: { email: { in: [govEmail, emailA, emailB] } } });
        await tx.organizationMember.deleteMany({
          where: {
            OR: [
              { organizationId: organizationId ?? '__none__' },
              { organization: { registrationIdentifier: `E2E-${suffix}` } },
            ],
          },
        });
        await tx.organization.deleteMany({
          where: {
            OR: [{ id: organizationId ?? '__none__' }, { registrationIdentifier: `E2E-${suffix}` }],
          },
        });
        await tx.user.deleteMany({ where: { email: { in: [govEmail, emailA, emailB] } } });
      });
    }
    await app?.close();
  });

  it('registers users, issues scoped access and blocks cross-tenant reads', async () => {
    const userA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: emailA, password, firstName: 'Phase', lastName: 'Two', locale: 'en' })
      .expect(201);
    expect(userA.body.tokenType).toBe('Bearer');

    const userB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email: emailB, password, firstName: 'Other', lastName: 'Tenant', locale: 'en' })
      .expect(201);
    tokenB = userB.body.accessToken;

    const government = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: govEmail, password })
      .expect(201);

    const beforeOrg = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', authHeader(userA.body as AuthBody))
      .expect(200);
    expect(beforeOrg.body.memberships).toHaveLength(0);
    expect(beforeOrg.body.permissions).toHaveLength(0);

    const organization = await request(app.getHttpServer())
      .post('/api/v1/organizations')
      .set('Authorization', authHeader(government.body as AuthBody))
      .send({
        legalName: `E2E Producer ${suffix}`,
        registrationIdentifier: `E2E-${suffix}`,
        type: 'PRODUCER',
        addressLine1: '1 Test Street',
        city: 'Tunis',
        governorate: 'Tunis',
        delegation: 'Tunis Centre',
        responsibleName: 'Phase Two',
      })
      .expect(201);
    organizationId = organization.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${organizationId}/members`)
      .set('Authorization', authHeader(government.body as AuthBody))
      .send({ email: emailA, roles: ['ORGANIZATION_OWNER'] })
      .expect(201);

    const memberRows = await prisma.organizationMember.findMany({
      where: { user: { email: emailA } },
      select: { organizationId: true, roles: true, status: true },
    });
    expect(memberRows).toEqual([
      expect.objectContaining({ organizationId, roles: ['ORGANIZATION_OWNER'], status: 'ACTIVE' }),
    ]);

    const afterOrg = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', authHeader(userA.body as AuthBody))
      .expect(200);
    expect(afterOrg.body.memberships).toEqual([
      expect.objectContaining({ organizationId, roles: ['ORGANIZATION_OWNER'], status: 'ACTIVE' }),
    ]);
    expect(afterOrg.body.permissions).toContain('organization:update');

    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${organizationId}`)
      .set('Authorization', authHeader({ accessToken: tokenB, tokenType: 'Bearer' }))
      .expect(403);
  });

  it('accepts invitations and grants the invited tenant access', async () => {
    const loginA = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: emailA, password })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizations/${organizationId}/members`)
      .set('Authorization', authHeader(loginA.body as AuthBody))
      .send({ email: emailB, roles: ['VIEWER'] })
      .expect(201);

    const events = await withMaintenance(prisma, async (tx) =>
      tx.outboxEvent.findMany({
        where: { aggregateType: 'invitation', eventType: 'invitation.created' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    );
    const invitationToken = events
      .map((event) => event.payload as { email?: string; token?: string })
      .find((payload) => payload.email === emailB)?.token;
    expect(invitationToken).toBeTruthy();

    await request(app.getHttpServer())
      .post('/api/v1/invitations/accept')
      .set('Authorization', authHeader({ accessToken: tokenB, tokenType: 'Bearer' }))
      .send({ token: invitationToken })
      .expect(201);

    const meB = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', authHeader({ accessToken: tokenB, tokenType: 'Bearer' }))
      .expect(200);
    expect(meB.body.memberships).toEqual([
      expect.objectContaining({ organizationId, roles: ['VIEWER'], status: 'ACTIVE' }),
    ]);

    await request(app.getHttpServer())
      .get(`/api/v1/organizations/${organizationId}`)
      .set('Authorization', authHeader({ accessToken: tokenB, tokenType: 'Bearer' }))
      .expect(200);
  });

  it('rotates refresh tokens and rejects reuse', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: emailA, password })
      .expect(201);
    const cookie = login.headers['set-cookie']?.[0] ?? '';
    expect(cookie).toContain('HttpOnly');

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie)
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookie)
      .expect(401);
  });
});
