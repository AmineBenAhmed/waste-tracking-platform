# Frontend Architecture and Localization

## Applications

| App | Users | Navigation principles |
|---|---|---|
| `apps/enterprise-web` | Producers, collectors, transporters, treatment/recycling facilities, intermediaries | Sidebar changes by permissions and organization type; manifest detail is a linear timeline from creation to closure |
| `apps/government-web` | Platform/government admins, regional authorities, inspectors, regulators, reporting officers | Sections limited by role and geographic scope; suspicious-activity and audit views are role-gated |
| `apps/driver-web` (future PWA) | Drivers | Mobile-first assigned operations only; offline sync with idempotency keys |

Enterprise sections: dashboard, organization profile, establishments, waste declarations, catalog, manifests, collections, transport, treatment, documents, notifications, members, activity history.

Government sections: dashboard, organizations, establishments, users/permissions, catalog, manifests, collections, transport, facilities, treatment operations, inspections, non-compliance, authorizations, documents, notifications, audit logs, reports, regulatory configuration, settings.

## Shared UI package

`packages/ui` exports React components: Button, Input, Select, DatePicker, Table/DataGrid, Filters, Pagination, Dialog, Drawer, StatusBadge, Timeline, charts (Recharts wrappers), Card, Notification, EmptyState, LoadingState, ErrorState. Styling via Tailwind CSS with a shared preset in `packages/config`, dark navy navigation, green/blue/orange/red semantic states, neutral backgrounds, restrained motion.

## State and data flow

- TanStack Query owns server state (typed API client in shared package); Zustand owns UI state (active organization, locale, drawer state).
- React Hook Form + Zod schemas from `packages/shared-validation` validate forms using the same contracts as the API.
- No business rules in the browser; permission checks only tailor UI and must be enforced again by the API.

## Localization

- French (default), English, Arabic (RTL). Locale stored per user, detected from browser with fallback to French.
- Internationalization library is chosen in Phase 1; all labels, validation messages and dates/numbers/measurements format via locale helpers.
- RTL support uses logical CSS properties and a document-level `dir="rtl"`; charts and timelines mirror appropriately.
