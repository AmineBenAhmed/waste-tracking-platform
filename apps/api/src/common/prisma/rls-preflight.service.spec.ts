import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service';
import { evaluateRlsPreflight, type PreflightInput, PROTECTED_TABLES, RlsPreflightService } from './rls-preflight.service';

function goodInput(): PreflightInput {
  const owner = {
    name: 'owner',
    canLogin: true,
    superuser: false,
    bypassRls: true,
    createRole: true,
    createDb: true,
  };
  const appRole = {
    name: 'wtp_app',
    canLogin: false,
    superuser: false,
    bypassRls: false,
    createRole: false,
    createDb: false,
  };
  return {
    roles: [owner, appRole],
    session: [{ currentRole: 'wtp_app', sessionRole: 'owner', canSwitch: true }],
    tables: PROTECTED_TABLES.map((name) => ({ name, enabled: true, forced: true })),
    policies: PROTECTED_TABLES.map((name) => ({ name, count: 2 })),
    functions: [
      'wtp_current_user_id',
      'wtp_is_maintenance',
      'wtp_is_system',
      'wtp_is_outbox',
      'wtp_has_national_access',
      'wtp_can_access_organization',
      'wtp_can_access_manifest',
      'wtp_can_access_collection_plan',
      'wtp_can_access_transport_assignment',
      'wtp_can_access_incident',
      'wtp_can_access_inspection_report',
    ].map((name) => ({ name, executable: true })),
    triggers: [
      'manifest_event_immutable',
      'collection_event_immutable',
      'transport_event_immutable',
      'incident_event_immutable',
      'inspection_event_immutable',
      'audit_log_immutable',
      'outbox_event_immutable',
    ].map((name) => ({ name })),
  };
}

describe('RLS preflight', () => {
  it('passes structural checks but flags owner connections as not production ready', () => {
    const report = evaluateRlsPreflight(goodInput(), 'strict');
    expect(report.ok).toBe(true);
    expect(report.productionReady).toBe(false);
    expect(report.productionChecks.find((check) => check.name === 'non-owner-connection')?.ok).toBe(false);
  });

  it('fails when forced RLS is missing on a protected table', () => {
    const input = goodInput();
    input.tables = input.tables.map((table) =>
      table.name === PROTECTED_TABLES[0] ? { ...table, forced: false } : table,
    );
    const report = evaluateRlsPreflight(input, 'warn');
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.name === 'row-level-security')?.ok).toBe(false);
  });

  it('reads catalog checks through the restricted transaction', async () => {
    const input = goodInput();
    const queryRaw = jest
      .fn()
      .mockResolvedValueOnce(input.roles)
      .mockResolvedValueOnce(input.session)
      .mockResolvedValueOnce(input.tables)
      .mockResolvedValueOnce(input.policies)
      .mockResolvedValueOnce(input.functions)
      .mockResolvedValueOnce(input.triggers);
    const prisma = {
      $transaction: async (work: (tx: unknown) => Promise<unknown>) => work({ $queryRaw: queryRaw }),
    } as unknown as PrismaService;
    const config = new ConfigService({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://waste:waste@localhost:5432/waste_tracking?schema=public',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: 'test-secret-that-is-long-enough-for-validation',
      RLS_PREFLIGHT_MODE: 'warn',
    });
    const service = new RlsPreflightService(prisma, config);

    const report = await service.check();

    expect(report.ok).toBe(true);
    expect(queryRaw).toHaveBeenCalledTimes(6);
    expect(service.status()).toBe('ok');
  });

  it('throws in strict mode when production checks fail', async () => {
    const input = goodInput();
    const queryRaw = jest
      .fn()
      .mockResolvedValueOnce(input.roles)
      .mockResolvedValueOnce(input.session)
      .mockResolvedValueOnce(input.tables)
      .mockResolvedValueOnce(input.policies)
      .mockResolvedValueOnce(input.functions)
      .mockResolvedValueOnce(input.triggers);
    const prisma = {
      $transaction: async (work: (tx: unknown) => Promise<unknown>) => work({ $queryRaw: queryRaw }),
    } as unknown as PrismaService;
    const config = new ConfigService({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://waste:waste@localhost:5432/waste_tracking?schema=public',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: 'test-secret-that-is-long-enough-for-validation',
      RLS_PREFLIGHT_MODE: 'strict',
    });
    const service = new RlsPreflightService(prisma, config);

    await expect(service.enforce()).rejects.toThrow('RLS preflight failed');
  });
});
