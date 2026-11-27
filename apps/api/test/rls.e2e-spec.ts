import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { DatabaseContextService } from '../src/common/prisma/database-context.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RlsPreflightService } from '../src/common/prisma/rls-preflight.service';

jest.setTimeout(30000);

describe('row level security (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let context: DatabaseContextService;
  let preflight: RlsPreflightService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = moduleRef.get(PrismaService);
    context = moduleRef.get(DatabaseContextService);
    preflight = moduleRef.get(RlsPreflightService);
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports a healthy RLS posture from database catalogs', async () => {
    await expect(preflight.check()).resolves.toMatchObject({ ok: true });
  });

  it('fails closed when no user context is set', async () => {
    await expect(prisma.auditLog.findMany({ take: 1 })).resolves.toHaveLength(0);
    await expect(prisma.outboxEvent.findMany({ take: 1 })).resolves.toHaveLength(0);
  });

  it('allows system writes to audit and outbox tables', async () => {
    await expect(
      context.runAsSystem(async () => prisma.auditLog.findMany({ take: 1 })),
    ).resolves.toHaveLength(1);
    await expect(
      context.runAsSystem(async () => prisma.outboxEvent.findMany({ take: 1 })),
    ).resolves.toHaveLength(1);
  });

  it('enforces policies for the non-owner application role', async () => {
    const countAsRole = () =>
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SET LOCAL ROLE wtp_app`;
        const rows = await tx.$queryRaw<Array<{ count: bigint }>>`SELECT count(*)::bigint AS count FROM "AuditLog"`;
        return Number(rows[0]?.count ?? 0);
      });

    await expect(countAsRole()).resolves.toBe(0);
    await expect(context.runAsSystem(countAsRole)).resolves.toBeGreaterThan(0);
  });
});
