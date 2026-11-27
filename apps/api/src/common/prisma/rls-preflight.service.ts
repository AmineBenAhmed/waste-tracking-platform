import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readEnv } from '../../config/app-config';
import { PrismaService } from './prisma.service';

export const PROTECTED_TABLES = [
  'ManifestEvent',
  'CollectionEvent',
  'TransportEvent',
  'IncidentEvent',
  'InspectionEvent',
  'AuditLog',
  'OutboxEvent',
] as const;

const PROTECTED_TRIGGERS: Record<(typeof PROTECTED_TABLES)[number], string> = {
  ManifestEvent: 'manifest_event_immutable',
  CollectionEvent: 'collection_event_immutable',
  TransportEvent: 'transport_event_immutable',
  IncidentEvent: 'incident_event_immutable',
  InspectionEvent: 'inspection_event_immutable',
  AuditLog: 'audit_log_immutable',
  OutboxEvent: 'outbox_event_immutable',
};

const REQUIRED_FUNCTIONS = [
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
] as const;

interface RoleRow {
  name: string;
  canLogin: boolean;
  superuser: boolean;
  bypassRls: boolean;
  createRole: boolean;
  createDb: boolean;
}

interface SessionRow {
  currentRole: string;
  sessionRole: string;
  canSwitch: boolean;
}

interface TableRow {
  name: string;
  enabled: boolean;
  forced: boolean;
}

interface CountRow {
  name: string;
  count: number;
}

interface FunctionRow {
  name: string;
  executable: boolean;
}

interface TriggerRow {
  name: string;
}

export interface RlsPreflightCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface RlsPreflightReport {
  ok: boolean;
  productionReady: boolean;
  mode: 'strict' | 'warn' | 'off';
  checkedAt: string;
  checks: RlsPreflightCheck[];
  productionChecks: RlsPreflightCheck[];
}

export interface PreflightInput {
  roles: RoleRow[];
  session: SessionRow[];
  tables: TableRow[];
  policies: CountRow[];
  triggers: TriggerRow[];
  functions: FunctionRow[];
}

export function evaluateRlsPreflight(
  input: PreflightInput,
  mode: RlsPreflightReport['mode'],
): RlsPreflightReport {
  const tables = new Map(input.tables.map((row) => [row.name, row]));
  const policies = new Map(input.policies.map((row) => [row.name, row.count]));
  const functions = new Map(input.functions.map((row) => [row.name, row.executable]));
  const triggers = new Set(input.triggers.map((row) => row.name));
  const appRole = input.roles.find((row) => row.name === 'wtp_app');
  const session = input.session[0];

  const checks: RlsPreflightCheck[] = [
    {
      name: 'runtime-role',
      ok: session?.currentRole === 'wtp_app' && session.canSwitch,
      detail: `current role ${session?.currentRole ?? 'unknown'}, session role ${session?.sessionRole ?? 'unknown'}`,
    },
    {
      name: 'non-owner-role',
      ok: Boolean(appRole && !appRole.superuser && !appRole.bypassRls && !appRole.createRole && !appRole.createDb && !appRole.canLogin),
      detail: appRole ? 'wtp_app has restricted attributes' : 'wtp_app role is missing',
    },
    {
      name: 'row-level-security',
      ok: PROTECTED_TABLES.every((table) => tables.get(table)?.enabled && tables.get(table)?.forced),
      detail: PROTECTED_TABLES.filter((table) => !(tables.get(table)?.enabled && tables.get(table)?.forced)).join(', ') || 'all protected tables enabled and forced',
    },
    {
      name: 'policies',
      ok: PROTECTED_TABLES.every((table) => (policies.get(table) ?? 0) >= 1),
      detail: PROTECTED_TABLES.filter((table) => (policies.get(table) ?? 0) < 1).join(', ') || 'all protected tables have policies',
    },
    {
      name: 'append-only-triggers',
      ok: PROTECTED_TABLES.every((table) => triggers.has(PROTECTED_TRIGGERS[table])),
      detail: PROTECTED_TABLES.filter((table) => !triggers.has(PROTECTED_TRIGGERS[table])).join(', ') || 'all protected tables have immutable triggers',
    },
    {
      name: 'rls-functions',
      ok: REQUIRED_FUNCTIONS.every((name) => functions.get(name) === true),
      detail: REQUIRED_FUNCTIONS.filter((name) => functions.get(name) !== true).join(', ') || 'all RLS functions are executable by wtp_app',
    },
  ];

  const sessionRole = input.roles.find((row) => row.name === session?.sessionRole);
  const productionChecks: RlsPreflightCheck[] = [
    {
      name: 'non-owner-connection',
      ok: Boolean(sessionRole && !sessionRole.superuser && !sessionRole.bypassRls),
      detail: sessionRole ? `session role ${sessionRole.name}` : `session role ${session?.sessionRole ?? 'unknown'} not found`,
    },
    {
      name: 'dedicated-login-role',
      ok: Boolean(session && session.sessionRole !== 'wtp_app' && sessionRole?.canLogin),
      detail: session ? `session role ${session.sessionRole}` : 'session role unknown',
    },
  ];

  const ok = checks.every((check) => check.ok);
  return {
    ok,
    productionReady: ok && productionChecks.every((check) => check.ok),
    mode,
    checkedAt: new Date().toISOString(),
    checks,
    productionChecks,
  };
}

@Injectable()
export class RlsPreflightService {
  private readonly logger = new Logger(RlsPreflightService.name);
  private readonly mode: RlsPreflightReport['mode'];
  private lastReport?: RlsPreflightReport;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.mode = readEnv(config).RLS_PREFLIGHT_MODE;
  }

  async check(): Promise<RlsPreflightReport> {
    const input = await this.prisma.$transaction(async (tx) => {
      const [roles, session, tables, policies, functions, triggers] = await Promise.all([
        tx.$queryRaw<RoleRow[]>`SELECT rolname::text AS name, rolcanlogin AS "canLogin", rolsuper AS superuser, rolbypassrls AS "bypassRls", rolcreaterole AS "createRole", rolcreatedb AS "createDb" FROM pg_roles WHERE rolname IN ('wtp_app', session_user)`,
        tx.$queryRaw<SessionRow[]>`SELECT current_user::text AS "currentRole", session_user::text AS "sessionRole", pg_has_role(session_user, 'wtp_app', 'MEMBER') AS "canSwitch"`,
        tx.$queryRaw<TableRow[]>`SELECT c.relname::text AS name, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = ANY(${[...PROTECTED_TABLES]}::text[])`,
        tx.$queryRaw<CountRow[]>`SELECT tablename::text AS name, count(*)::int AS count FROM pg_policies WHERE schemaname = 'public' AND tablename = ANY(${[...PROTECTED_TABLES]}::text[]) GROUP BY tablename`,
        tx.$queryRaw<FunctionRow[]>`SELECT p.proname::text AS name, has_function_privilege('wtp_app', p.oid, 'EXECUTE') AS executable FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = ANY(${[...REQUIRED_FUNCTIONS]}::text[])`,
        tx.$queryRaw<TriggerRow[]>`SELECT t.tgname::text AS name FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND NOT t.tgisinternal AND t.tgname = ANY(${Object.values(PROTECTED_TRIGGERS)}::text[])`,
      ]);
      return { roles, session, tables, policies, functions, triggers };
    });

    this.lastReport = evaluateRlsPreflight(input, this.mode);
    return this.lastReport;
  }

  async enforce(): Promise<void> {
    if (this.mode === 'off') return;
    const report = await this.check();
    const failures = [
      ...report.checks.filter((check) => !check.ok).map((check) => check.name),
      ...(this.mode === 'strict'
        ? report.productionChecks.filter((check) => !check.ok).map((check) => check.name)
        : []),
    ];
    if (!failures.length) return;
    const message = `RLS preflight failed: ${failures.join(', ')}`;
    if (this.mode === 'strict') throw new Error(message);
    this.logger.warn(`${message}; startup continuing in warn mode`);
  }

  status(): 'ok' | 'degraded' | 'unknown' {
    if (!this.lastReport) return 'unknown';
    return this.lastReport.ok ? 'ok' : 'degraded';
  }
}
