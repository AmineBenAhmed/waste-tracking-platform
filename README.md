# National Waste Traceability Platform — Tunisia

Production-oriented modular monolith for end-to-end waste traceability: generation, collection, transport, reception, treatment and final disposal/recovery, with regulatory oversight by Tunisian public authorities.

Inspired by the *functional principles* of Trackdéchets (https://trackdechets.beta.gouv.fr/), but independently designed for Tunisian organizations. No French branding, legal classifications or procedural rules are copied.

## Status

Phase 0 (architecture and documentation) is complete. See [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for the authoritative, continuously updated implementation state. Nothing in this repository should be considered production-ready until the status document says so and the test suite passes.

## Regulatory caution

No Tunisian legal requirement, official waste code, mandatory form, retention period or approval procedure is invented here. Every regulatory assumption is explicitly listed in [docs/regulatory-assumptions/README.md](docs/regulatory-assumptions/README.md) and must be validated by the relevant Tunisian authorities before production use. Reference data shipped for development is clearly marked `DEMO`.

## Architecture at a glance

- `apps/api`: one NestJS REST API (`/api/v1`), PostgreSQL (source of truth), Redis/BullMQ (jobs), Prisma, Swagger.
- `apps/enterprise-web`: React/Vite portal for producers, collectors, transporters, treatment/recycling facilities and intermediaries; multi-organization, multi-user.
- `apps/government-web`: React/Vite administration for platform/government administrators, regional authorities, inspectors, regulators and reporting officers.
- Future `apps/driver-web` PWA: uses the same API; backend foundations (drivers, vehicles, assignments, GPS, incidents, confirmations) are part of the initial design. No native apps.
- `packages/shared-types`, `packages/shared-validation`, `packages/ui`, `packages/config`: shared contracts, Zod schemas, design-system components and environment/config helpers.
- Bounded contexts: identity & access, organizations, waste catalog, manifests (core workflow), collections, transport, treatment, documents, notifications, audit, inspection, reporting, regulatory configuration.

Full design: [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md), [docs/architecture/domain-boundaries.md](docs/architecture/domain-boundaries.md), [docs/architecture/security.md](docs/architecture/security.md).

## Development

Prerequisites: Node.js 22 LTS, npm (workspaces), Docker + Docker Compose.

```bash
cp .env.example .env
npm install
docker compose up -d postgres redis
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

Set `POSTGRES_PORT` / `REDIS_PORT` and the matching `DATABASE_URL` / `REDIS_URL` if ports 5432 or 6379 are already in use. `npm run prisma:reset` drops all tables in the configured database and re-applies migrations; never run it against production data.

Root scripts: `build`, `dev`, `typecheck`, `lint`, `format`, `test`, `test:e2e`, `prisma:migrate`, `prisma:reset`, `prisma:seed`.

## Documentation index

- System architecture
- Domain boundaries
- Security
- Database conventions and initial schema
- Manifest state machine
- API conventions
- Regulatory assumptions
- Implementation status

## Coding standards

- TypeScript strict mode everywhere; no `any` in shared contracts.
- Thin controllers; business rules in domain services/policies.
- All external inputs validated with Zod/Nest `ValidationPipe` at the edge.
- All tenant-scoped queries enforced server-side via an explicit organization context; government access additionally scoped by geographic permissions.
- PostgreSQL is the only authoritative store; Redis is cache/queue only.
- Immutable events and audit records are append-only; corrections use compensating operations.
- Tests required for workflow transitions, authorization and tenant isolation.
