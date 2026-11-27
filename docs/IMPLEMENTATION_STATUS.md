# Implementation Status

Last updated: Phase 12 completed and reviewed.

## Technical assessment

Initial repository: empty (no code, no dependencies, no git history to preserve). Greenfield monorepo created.

## Roadmap and phase state

| Phase | Scope | State |
|---|---|---|
| 0 | Repository inspection, architecture docs, domain boundaries, DB conventions, regulatory assumptions | Completed and reviewed |
| 1 | Monorepo foundation, Docker/Nginx/Postgres/Redis, Prisma, NestJS, two React apps, shared packages, tests | Completed and reviewed |
| 2 | Identity, organizations, establishments, membership, RBAC, geographic scope | Completed and reviewed |
| 3 | Configurable waste catalog and government catalog administration | Completed and reviewed |
| 4 | Manifest workflow, events, concurrency control, timeline | Completed and reviewed |
| 5 | Collections, transport, drivers, vehicles, GPS, incidents | Completed and reviewed |
| 6 | Reception/treatment, certificates, final destinations | Completed and reviewed |
| 7 | Inspections, findings, corrective actions | Completed and reviewed |
| 8 | Dashboards, national statistics, coverage-aware exports | Completed and reviewed |
| 9 | Hardening, RLS, outbox relay, monitoring, deployment docs | Completed and reviewed |
| 10 | Major dependency upgrades, Prisma 7 migration, RLS enforcement planning | Completed and reviewed |
| 11 | Non-owner RLS enforcement with request-scoped database context | Completed and reviewed |
| 12 | Production RLS preflight, startup guardrails, and health signal | Completed and reviewed |

## Completed phases

### Phase 0 deliverables
- `README.md`
- `docs/architecture/system-architecture.md`
- `docs/architecture/domain-boundaries.md`
- `docs/architecture/security.md`
- `docs/database/schema-conventions.md`
- `docs/domain/manifest-workflow.md`
- `docs/api/conventions.md`
- `docs/regulatory-assumptions/README.md`
- `docs/architecture/frontend-and-localization.md`
- `docs/IMPLEMENTATION_STATUS.md`

### Phase 0 strict review
- Verified required documents exist and all relative links resolve (automated check: 0 errors).
- Gap found: frontend design system, localization/RTL and app-section mapping were undocumented; added `docs/architecture/frontend-and-localization.md`.
- No typecheck/lint/tests applicable: no code existed yet.
- Coverage checked: modular monolith, two apps + future driver PWA, RBAC/geographic scope, manifest state machine/events, configurable regulatory rules, DB conventions, security and driver foundations are documented.
- Remaining risk: implementation phases must prove these designs in code; documentation is not evidence of implemented controls.

## Features implemented

### Phase 1
- npm workspaces monorepo with pinned dependency versions and lockfile.
- NestJS API skeleton: versioned REST prefix, Swagger, helmet, CORS allowlist, cookie parser, throttling, correlation IDs, RFC-7807-style exception filter, Zod validation pipe.
- Prisma schema with full normalized model set for all phases, initial migration, idempotent DEMO seed, and reset script.
- PostgreSQL and Redis Docker Compose services, Nginx config, API and web Dockerfiles.
- RedisService health check and BullMQ queue registry (outbox, notifications, reports).
- `GET /api/v1/health` reporting database and Redis readiness.
- Two Vite/React apps with Tailwind design system, React Router, TanStack Query, Zustand, i18next (fr/en/ar, RTL), and reusable UI package.
- Shared types and shared Zod validation packages; frontend routes are clearly marked as pending, not presented as implemented features.
- Unit and component tests plus API HTTP e2e smoke test and Playwright config.

### Phase 2
- Added Argon2 password hashing, JWT access tokens, rotating hashed refresh tokens with reuse detection, sessions, logout, password reset outbox events, and `GET /api/v1/auth/me`.
- Added global JWT/access-context/permission guards, `@Public()` and `@RequirePermissions()` decorators, and request-scoped organization selection via `X-Organization-Id`.
- Added organizations/establishments/memberships/invitations, government role assignment, user administration, audit read endpoint, and geographic scope filtering.
- Added shared `@wtp/api-client` package: in-memory access token, HttpOnly refresh cookie, automatic refresh retry, and shared auth/me/health/organization helpers.
- Added login screens and auth gates to both enterprise and government apps; navigation is permission-filtered and logout is wired.
- Added API e2e coverage for registration, government-created organization, tenant isolation, invitation acceptance, and refresh rotation/reuse rejection.
- Added scope unit tests and frontend login component tests.
- Runtime smoke passed on port 3100: health `200`, login for seeded admin returned bearer token + refresh cookie, `auth/me` returned the user with 37 permissions and 1 government role.

### Phase 3
- Added `CatalogModule` with CRUD endpoints for waste categories, subcategories, hazard classifications, properties, measurement units, treatment methods, waste codes, and versioned catalog rules.
- Mutations require `catalog:manage` plus a government role; reads require `catalog:read`; demo records are excluded by default and can be included via `includeDemo=true`.
- Added shared Zod schemas for catalog create/update/filter inputs and shared constants for waste-code statuses and rule scopes.
- Added a Prisma migration creating `CatalogRule` with immutable versions, JSON configuration, effective windows, source, and demo flags.
- Rule version creation closes the previous version and writes audit/outbox events in the same transaction; deleting an active rule version is rejected.
- Catalog mutations write `CATALOG_CREATED` / `CATALOG_UPDATED` audit records and outbox events transactionally; reference deletes are blocked while records are still used.
- Added an enterprise read-only catalog screen and a government catalog administration screen with waste-code/rule creation forms, demo controls, and permission-aware UI.
- Added catalog validation tests, API e2e tests, and frontend component tests.

### Phase 4
- Added `ManifestModule` with create/list/read/events endpoints and data-driven workflow action endpoints (`POST /manifests/:id/:action`).
- Workflow transitions are loaded from `WorkflowTransition` and validated for enabled status, actor permission, relationship scope, terminal status, and allowed target status.
- Added transactionally written append-only `ManifestEvent` records, audit logs, and outbox events for creation and every transition.
- Added create idempotency via deterministic references and transition idempotency via unique `(manifestId, idempotencyKey)` events; replay returns the original manifest.
- Added optimistic concurrency: stale `version` values return `409` with the current status/version, while concurrent update races are also guarded by `updateMany` version predicates.
- Added tenant/geographic scope filtering for manifest reads and workflow relationships, including producer, transporter, facility, government, and inspector actors.
- Added enterprise and government manifest screens with filtered lists, detail panels, action buttons, create forms, and event timelines.
- Added shared manifest validation schemas, role permission grants, seeded transition configuration updates, API e2e tests, and frontend component tests.

### Phase 5
- Added `OperationsModule` with collection plans/assignments, transport assignments, driver profiles, vehicles, GPS locations, and incident endpoints.
- Added transactional operational mutations with append-only collection/transport events, incident events, audit logs, and scope-aware replay of idempotency keys.
- Added optimistic concurrency for collection, transport, and incident actions; stale versions return `409` with current state.
- Added tenant/geographic scope filters, approved-transporter checks, active DRIVER membership checks, manifest/transporter consistency checks, and assigned-driver validation for GPS.
- Added demo inheritance and demo filtering so demo operational records do not enter production statistics by default.
- Added Prisma migrations for operational tables, transport events, and idempotent incident events; DEMO seed includes operational fixtures.
- Added operations screens to enterprise and government apps with permission-gated collections and transport sections, action forms, event timelines, and i18n labels.
- Added shared operational types/schemas, role permission grants, API client helpers, frontend component tests, and API e2e tests.

### Phase 6
- Added `TreatmentModule` with scope-filtered read endpoints for facilities, receptions, treatment operations, certificates, final destinations, and treatment events.
- Added transactional reception and treatment actions through the manifest workflow, including facility approval, authorized-waste checks, method validity, evidence-document ownership, and quantity reconciliation.
- Generated treatment certificates and final destination records transactionally and blocked manifest closure until reception, operation, certificate, and destination exist.
- Added treatment audit logs and outbox events with tenant-scoped organization attribution and append-only event history.
- Added create/transition idempotency fingerprint checks so reusing a key with a different payload returns `409`.
- Added demo filtering, permission gating, deterministic UI idempotency keys, treatment method picker, and distinct government facilities/treatments views.
- Added shared treatment types/schemas, treatment method API client helper, DEMO fixtures, frontend component tests, and API e2e coverage.

### Phase 7
- Added `InspectionsModule` with scoped inspection report, finding, corrective action, and event endpoints.
- Added inspection state machines with validated actions, optimistic concurrency, stale-version `409`, report closure invariants, and corrective-action verification gates.
- Added tenant/geographic authorization for inspection targets, findings, and actions, with inspector/regional-admin management permissions and read-only regulatory access.
- Added idempotent create/action replay backed by `InspectionEvent` scopes, request fingerprints, and scoped replay reads; reused keys with changed payloads return `409`.
- Added transactional append-only inspection events, audit logs, and outbox events for every inspection mutation.
- Added configurable finding categories with seeded translations and demo/production separation; demo records remain hidden from default lists.
- Added government inspection and finding screens with permission-gated forms, translated status/action labels, unique per-operation idempotency keys, and non-demo category selection.
- Added shared inspection types/schemas, role tests, API client helpers, DEMO inspector/report/finding/action fixtures, frontend component tests, and API e2e coverage.
- Added Prisma migrations for inspection tables, finding categories, event report relations, and event idempotency scopes.

### Phase 8
- Added `ReportsModule` with permission-gated `GET /reports/overview`, `GET /reports/coverage`, and `GET /reports/export` endpoints.
- Added scope-aware report policies for national, regional/government, and enterprise organization access using existing manifest and domain policies.
- Added dashboard totals, status/waste/quantity groupings, inspection/finding breakdowns, and coverage metadata from validated records.
- Added coverage-aware CSV/JSON exports with date/geography filters, demo exclusion by default, a 1000-row cap, truncation header, and CSV formula escaping.
- Added shared report types, report filter/export Zod schemas, API client helpers, and government/enterprise app wrappers.
- Replaced government reports placeholder with a filterable reports screen and added scoped report indicators to both dashboards.
- Added i18n keys in French, English, and Arabic, including explicit notices for included DEMO data and truncated exports.
- Added shared validation tests, government reports/dashboard component tests, enterprise dashboard test updates, and API e2e coverage for permission, scope, demo exclusion, exports, and invalid filters.
- No new Prisma migration was required; Phase 8 is read-only over existing domain tables.

### Phase 9
- Added migration `20261127120000_phase9_hardening` with session-aware RLS policies on `ManifestEvent`, `CollectionEvent`, `TransportEvent`, `IncidentEvent`, `InspectionEvent`, `AuditLog`, and `OutboxEvent`.
- Added PostgreSQL helper functions for current user, national access, organization/manifest/operation/inspection scope, and controlled maintenance mode.
- Added append-only triggers that reject `UPDATE` / `DELETE` on event, audit, and outbox tables unless `app.maintenance=on` is set in the transaction.
- Updated DEMO seed and all API e2e cleanup paths to use transaction-local maintenance mode so append-only history remains immutable during normal operation.
- Added `OutboxRelayModule` and `OutboxRelayService`: BullMQ worker, periodic due-event polling, transaction-local claiming, notification routing, retry backoff, and dead-letter handling.
- Added a dedicated worker Redis connection with BullMQ-compatible retry settings and wired the relay behind `QUEUE_ENABLED`.
- Added outbox relay unit tests for claim, notification, no-op, and dead-letter paths.
- Upgraded non-major advisories: axios `1.21.1`, react-router-dom `7.18.7`, postcss `8.5.34`, vite `6.4.6`, and typescript-eslint `8.74.0`.
- Added `docs/DEPLOYMENT.md` and `docs/MONITORING.md`.
- Extended Playwright config with enterprise and government projects and added a browser-level login-screen smoke test for both portals.

### Phase 10
- Upgraded all remaining major advisories: Prisma 7.10.1, `@prisma/client` 7.10.1, `@prisma/adapter-pg` 7.10.1, Nest CLI 12.0.15, Vitest 5.1.2, and Zod 4.6.7.
- Migrated Prisma to the `prisma-client` generator with a gitignored generated client at `apps/api/src/generated/prisma`.
- Added `apps/api/prisma.config.ts` for Prisma 7 CLI datasource, migration, and seed configuration.
- Replaced all `@prisma/client` imports with generated-client imports and wired `PrismaService` and the DEMO seed through `@prisma/adapter-pg`.
- Added Prisma generation to root `build`, `typecheck`, `test`, and `dev` scripts so generated types are always available.
- Migrated Zod schemas to v4: keyed `z.record()` calls and replaced `innerType()` with an explicit base schema for update validation.
- Documented the non-owner database role and request-scoped `app.user_id` path required before enabling forced RLS.

### Phase 11
- Added migration `20261127130000_phase11_rls_enforcement`: `wtp_is_system()` / `wtp_is_outbox()` helpers, non-owner `wtp_app` role, least-privilege grants, additive system/outbox policies, and `FORCE ROW LEVEL SECURITY` on event, audit, and outbox tables.
- Added migration `20261127131000_phase11_role_grant` so the configured owner connection can switch into `wtp_app` with `SET LOCAL ROLE`.
- Added `DatabaseContextService` and a global `DatabaseContextInterceptor` to propagate authenticated `app.user_id`, maintenance, system, and outbox flags through async request context.
- Reworked `PrismaService` so every model query runs in a short transaction under `wtp_app` with transaction-local GUCs; callback transactions apply the same role and GUCs without double wrapping nested queries.
- Wrapped public authentication flows, outbox polling, and direct outbox writes in explicit system/outbox context where request user context does not exist.
- Added optional `DATABASE_APP_URL` configuration for a dedicated non-owner connection while retaining `DATABASE_URL` compatibility.
- Added a dedicated RLS e2e suite validating fail-closed reads, system-context reads, and policy enforcement under `wtp_app`.

### Phase 12
- Added `RlsPreflightService` with real database-catalog checks for role switching, `wtp_app` attributes, forced RLS, policies, append-only triggers, and executable RLS functions.
- Added `RLS_PREFLIGHT_MODE` (`strict`, `warn`, `off`) and a startup `enforce()` call so production can fail fast on RLS misconfiguration while development/test environments continue with warnings.
- Added a coarse `rls` status to `/health` without exposing role names, SQL, or connection strings.
- Added `npm run rls:preflight` and `npm run rls:preflight --workspace @wtp/api` operator scripts that print a JSON report and exit non-zero on structural failures.
- Added unit and e2e coverage for catalog checks, owner-connection detection, strict-mode failure, and healthy RLS posture.

### Phase 1 strict review
- Fixed: `API_PREFIX` was hard-coded instead of environment-driven.
- Fixed: `.env.example` lacked `POSTGRES_PORT` / `REDIS_PORT` used by Compose on hosts with occupied default ports.
- Fixed: `ConfigService` access, BullMQ/ioredis type mismatch, Vitest/Vite version mismatch, test config filename mismatch, and SSR-safe locale handling.
- Verified: API starts against the configured database and Redis; health returns `ok/up/up`.
- Verified: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, API e2e all pass.
- Outstanding (later phases): no authentication yet, no real workflows yet, no outbox relay worker yet, no RLS/triggers yet.

### Phase 2 strict review
- Fixed: missing `PrismaModule` imports and double versioning from `API_PREFIX=api/v1`; `main.ts` now strips the version segment before applying URI versioning.
- Fixed: unused imports/variables and CommonJS `require` lint errors in test setup.
- Fixed: e2e `.env` path and cookie parser usage; e2e now loads the local database config and refresh tests read the HttpOnly cookie correctly.
- Fixed: government-created organization fixture and Jest timeout so tenant-isolation tests are deterministic.
- Fixed: inviting an already-active user now creates an `ACTIVE` membership immediately instead of leaving it `INVITED`.
- Fixed: `@wtp/api-client` now emits ESM so both Vite builds resolve named exports correctly.
- Verified: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run test:e2e --workspace @wtp/api` all pass.
- Remaining: browser-level Playwright smoke exists but was not executed; real workflow screens, outbox relay, RLS and immutable-table triggers remain later phases.

### Phase 3 strict review
- Fixed migration tooling invocation so the named migration was created and applied without interactive prompts.
- Verified Prisma client regeneration after adding `CatalogRuleScope` and `CatalogRule`.
- Verified permission boundary: enterprise `PRODUCER` can read catalog entries but receives `403` on mutations.
- Verified demo discipline: non-demo waste codes/rules require an explicit non-DEMO source; demo entries are hidden by default and visible with `includeDemo=true`.
- Verified conflict protection: categories with subcategories and duplicate waste codes are rejected with `409`.
- Verified audit/outbox records are written transactionally for catalog mutations.
- Verified versioned rules: version 2 closes version 1, both versions remain queryable, and active-version deletion is blocked until deactivated.
- Verified `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run test:e2e --workspace @wtp/api` all pass.
- Remaining: catalog rules are generic configuration, not validated legal thresholds; RA-015 documents this assumption.

### Phase 4 strict review
- Fixed missing runtime injection of `ScopeService` caused by a type-only import; Nest DI now resolves `ManifestsService`.
- Fixed optimistic concurrency to reject stale client `version` values before mutation, while retaining idempotent replay behavior.
- Fixed API e2e transition fixture typing for Prisma composite unique lookups.
- Fixed Vitest mock hoisting in both `ManifestPage.test.tsx` files by moving fixture data inside the `vi.mock` factory.
- Verified no new Prisma migration is required: Phase 4 uses existing `Manifest`, `ManifestEvent`, `WorkflowTransition`, audit, and outbox tables; seed now refreshes transition permissions/relationships.
- Verified happy path from `DRAFT` to `CLOSED`, illegal transition rejection, tenant isolation, create/transition idempotency replay, stale-version `409`, timeline ordering, and audit/outbox writes.
- Verified `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run test:e2e --workspace @wtp/api` all pass.
- Remaining: real GPS/incident operational flows, collection/transport scheduling, treatment/certificate completion, inspections, dashboards, RLS, immutable-table triggers, outbox relay worker, and browser-level Playwright smoke remain later phases.

### Phase 5 strict review
- Fixed idempotency replay scoping so tenant/geographic policy is applied before returning a replayed collection, transport, GPS, or incident record.
- Fixed unsafe default idempotency keys: operational creation endpoints now use validated header/body keys or generated UUIDs.
- Fixed terminal collection plan mutation so `COMPLETED` / `CANCELLED` plans cannot be reassigned and reopened.
- Fixed transporter approval/type checks, manifest/transporter consistency, and active DRIVER membership validation.
- Fixed active-organization manage-scope checks for every operational mutation, including driver/vehicle creation and collection/transport/incident actions.
- Fixed GPS reporting so the reporting driver must be assigned to the referenced operation, while non-driver reporters require transport management scope in that organization.
- Fixed the GPS endpoint permission boundary so assigned drivers can report their own locations via `transport:read`.
- Fixed incident attribution for manifest-only reports by the reporter's active organization, plus idempotent incident actions through `IncidentEvent`.
- Fixed demo inheritance and demo filtering for all operational event/list endpoints.
- Fixed audit writes to be transactionally coupled to driver/vehicle creation.
- Fixed UI operation keys to be stable per form/entity/action and added required cancellation reasons.
- Fixed section isolation so collections and transport screens do not query or render each other's data.
- Verified `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run prisma:seed`, and `npm run test:e2e --workspace @wtp/api` all pass after the fixes.
- Remaining: dedicated driver PWA, treatment/certificate completion, inspections, dashboards, RLS, immutable-table triggers, outbox relay worker, browser-level Playwright smoke, and dependency upgrades remain later phases.

### Phase 6 strict review
- Fixed create idempotency replay so tenant/geographic scope and a request hash are checked before returning a replayed manifest.
- Fixed transition idempotency replay so reusing a key for a different action, version, or metadata returns `409`.
- Fixed facility authorization to be rechecked on reception, treatment start, and treatment completion with authorized-waste validity.
- Fixed treatment quantity invariants: reception totals must match the manifest quantity and unit; processing must reconcile to accepted quantity; destination plus residual must equal processed quantity.
- Fixed evidence document ownership validation for both treatment start and completion.
- Fixed audit organization attribution for treatment events and omitted invalid organization references.
- Fixed e2e teardown to restore workflow transitions and delete only audit/outbox records scoped to the test entities and users.
- Fixed government i18n treatment keys, enterprise header labels, manifest-unit propagation, deterministic UI keys, method selection, and distinct oversight views.
- Verified `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run prisma:seed`, and `npm run test:e2e --workspace @wtp/api` all pass after the fixes.
- Remaining: inspections, dashboards, RLS, immutable-table triggers, outbox relay worker, browser-level Playwright smoke, and dependency upgrades remain later phases.

### Phase 7 strict review
- Fixed missing `PrismaModule` / `AccessModule` imports that prevented `InspectionsModule` from resolving `PrismaService`.
- Fixed enterprise admins inheriting inspection permissions; enterprise create replay now receives `403` while government inspectors retain scoped access.
- Fixed action-name to status mapping so `start`, `complete`, `verify`, and `reopen` transitions no longer fail against enum names.
- Fixed replay to return the original entity instead of re-running mutations, with scope revalidation and idempotency scope IDs for finding/corrective-action creates.
- Fixed closed-report mutation guards so findings and actions cannot be added or changed after completion/cancellation.
- Fixed optimistic version conflicts to return `409` instead of `404` for stale inspection, finding, and corrective-action updates.
- Fixed closure races by locking report/finding rows inside mutation transactions before rechecking invariants.
- Fixed UI idempotency keys to use random per-operation UUIDs instead of deterministic hashes that collided across users and refetches.
- Fixed event entity-type filtering to include create events, removed internal fingerprint hashes from event responses, and made `reportId` required for event queries.
- Fixed raw free-text categories by adding a configurable, localized finding-category table with demo/production validation and a government selector.
- Fixed corrective-action `reopen` transition and missing status badge styles.
- Verified `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run prisma:seed`, and `npm run test:e2e --workspace @wtp/api` all pass after the fixes.
- Remaining: dashboards, RLS, immutable-table triggers, outbox relay worker, browser-level Playwright smoke, and dependency upgrades remain later phases.

### Phase 8 strict review
- Fixed report filter schema so `.refine()` results can be extended safely for export validation.
- Fixed organization totals to exclude demo and soft-deleted organizations by default.
- Fixed nested finding/action totals to exclude demo findings and demo corrective actions in addition to demo reports.
- Fixed CSV exports to guard formula-leading cells and normalize embedded CR/LF characters.
- Fixed cross-origin export metadata by exposing `X-Report-Truncated` through CORS.
- Fixed enterprise permission e2e setup to use a role without `report:read` instead of contradicting owner access.
- Fixed brittle report e2e assertions so seeded Sfax demo fixtures do not invalidate suffix-scoped checks.
- Fixed ambiguous government reports tests and surfaced export truncation in the UI.
- Verified no high/medium issues remain in the final strict review.
- Verified `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run prisma:seed`, and `npm run test:e2e --workspace @wtp/api` all pass after the fixes.
- Remaining: RLS, immutable-table triggers, outbox relay worker, browser-level Playwright smoke, and dependency upgrades remain Phase 9.

### Phase 9 strict review
- Fixed maintenance bypass: `PGOPTIONS` is not honored by Prisma, so seed and e2e cleanup now use `set_config('app.maintenance', 'on', true)` inside explicit transactions.
- Fixed seed transaction timeout by allowing a 180-second maintenance transaction with a 30-second acquire window.
- Fixed Nest DI by importing `RedisModule` directly into `OutboxRelayModule`; `QueueModule` provides queue tokens but does not export `RedisService`.
- Fixed worker startup resilience so a temporary Redis failure during initial polling does not prevent API bootstrap.
- Fixed Playwright smoke assertions: both portals require authentication, so the browser smoke now validates the login screen.
- Verified migrations apply, DEMO seed is repeatable, API e2e cleanup succeeds with immutable triggers, and both portal smoke tests pass.
- Verified `npm run typecheck`, `npm run lint`, `npm test` (47 unit/component tests), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (19 tests), and `npm run test:e2e` (2 tests) all pass.
- Remaining: RLS policies are not enforced for the current owner connection; a non-owner application role and `app.user_id` session context are required before enabling forced RLS. Remaining dependency advisories require major upgrades.

### Phase 10 strict review
- Fixed Prisma 7 schema validation by moving the datasource URL to `prisma.config.ts` and adding `apps/api/prisma.config.ts` with explicit root `.env` loading.
- Fixed generated-client resolution by adding the gitignored Prisma 7 output path, converting all `@prisma/client` imports, and passing `@prisma/adapter-pg` into both `PrismaService` and the DEMO seed.
- Fixed Zod 4 compatibility by replacing single-argument `z.record()` calls and the removed `innerType()` API with an explicit base schema.
- Fixed nested Prisma import paths for identity services; verified all workspace typechecks pass.
- Kept all upgraded dependency versions pinned exactly to match repository convention.
- Verified `npm run typecheck`, `npm run lint`, `npm test` (47 unit/component tests), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (19 tests), and `npm run test:e2e` (2 tests) all pass on the upgraded stack.
- Remaining: `npm audit` reports 3 high advisories from Effect 3.20.0 pinned by Prisma 7's CLI config package; npm only offers a breaking downgrade to Prisma 6.12.0. Non-owner RLS enforcement remains a deployment task requiring role and request-context decisions.

### Phase 11 strict review
- Fixed owner-role bypass: the configured Neon owner has `BYPASSRLS`, so runtime transactions now issue `SET LOCAL ROLE wtp_app` before applying GUCs; this makes `FORCE ROW LEVEL SECURITY` effective even when the connection URL still points at the owner.
- Fixed TypeScript compatibility for Prisma 7 array and callback `$transaction` overloads and removed the constructor `this` alias flagged by lint.
- Fixed lazy async context loss by awaiting queries inside `DatabaseContextService` runners; public auth and outbox relay paths use explicit system context.
- Fixed direct outbox creates in treatment and inspection helpers to set `app.outbox=on` in the same transaction, matching the centralized `OutboxService` path.
- Fixed e2e audit/outbox assertions to read through short maintenance transactions, proving that ordinary request-scope reads fail closed.
- Verified migrations apply, DEMO seed is repeatable, API e2e passes with the new RLS suite, and no model-query path relies on owner bypass.
- Remaining: raw SQL outside `PrismaService` and direct owner connections can still bypass RLS; production must use a non-owner login role granted `wtp_app` and avoid owner connections for application traffic. The 3 high Effect advisories remain upstream-blocked.

### Phase 12 strict review
- Fixed trigger verification to match the actual snake_case trigger names created by Phase 9 instead of derived table names.
- Fixed the operator CLI to instantiate `PrismaService` directly because `tsx` does not emit Nest constructor parameter metadata for the standalone script.
- Fixed health degradation semantics so structural RLS failures surface as `rls=degraded`, while owner-connection production readiness is enforced only in `strict` mode.
- Verified `npm run rls:preflight` reports all structural checks as healthy against the configured database and correctly marks the current owner URL as not production ready.
- Verified unit and e2e coverage include owner-connection detection, strict-mode failure, and catalog-backed RLS posture.
- Remaining: production still needs a non-owner login role granted `wtp_app`; the preflight script reports this but does not create roles or secrets.

## Known issues / risks

- Requirements much broader than a single session; later phases will be implemented incrementally and marked honestly.
- All regulatory details remain unvalidated; demo data must never feed production statistics.
- PostgreSQL RLS policies are enforced for Prisma-mediated application traffic by switching into `wtp_app` with transaction-local context; immutable-table triggers and the outbox relay worker remain active. Raw SQL executed outside `PrismaService` or direct owner connections can still bypass policies and must not be used for application traffic.
- Frontend catalog, manifest, collections, transport operations, treatment, inspection, finding, and report screens are implemented; advanced charting remains out of scope.
- `npm audit` reports 3 high dependency vulnerabilities from Effect 3.20.0 pinned by Prisma 7's CLI config package; npm only offers a breaking downgrade to Prisma 6.12.0, so the safer path is to wait for an upstream Prisma patch.
- Local `.env` contains the developer-supplied connection string and is gitignored; no credentials are committed.

## Tests executed

- Phase 0: automated documentation link/existence check (0 errors).
- Phase 1: `npm run typecheck` (all workspaces), `npm run lint`, `npm test` (8 tests across shared packages, UI, API, and both web apps), `npm run build`, `npm run test:e2e --workspace @wtp/api`, live API smoke test on port 3100 (`status ok`, database up, Redis up).
- Phase 2: `npm run typecheck`, `npm run lint`, `npm test` (14 tests across shared packages, UI, API, and both web apps), `npm run build`, `npm run test:e2e --workspace @wtp/api` (4 tests passing), live API smoke on port 3100.
- Phase 3: `npm run typecheck`, `npm run lint`, `npm test` (18 tests across shared packages, UI, API, and both web apps), `npm run build`, `npm run test:e2e --workspace @wtp/api` (7 tests passing).
- Phase 4: `npm run typecheck`, `npm run lint`, `npm test` (23 tests across shared packages, UI, API, and both web apps), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (10 tests passing).
- Phase 5: `npm run typecheck`, `npm run lint`, `npm test` (18 tests across shared packages, UI, API, and both web apps), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (14 tests passing).
- Phase 6: `npm run typecheck`, `npm run lint`, `npm test` (37 tests across shared packages, UI, API, and both web apps), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (14 tests passing).
- Phase 7: `npm run typecheck`, `npm run lint`, `npm test` (22 unit/component tests across shared packages, UI, and both web apps), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (16 tests passing); final chain exit code `0`.
- Phase 8: `npm run typecheck`, `npm run lint`, `npm test` (44 unit/component tests across shared packages, UI, API, and both web apps), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (19 tests passing); strict review reported no high/medium issues.
- Phase 9: `npm run typecheck`, `npm run lint`, `npm test` (47 unit/component tests across shared packages, UI, API, and both web apps), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (19 tests passing), and `npm run test:e2e` (2 Playwright smoke tests passing).
- Phase 10: full Phase 9 verification chain passed again on Prisma 7, Zod 4, Vitest 5, and Nest CLI 12; `npm audit` now reports only 3 high advisories from Prisma 7's pinned Effect dependency.
- Phase 11: `npm run typecheck`, `npm run lint`, `npm test` (47 unit/component tests), `npm run build`, `npm run prisma:seed`, `npm run test:e2e --workspace @wtp/api` (22 tests including 3 RLS enforcement tests), and `npm run test:e2e` (2 Playwright smoke tests) passed.
- Phase 12: `npm run typecheck`, `npm run lint`, `npm test` (51 unit/component tests), `npm run build`, `npm run prisma:seed`, `npm run rls:preflight`, `npm run test:e2e --workspace @wtp/api` (23 tests including 4 RLS tests), and `npm run test:e2e` (2 Playwright smoke tests) passed.
- Database: migration `20261125212540_init` applied and DEMO seed executed on the configured database; existing tables were dropped by `prisma migrate reset`; Phase 4 re-ran seed to refresh workflow transitions; Phase 5 applied operational migrations and re-ran DEMO seed after deterministic verification; Phase 6 re-ran DEMO seed with treatment fixtures; Phase 7 applied `20261126184154_phase7_inspections`, `20261126193133_phase7_finding_categories`, and `20261126200000_phase7_event_scope_id`, then re-ran DEMO seed; Phase 8 required no migration and re-ran DEMO seed; Phase 9 applied `20261127120000_phase9_hardening` and re-ran DEMO seed inside a maintenance transaction; Phase 10 changed the Prisma generator/configuration with no new SQL migration and re-ran DEMO seed through the Prisma 7 adapter; Phase 11 applied `20261127130000_phase11_rls_enforcement` and `20261127131000_phase11_role_grant` and re-ran DEMO seed under enforced RLS; Phase 12 required no migration and validated the RLS catalog posture with `npm run rls:preflight`.

## Architectural decisions

- Modular monolith, one PostgreSQL source of truth, Redis/BullMQ side effects only.
- Two web apps plus future driver PWA sharing one API; no separate driver backend.
- Data-driven manifest transitions enforced by domain service; append-only events and audit logs.
- Backend-only tenant/geographic authorization with policy guards.
- Access token kept in frontend memory only; refresh token stays in an HttpOnly cookie and rotates on every refresh.
- Catalog codes, properties, units and rules remain data-driven; rule configuration is versioned JSON with effective windows, never hardcoded legal logic.

## Next recommended task

No mandatory implementation phase remains. For production, create a non-owner login role granted `wtp_app`, point `DATABASE_APP_URL` at it, set `RLS_PREFLIGHT_MODE=strict`, run `npm run rls:preflight` before cutover, and avoid owner/raw SQL connections. Track the upstream Prisma fix for the remaining Effect 3.20.0 advisory; optionally extend RLS defense-in-depth to core operational tables with geographic policies.
