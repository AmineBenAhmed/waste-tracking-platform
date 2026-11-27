# System Architecture

## Technical assessment of the starting repository

The repository was empty at the start of Phase 0: no source code, dependencies, migrations or docs existed. All decisions below are greenfield; no working code was overwritten.

## Architectural style

A **modular monolith** with explicit bounded contexts is used. All domains run in one NestJS process and share one PostgreSQL database, but code is separated by module boundaries with no cross-domain repository access. Domains communicate through well-defined application services and domain events. This keeps transactions simple, avoids distributed consistency problems, and allows a domain to be extracted into a service later by replacing in-process calls with API/event adapters.

Explicitly rejected: microservices at project start, sharing mutable state through Redis, frontend-driven authorization, hard-coded legal rules.

## Components

```
Browser (Enterprise)   Browser (Government)   Future Driver PWA
        |                      |                      |
        +-------- HTTPS -------+----------------------+
                               |
                    Nginx (TLS termination, static apps,
                     /api/v1 reverse proxy, security headers)
                               |
                  NestJS API (modular monolith)
        +----------+-----------+-----------+-----------+
        | Identity | Catalog  | Manifests | Reporting |
        | Orgs     | Collection| Transport | Audit ... |
        +----------+-----------+-----------+-----------+
             |            |            |
        PostgreSQL   Redis/BullMQ   S3-compatible object store
        (truth)      (queue/cache)  (binary documents)
```

## Request lifecycle

1. Nginx terminates TLS, sets security headers, serves built React apps and proxies `/api/v1`.
2. Global Nest `ValidationPipe` (whitelist + forbidNonWhitelisted), API version prefix, structured logging, exception filter, rate limiting.
3. `JwtAuthGuard` verifies short-lived access tokens; `ContextGuard` resolves active organization/membership or government scope.
4. Policy guards (`PermissionGuard`, `OrganizationScopeGuard`, `GeographicScopeGuard`, `ResourceGuard`) execute before controllers.
5. Controllers delegate to application services; services use domain services for state transitions and Prisma for persistence.
6. Critical operations run in a transaction, create immutable `ManifestEvent`/`AuditLog` rows and an `OutboxEvent` row atomically.
7. A BullMQ worker relays outbox events to email/in-app notifications, PDF generation, exports and reminders. Consumers must be idempotent.

## Consistency rules

- PostgreSQL transactions are the only mechanism for critical workflow state changes. Outbox relay failures never roll back or mutate core state.
- Optimistic concurrency: `version` column incremented in the same `UPDATE ... WHERE version = :expected`; stale writes produce HTTP 409.
- Business events and audit logs are append-only; no ordinary update/delete endpoints. Corrections are explicit compensating events.
- Redis holds refresh-token metadata, rate-limit counters, caches and queue state. Loss of Redis must never corrupt business data.
- Documents are streamed to S3-compatible storage; only metadata and object keys live in PostgreSQL.

## Multi-tenancy and scoping

- Every enterprise-owned table carries `organizationId` with a foreign key. Mandatory scoping is implemented in a reusable tenant query layer and verified by authorization tests.
- Membership (`OrganizationMember`) links users to organizations with enterprise roles; a user can hold different roles per organization and can switch active organization in the UI.
- Government users hold government roles and optional `regionIds`/`delegationIds`/`nationalAccess` scope. Regional administrators are geographically restricted unless national access is explicitly granted.
- Defense in depth: application scope enforcement first; PostgreSQL RLS policies are enforced on protected tables through request-scoped GUCs and the non-owner `wtp_app` role. Application enforcement is never omitted in favor of RLS.

## Future Driver PWA

Backend models and endpoints are designed from the start for: driver profiles, driver–organization assignments, vehicle registration, transport/collection assignments linked to manifests, pickup/delivery confirmations, collection and GPS events, incident reports, QR/manifest reference lookup, and offline-friendly idempotency keys. Driver tokens receive a dedicated `DRIVER` permission set and can access only assigned operations. The PWA itself is a later phase and uses the same REST API; no second backend and no native apps.

## Deployment topology

Docker Compose (development): PostgreSQL, Redis, API, Nginx, enterprise-web static build, government-web static build. Production uses the same images with externally supplied secrets and TLS configuration. Environment-specific values come from environment variables; no secrets in the repository.

## Observability and operations

- Structured JSON logs with correlation IDs.
- Health endpoint (`/api/v1/health`) for liveness/readiness including DB and Redis checks.
- BullMQ queue dashboards/metrics for failed jobs; dead-letter queue after retry exhaustion.
- Regular `pg_dump` backups with documented restore procedure (Phase 9).
