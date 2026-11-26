# Manifest State Machine

## States

Happy path:

```
DRAFT → SUBMITTED → PRODUCER_CONFIRMED → TRANSPORTER_ASSIGNED → COLLECTED
      → IN_TRANSIT → RECEIVED → TREATMENT_IN_PROGRESS → TREATMENT_COMPLETED → CLOSED
```

Exceptional states: `REJECTED`, `CANCELLED`, `INCIDENT_REPORTED`, `RETURNED`, `PARTIALLY_RECEIVED`.

## Transition rules

Transitions are stored in configurable `WorkflowTransition` records (fromStatus, toStatus, requiredPermission, requiredRelationship, eventType). The domain service validates the configuration and the actor before applying a transition. No endpoint may set `status` directly.

| Action | From | To | Actor | Event |
|---|---|---|---|---|
| create | — | DRAFT | producer member | ManifestCreated |
| submit | DRAFT | SUBMITTED | producer member | ManifestSubmitted |
| confirm | SUBMITTED | PRODUCER_CONFIRMED | producer member | ProducerConfirmed |
| assignTransporter | PRODUCER_CONFIRMED | TRANSPORTER_ASSIGNED | producer/admin member | TransporterAssigned |
| collect | TRANSPORTER_ASSIGNED | COLLECTED | assigned transport member/driver | WasteCollected |
| depart | COLLECTED | IN_TRANSIT | assigned transport member/driver | TransportDeparted |
| receive | IN_TRANSIT / COLLECTED | RECEIVED | facility member | WasteReceived |
| partiallyReceive | IN_TRANSIT / COLLECTED | PARTIALLY_RECEIVED | facility member | PartialReceptionRecorded |
| startTreatment | RECEIVED / PARTIALLY_RECEIVED | TREATMENT_IN_PROGRESS | facility member | TreatmentStarted |
| completeTreatment | TREATMENT_IN_PROGRESS | TREATMENT_COMPLETED | facility member | TreatmentCompleted |
| close | TREATMENT_COMPLETED | CLOSED | facility/government member | ManifestClosed |
| reject | IN_TRANSIT / RECEIVED | REJECTED | facility/government member | WasteRejected |
| reportIncident | collected/transit states | INCIDENT_REPORTED | assigned actor/inspector | IncidentReported |
| return | REJECTED / INCIDENT_REPORTED | RETURNED | transport member | WasteReturned |
| cancel | DRAFT / SUBMITTED | CANCELLED | producer/admin member | ManifestCancelled |

Additional transitions may be added by authorized government configuration, but destructive combinations (e.g., CLOSED → DRAFT) are prohibited by domain invariants until an explicit correction workflow is implemented.

## Integrity requirements

- Transaction includes: version check, manifest update, event insert, outbox insert.
- Repeated request with the same idempotency key returns the original result without creating a second event.
- Stale `version` or illegal transition yields 409/422 with the current status returned.
- Event metadata records quantities, locations, documents and actor context; events are immutable.
