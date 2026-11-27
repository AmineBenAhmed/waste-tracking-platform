# Security Architecture

## Authentication

- Argon2id password hashing with per-user salt; password policy configurable, never hard-coded legal requirements.
- Short-lived JWT access tokens (default 15 min) carrying user ID, session ID, roles and token version. Refresh tokens are opaque, hashed at rest, rotated on every use, with reuse detection revoking the session family.
- Email verification (configurable), secure password reset via single-use expiring tokens, logout revokes the session, "manage sessions" lists and revokes active sessions.
- Rate limiting on login, refresh, password reset and invitation endpoints (per IP and per account) using Redis.

## Authorization

- RBAC: enterprise roles (`ORGANIZATION_OWNER`, `ORGANIZATION_ADMIN`, `WASTE_MANAGER`, `PRODUCER`, `COLLECTOR`, `TRANSPORTER`, `TREATMENT_OPERATOR`, `VIEWER`, plus `DRIVER`) are scoped to an organization via membership; government roles (`SUPER_ADMIN`, `GOVERNMENT_ADMIN`, `REGIONAL_ADMIN`, `INSPECTOR`, `REGULATORY_OFFICER`, `REPORTING_OFFICER`) are global with optional geographic scope.
- Permission matrix is configuration, not scattered frontend checks. Critical operations use resource-level policies (actor must be member of the owning organization, assigned driver, or authorized inspector).
- Active organization is supplied by the backend-resolved membership, not a trusted client header; client-provided organization IDs are validated against membership.
- Government regional scope restricts organization/manifest/transport queries by governorate/delegation unless national access is explicitly granted. Inspector access is limited to records required for an assigned mission.
- Defense against IDOR: every `GET/PATCH/DELETE /:id` goes through a policy that verifies relationship to the resource, returning 404/403 without leaking existence where appropriate.

## Data protection

- TLS only; HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP for served frontends. CORS allowlist from environment.
- Cookies for refresh tokens where used: `HttpOnly`, `Secure`, `SameSite`. Access tokens in memory on clients.
- Inputs validated at API edge (Zod/DTO whitelist); Prisma parameterization prevents SQL injection. React escapes output by default; no `dangerouslySetInnerHTML` for user content.
- Secrets only via environment variables; no secrets in git. Audit logs never contain passwords, tokens or raw sensitive identifiers beyond what is required.
- Uploaded files: type/size allowlist, virus-scan adapter hook, random object keys, private bucket, signed URLs with short TTL, access checked before download. Never trust client-provided MIME type or filename.

## Audit and integrity

- Append-only `AuditLog` and `ManifestEvent` tables: no update/delete routes; database triggers planned to reject modification (Phase 9).
- Authentication events, permission changes, organization changes, manifest transitions, document operations and government interventions are logged with actor, IP, user agent and correlation ID.
- Manifest transitions are transactional with version checks; duplicate/conflicting requests yield 409 and no extra event.

## Threat model notes

| Threat | Mitigation |
|---|---|
| Tenant data leakage | Mandatory server-side org scoping + tests + enforced RLS on protected tables |
| Privilege escalation | Central permission matrix, backend policy checks, token version revocation |
| Replay/duplicate transitions | Optimistic version + idempotency keys + immutable events |
| Malicious upload | Private S3, allowlists, scanning hook, signed short-lived URLs |
| Queue tampering | Outbox rows created in DB transaction; workers verify signatures/permissions where relevant |
| Brute force | Rate limits, account lockout policy configurable |
| Session theft | Refresh rotation with reuse detection, secure cookies, revocation |

## Status

This document describes the target security design. Implemented controls are tracked in `docs/IMPLEMENTATION_STATUS.md`; do not assume a control exists merely because it is described here.
