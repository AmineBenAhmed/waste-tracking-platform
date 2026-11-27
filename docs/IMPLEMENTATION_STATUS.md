# Implementation Status

Last updated: Phase 8 completed and reviewed; Phase 9 not started.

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
| 9 | Hardening, RLS, performance, monitoring, deployment docs | Pending |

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

## Known issues / risks

- Requirements much broader than a single session; later phases will be implemented incrementally and marked honestly.
- All regulatory details remain unvalidated; demo data must never feed production statistics.
- PostgreSQL RLS, immutable-table triggers and the outbox relay worker are designed but not implemented.
- Frontend catalog, manifest, collections, transport operations, treatment, inspection, finding, and report screens are implemented; advanced charting remains out of scope.
- `npm install` reports 28 dependency vulnerabilities (1 low, 14 moderate, 11 high, 2 critical); Phase 9 must review and upgrade.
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
- Database: migration `20261125212540_init` applied and DEMO seed executed on the configured database; existing tables were dropped by `prisma migrate reset`; Phase 4 re-ran seed to refresh workflow transitions; Phase 5 applied operational migrations and re-ran DEMO seed after deterministic verification; Phase 6 re-ran DEMO seed with treatment fixtures; Phase 7 applied `20261126184154_phase7_inspections`, `20261126193133_phase7_finding_categories`, and `20261126200000_phase7_event_scope_id`, then re-ran DEMO seed; Phase 8 required no migration and re-ran DEMO seed.

## Architectural decisions

- Modular monolith, one PostgreSQL source of truth, Redis/BullMQ side effects only.
- Two web apps plus future driver PWA sharing one API; no separate driver backend.
- Data-driven manifest transitions enforced by domain service; append-only events and audit logs.
- Backend-only tenant/geographic authorization with policy guards.
- Access token kept in frontend memory only; refresh token stays in an HttpOnly cookie and rotates on every refresh.
- Catalog codes, properties, units and rules remain data-driven; rule configuration is versioned JSON with effective windows, never hardcoded legal logic.

## Next recommended task

Start Phase 9: harden dependencies, add PostgreSQL RLS and immutable-table triggers, implement the outbox relay worker, add monitoring/deployment docs, and run a browser-level Playwright smoke.
