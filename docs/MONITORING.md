# Monitoring

## Health endpoint

- `GET /api/v1/health` is public and checks PostgreSQL and Redis.
- Response `status` is `ok` only when both dependencies are up; otherwise it is `degraded`.
- Monitor the endpoint from an external uptime check and from inside the deployment network.
- Alert when the endpoint is unavailable for more than 1 minute or degraded for more than 5 minutes.

## Logs and correlation

- API responses include a correlation ID from the `CorrelationInterceptor`.
- Include the correlation ID in client bug reports and support tickets.
- Never log JWTs, password reset tokens, database URLs, or other secrets.

## Outbox relay

- The relay only starts when `QUEUE_ENABLED=true`.
- Jobs use the `outbox-relay` queue; each job references an `OutboxEvent.id`.
- Track these database signals:

```sql
SELECT status, count(*)
FROM "OutboxEvent"
GROUP BY status;

SELECT id, "eventType", attempts, "lastError"
FROM "OutboxEvent"
WHERE status IN ('FAILED', 'DEAD_LETTER')
ORDER BY "updatedAt" DESC
LIMIT 50;
```

- Alert when `FAILED` events remain above 50 for 10 minutes or any `DEAD_LETTER` event appears.
- Alert when `PENDING` events older than 15 minutes remain above 100.
- Inspect Redis queue depth and failed job count alongside API health.

## Security and audit

- Immutable event, audit, and outbox tables reject `UPDATE` and `DELETE` unless `app.maintenance=on` is set in the transaction.
- Review `AuditLog` entries for permission changes, organization approvals, and export requests.
- Confirm production reports exclude demo records by verifying requests without `includeDemo=true`.
- RLS is enforced for Prisma-mediated traffic under `wtp_app`; verify `DATABASE_APP_URL` uses a non-owner login role and that raw owner SQL is not used by application services.
- Alert when `/health` reports `rls=degraded` or overall `status=degraded`; run `npm run rls:preflight` for the detailed structural report.

## Dependency security

- Run `npm audit` in CI and on every dependency update.
- Safe non-major advisories were remediated in Phase 9; major upgrades were completed in Phase 10.
- Remaining major advisories are blocked upstream: Effect 3.20.0 is pinned by Prisma 7's CLI config package.
