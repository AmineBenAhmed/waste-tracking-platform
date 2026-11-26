# API Conventions

- Base path: `/api/v1`. Swagger UI at `/api/docs`.
- REST resource naming, plural nouns; workflow actions as `POST /resource/:id/:action` (e.g., `POST /manifests/:id/submit`).
- JSON only (`Content-Type: application/json`), except uploads (`multipart/form-data`) and exports (`text/csv`, `application/pdf`).
- Auth: `Authorization: Bearer <accessToken>`. Refresh token via secure cookie/body on rotation. Organization context resolved server-side from membership.
- Pagination: `?page=1&pageSize=20` (max 100); responses include `{ data, meta: { total, page, pageSize } }`.
- Filtering: explicit allowlisted query params; sorting via `?sort=createdAt:desc`; date ranges ISO-8601.
- Errors: RFC 7807-style `{ statusCode, code, message, details?, correlationId }`. Validation errors include field paths.
- Idempotency: mutating workflow endpoints accept `Idempotency-Key`; optimistic updates accept `version`.
- Versioning: new incompatible behavior gets `/api/v2`; `v1` remains stable.
- Rate limits and security headers per `docs/architecture/security.md`.
- Endpoints must be authorized by policy guards; frontend visibility is never an authorization mechanism.
