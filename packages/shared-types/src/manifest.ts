export const manifestStatuses = [
  'DRAFT',
  'SUBMITTED',
  'PRODUCER_CONFIRMED',
  'TRANSPORTER_ASSIGNED',
  'COLLECTED',
  'IN_TRANSIT',
  'RECEIVED',
  'PARTIALLY_RECEIVED',
  'TREATMENT_IN_PROGRESS',
  'TREATMENT_COMPLETED',
  'CLOSED',
  'REJECTED',
  'CANCELLED',
  'INCIDENT_REPORTED',
  'RETURNED',
] as const;

export type ManifestStatus = (typeof manifestStatuses)[number];

export const manifestEventTypes = [
  'ManifestCreated',
  'ManifestSubmitted',
  'ProducerConfirmed',
  'TransporterAssigned',
  'WasteCollected',
  'TransportDeparted',
  'WasteReceived',
  'PartialReceptionRecorded',
  'TreatmentStarted',
  'TreatmentCompleted',
  'ManifestClosed',
  'WasteRejected',
  'IncidentReported',
  'WasteReturned',
  'ManifestCancelled',
] as const;

export type ManifestEventType = (typeof manifestEventTypes)[number];

export const manifestActions = [
  'create',
  'submit',
  'confirm',
  'assignTransporter',
  'collect',
  'depart',
  'receive',
  'partiallyReceive',
  'startTreatment',
  'completeTreatment',
  'close',
  'reject',
  'reportIncident',
  'return',
  'cancel',
] as const;

export type ManifestAction = (typeof manifestActions)[number];

export interface ManifestEventRecord {
  id: string;
  manifestId: string;
  eventType: ManifestEventType;
  previousStatus: ManifestStatus | null;
  newStatus: ManifestStatus;
  actorId: string;
  organizationId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ManifestRecord {
  id: string;
  reference: string;
  status: ManifestStatus;
  version: number;
  producerOrganizationId: string;
  producerEstablishmentId: string;
  wasteCodeId: string;
  description: string;
  quantity: string;
  unitCode: string;
  packagingInfo: string | null;
  collectionDate: string | null;
  transporterOrganizationId: string | null;
  transporterEstablishmentId: string | null;
  vehicleId: string | null;
  destinationFacilityId: string | null;
  expectedTreatmentMethodId: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ManifestEventsResponse {
  items: ManifestEventRecord[];
  total: number;
}
