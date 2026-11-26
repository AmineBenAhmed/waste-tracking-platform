# Regulatory Assumptions Requiring Tunisian Authority Validation

Nothing in this list is asserted to be a legal requirement. All items are **implementation assumptions** that must be confirmed with the relevant Tunisian authorities (ministry/agency responsible for waste, environment, transport and data protection) before production use.

| ID | Assumption in the design | Why it needs validation | Configurable location |
|---|---|---|---|
| RA-001 | Organizations require an approval status before performing regulated operations | Approval procedure and competent authority are unknown | `Organization.approvalStatus`, regulatory configuration |
| RA-002 | Waste classification is hierarchical (category → subcategory → code) with configurable hazard/properties | Official Tunisian classification/codes were not provided; seeded codes are DEMO only | Waste catalog tables; no hardcoded codes |
| RA-003 | Treatment methods list (recycling, reuse, recovery, incineration, landfill, physical, chemical, biological, other) is a working taxonomy | Legal definitions and allowed destinations may differ | `TreatmentMethod` reference table |
| RA-004 | Manifest state machine and actor permissions correspond to operational workflow | Mandatory documents, actors and confirmation order are unverified | `WorkflowTransition` configuration + domain service |
| RA-005 | Simple authenticated confirmation is acceptable as a non-legally-binding acknowledgement | Electronic-signature law requirements are unknown; UI must not call this a legal signature | `Confirmation`/`SignatureMetadata` with provider abstraction |
| RA-006 | Record retention and archival periods are left to deployment configuration | No verified Tunisian retention rule is assumed | Deployment/config; no delete endpoints for audit events |
| RA-007 | Authorization documents for transporters/facilities have expiry dates and can be reviewed | Expiry/validity rules are unverified | `AuthorizationRecord` model and reminder jobs |
| RA-008 | Regional scoping uses governorate/delegation as geographic dimensions | Administrative divisions and authority boundaries need confirmation | `RegionScope`, organization address fields |
| RA-009 | Quantity units are configurable (kg, t, m³, L, units) | Official reporting units may be prescribed | `MeasurementUnit` reference data |
| RA-010 | Inspectors may create findings and corrective-action requests | Legal powers, report format and escalation procedure need confirmation | Inspection module + configurable finding types |
| RA-011 | National statistics are computed from validated/closed manifests and display coverage | Official statistical methodology and reporting periods unknown | Reporting queries + `dataCoverage` metadata |
| RA-012 | Personal data processing basis, retention and subject rights follow Tunisian data-protection law | Specific obligations need legal review | Privacy policy/config; not implemented as legal advice |
| RA-013 | S3-compatible storage is acceptable for supporting documents | Data localization or sovereignty restrictions may apply | Storage adapter configuration |
| RA-014 | Vehicle/driver registration data needed for transport tracking | Required transport authorizations and driver credentials unknown | Driver/Vehicle models + authorization records |
| RA-015 | Catalog rules are generic, versioned JSON configurations with effective dates | No validated legal rule set was provided; thresholds must not be hardcoded as legal requirements | `CatalogRule` table; `ruleConfig` JSON; version + effective window |

## Rules for contributors

1. Never add an official-looking code, form number or legal citation without a validated source documented here.
2. Demo data must be labeled `DEMO` and excluded from production statistics.
3. If a rule is ambiguous, implement a configurable default and add a row to this table.
