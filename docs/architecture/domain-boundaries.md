# Domain Boundaries

Bounded contexts are implemented as NestJS modules. Each module owns its Prisma models, DTOs, policies, services and tests. Other modules may call its application service through a narrow interface, never its repositories.

## Context map

| Context | Owns | Depends on | Publishes |
|---|---|---|---|
| Identity & Access | User, credentials, sessions, refresh tokens, password resets, roles/permissions, invitations, notifications preferences | Audit | Auth events, permission changes |
| Organizations | Organization, Establishment, OrganizationMember, authorized activities, approval status, authorizations | Identity, Audit | Organization events |
| Waste Catalog | Category, Subcategory, WasteCode, hazard classification, properties, treatment methods (configurable) | Audit | Catalog changes |
| Manifests (core) | Manifest, ManifestEvent, confirmations, version/state machine | Catalog, Organizations, Identity, Documents | Manifest lifecycle events |
| Collections | Collection plan, assignment, confirmation, incidents | Manifests, Organizations, Identity | Collection events |
| Transport | Driver profile, Vehicle, TransportAssignment, location pings, incidents, delivery confirmation | Manifests, Organizations, Identity | Transport events |
| Treatment | Facility, reception, treatment operation, residuals, final destination, certificates | Manifests, Catalog, Documents | Treatment events |
| Documents | Document metadata/versions, object storage keys, associations, PDF generation jobs | Organizations, Audit | Document events |
| Notifications | In-app notifications, BullMQ jobs, email delivery adapters | Identity, all event publishers | Delivery status |
| Audit & Compliance | Append-only AuditLog, authentication events, government interventions | Identity | Compliance events |
| Inspection | Inspection report, findings, corrective actions, suspicious-activity rules | Organizations, Manifests, Transport, Treatment, Audit | Inspection events |
| Reporting | Aggregations, data-coverage metadata, CSV/PDF exports | Read-only views of all contexts | Report-generated events |
| Regulatory Configuration | Configurable transition rules, permission matrix, reference settings, validation flags | Audit | Configuration changes |

## Core domain rules

### Manifests
- Aggregate root: `Manifest`. All transitions go through `ManifestWorkflowService`.
- Explicit state machine; transitions are data-driven (`WorkflowTransition` configuration) but validated by domain code and require the actor's permission and organizational relationship.
- Every accepted transition writes exactly one `ManifestEvent` with actor, organization, previous/new status, metadata and optional attachments, and increments the aggregate version atomically.
- Rejected, cancelled, returned, partially received and incident states are first-class states, not ad-hoc flags.
- Corrections never rewrite events: a corrective event is appended.

### Collections and transport
- Collection and transport are separate contexts linked to a manifest, so a manifest can be tracked without requiring either module to own its state.
- Driver access is assignment-based, not role-only: a `DRIVER` must be assigned to the specific operation.

### Treatment
- A treatment operation references the manifest, received/accepted/rejected/processed quantities and a configurable treatment method. Residuals and final destination are recorded separately to avoid duplicating manifest data.

### Reporting
- Reports read projections and must include `dataCoverage` (counts of validated vs. incomplete/unvalidated records, last update time). National figures are never presented as complete without coverage information.

## Anti-corruption rules

- No Prisma model is imported across module boundaries.
- No business rules in React apps; shared validation schemas mirror API contracts only.
- Government and enterprise frontends consume the same API; navigation differences are permission-driven and always re-checked server-side.
- Synchronous domain calls may not use BullMQ; queues are for side effects only.

## Extraction readiness

Each module exposes an application-service interface and emits events with stable names/payloads. Future extraction replaces the local service call with an HTTP/gRPC client and subscribes to the event stream; database tables for the extracted context move with it.
