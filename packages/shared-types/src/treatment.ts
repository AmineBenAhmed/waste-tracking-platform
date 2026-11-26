export const treatmentOperationStatuses = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type TreatmentOperationStatus = (typeof treatmentOperationStatuses)[number];

export const facilityOperatingStatuses = ['ACTIVE', 'TEMPORARILY_CLOSED', 'CLOSED'] as const;
export type FacilityOperatingStatus = (typeof facilityOperatingStatuses)[number];

export const treatmentEventTypes = [
  'WasteReceived',
  'PartialReceptionRecorded',
  'TreatmentStarted',
  'TreatmentCompleted',
  'ManifestClosed',
  'WasteRejected',
] as const;
export type TreatmentEventType = (typeof treatmentEventTypes)[number];

export interface TreatmentMethodItem {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  category: string | null;
  isActive: boolean;
  isDemo: boolean;
}

export interface TreatmentFacilityRecord {
  id: string;
  organizationId: string;
  establishmentId: string;
  facilityType: string;
  processingCapacity: string | null;
  capacityUnitCode: string | null;
  operatingStatus: FacilityOperatingStatus;
  isDemo: boolean;
}

export interface ReceptionRecordItem {
  id: string;
  manifestId: string;
  facilityId: string;
  receivedAt: string;
  receivedQuantity: string;
  acceptedQuantity: string;
  rejectedQuantity: string;
  unitCode: string;
  acceptedById: string;
  notes: string | null;
}

export interface TreatmentOperationRecord {
  id: string;
  manifestId: string;
  facilityId: string;
  receptionId: string | null;
  methodId: string;
  treatmentDate: string;
  processedQuantity: string;
  unitCode: string;
  residualQuantity: string | null;
  residualUnitCode: string | null;
  status: TreatmentOperationStatus;
  evidenceDocumentIds: string[];
}

export interface TreatmentCertificateRecord {
  id: string;
  operationId: string;
  certificateNumber: string;
  issuedAt: string;
  issuedById: string;
  documentId: string | null;
  metadata: Record<string, unknown>;
}

export interface FinalDestinationRecordItem {
  id: string;
  operationId: string;
  destinationName: string;
  destinationType: string;
  address: string;
  quantity: string;
  unitCode: string;
  notes: string | null;
}

export interface TreatmentEventRecord {
  id: string;
  manifestId: string;
  manifestReference: string;
  eventType: TreatmentEventType;
  previousStatus: string | null;
  newStatus: string;
  organizationId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}
