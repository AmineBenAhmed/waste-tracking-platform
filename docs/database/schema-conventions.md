# Database Conventions and Initial Design

## Conventions

- PostgreSQL 16, Prisma ORM, migrations committed under `apps/api/prisma/migrations`.
- UUID v4 primary keys (`@default(uuid())`), `createdAt`/`updatedAt` on all mutable tables.
- All tenant-owned tables include `organizationId` FK with cascade restrict where history must survive; indexes on `(organizationId, createdAt)` and frequently filtered columns.
- Explicit unique constraints for natural keys: email, organization registration identifier, establishment code per organization, manifest reference number, membership per user/organization.
- Optimistic concurrency via `version Int @default(0)` on aggregates updated through workflows.
- Soft delete only for users/organizations where history must remain; use `deletedAt`. Business events, audit logs and inspection reports are append-only with no soft delete.
- Monetary values not used; quantities are `Decimal` plus a `MeasurementUnit` reference.
- Enums for stable technical states (e.g., manifest status); configurable reference tables for domain/reference data (waste codes, treatment methods, transition rules).
- Row-Level Security is planned as defense in depth (Phase 9); application scoping is mandatory regardless.

## Initial entity groups (normalized, no duplicated manifest data)

### Identity
`User`, `Credential` (password hash/token version), `Session`, `RefreshToken`, `PasswordResetToken`, `Invitation`, `RoleAssignment` (government roles + scopes), `Permission` (policy matrix configuration).

### Organizations
`Organization` (legalName, registrationIdentifier, type, address, governorate, delegation, contacts, responsible person, approvalStatus), `Establishment` (own address/contacts/activities), `OrganizationMember` (userId + organizationId + enterprise roles[]), `AuthorizedActivity`, `AuthorizationRecord` (type, authority, validFrom/validTo, document).

### Waste classification
`WasteCategory` → `WasteSubcategory` → `WasteCode` (`isDemo`, `code`, `hazardClassificationId`, `properties` JSON), `WasteHazardClassification`, `WasteProperty`, `MeasurementUnit`, `TreatmentMethod`.

### Manifests
`Manifest` (reference, producer org/establishment, wasteCode, description, quantity, unit, packaging, collection date, transporter org, vehicle, destination facility, expected treatment, status, version), `ManifestEvent` (immutable; actorId, organizationId, type, previousStatus, newStatus, metadata JSON, attachments), `ManifestConfirmation` (actor, type, timestamp, metadata; no claim of legal e-signature).

### Collections and transport
`CollectionPlan`, `CollectionAssignment`, `CollectionEvent`, `Incident`, `DriverProfile`, `Vehicle`, `TransportAssignment` (manifestId, driver, vehicle, departure/arrival), `GpsLocation` (assignmentId, lat/lng, recordedAt).

### Treatment
`TreatmentFacility` (organizationId, establishmentId, category, capacity, operatingStatus), `FacilityAuthorizedWaste`, `ReceptionRecord`, `TreatmentOperation` (manifestId, method, quantities, residuals, finalDestination), `TreatmentCertificate`, `FinalDestinationRecord`.

### Documents, notifications, audit, inspection, reporting
`Document` (type, version, objectKey, mimeType, metadata, orgId, manifestId?), `Notification`, `OutboxEvent`, `AuditLog` (append-only), `InspectionReport`, `InspectionFinding`, `CorrectiveAction`, `SuspiciousActivityRule` (configurable), report projection tables.

## Critical constraints

- `Manifest.status` can only be changed by the workflow service inside a transaction with `version` check.
- `ManifestEvent` foreign key to manifest with restrict; no update/delete endpoints.
- Unique `(manifestId, eventType, idempotencyKey)` to prevent duplicate transitions.
- Driver access tables keyed `(driverId, assignmentId)` unique to prevent duplicate assignments.
- All report queries join only records with `isDemo = false` and explicit validation flags; coverage counts returned alongside indicators.

## Seed data policy

Development seed data is explicitly marked `DEMO` in names/descriptions and via `isDemo` flags. It includes example government and regional organizations, a producer/transporter/facility, demo waste categories/codes and manifests covering partial workflows. No seed data is suitable for production statistics.
