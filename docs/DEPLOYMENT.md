# Deployment

## Prerequisites

- Node.js 22 or later and npm workspaces.
- PostgreSQL 15+ database.
- Redis 7+ for cache and BullMQ outbox relay jobs.
- SMTP/S3 credentials only when those integrations are enabled.

## Configuration

- Copy `.env.example` to `.env` and replace all secrets.
- Required: `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET` (at least 32 characters).
- Set `QUEUE_ENABLED=true` in every API process that should relay outbox events.
- Set `CORS_ORIGINS` to the deployed enterprise and government origins.
- Keep `.env` out of version control. Rotate leaked secrets immediately.

## Database

```bash
npm run prisma:generate
npm run prisma:deploy
npm run prisma:seed
```

Prisma 7 generates the client into `apps/api/src/generated/prisma`, which is intentionally gitignored. Root `build`, `typecheck`, `test`, and `dev` scripts run generation automatically; workspace-only commands must run `npm run prisma:generate` first. The API connects through `@prisma/adapter-pg` using `DATABASE_APP_URL` when set, otherwise `DATABASE_URL`.

Run `prisma:seed` only in demo/non-production environments. Demo records are marked `DEMO` and excluded from production reports by default.

Phase 11 enforces RLS and append-only triggers on event, audit, and outbox tables. The API wraps model queries in short transactions, switches to the non-owner `wtp_app` role with `SET LOCAL ROLE`, and sets transaction-local `app.user_id`, `app.maintenance`, `app.system`, and `app.outbox` values. This keeps policies effective even when `DATABASE_URL` points at an owner role with `BYPASSRLS`.

For production, prefer a dedicated non-owner login role:

1. Create a `LOGIN` role with only the required DML permissions.
2. Grant it membership in `wtp_app` so the runtime `SET LOCAL ROLE wtp_app` succeeds.
3. Set `DATABASE_APP_URL` to that role's connection string.
4. Set `RLS_PREFLIGHT_MODE=strict` so API startup fails on RLS misconfiguration.
5. Run `npm run rls:preflight` before cutover and require `productionReady: true` in the JSON report.
6. Keep `app.maintenance=on` limited to short maintenance transactions; keep `app.system` and `app.outbox` limited to server-owned flows.
7. Do not use owner connections or raw SQL outside `PrismaService` for application traffic.

Maintenance jobs that must delete immutable records must set `app.maintenance=on` inside a short transaction. Seed and e2e cleanup use this mechanism.

## Build and start

```bash
npm ci
npm run build
npm run start --workspace @wtp/api
npm run preview --workspace @wtp/enterprise-web
npm run preview --workspace @wtp/government-web
```

For local development, use `npm run dev`, `npm run dev:enterprise`, and `npm run dev:government`.

## Browser smoke tests

```bash
npm run test:e2e
```

The Playwright config starts both web apps and runs smoke checks against the enterprise and government portals.

## Deployment checklist

- [ ] Migrations applied successfully.
- [ ] Demo data not present in production.
- [ ] API health endpoint reports database and Redis as up.
- [ ] Outbox relay enabled and processing pending events.
- [ ] CORS, JWT secrets, and cookie settings verified.
- [ ] Backups and restore procedure tested.
- [ ] Monitoring and alerting configured as described in `docs/MONITORING.md`.
