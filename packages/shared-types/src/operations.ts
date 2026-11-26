export const collectionPlanStatuses = [
  'PLANNED',
  'ASSIGNED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;
export type CollectionPlanStatus = (typeof collectionPlanStatuses)[number];

export const collectionAssignmentStatuses = [
  'PLANNED',
  'ASSIGNED',
  'IN_PROGRESS',
  'COLLECTED',
  'CANCELLED',
] as const;
export type CollectionAssignmentStatus = (typeof collectionAssignmentStatuses)[number];

export const transportAssignmentStatuses = [
  'ASSIGNED',
  'DEPARTED',
  'DELIVERED',
  'CANCELLED',
] as const;
export type TransportAssignmentStatus = (typeof transportAssignmentStatuses)[number];

export const driverStatuses = ['ACTIVE', 'SUSPENDED', 'INACTIVE'] as const;
export type DriverStatus = (typeof driverStatuses)[number];

export const vehicleStatuses = ['ACTIVE', 'MAINTENANCE', 'INACTIVE'] as const;
export type VehicleStatus = (typeof vehicleStatuses)[number];

export const collectionEventTypes = [
  'CollectionPlanned',
  'CollectionAssigned',
  'CollectionStarted',
  'WasteCollected',
  'CollectionCancelled',
] as const;
export type CollectionEventType = (typeof collectionEventTypes)[number];

export const transportEventTypes = [
  'TransportAssigned',
  'TransportDeparted',
  'TransportDelivered',
  'TransportCancelled',
] as const;
export type TransportEventType = (typeof transportEventTypes)[number];

export const incidentTypes = [
  'SPILL',
  'ACCIDENT',
  'DELAY',
  'EQUIPMENT_FAILURE',
  'DOCUMENTATION',
  'OTHER',
] as const;
export type IncidentType = (typeof incidentTypes)[number];

export const incidentSeverities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type IncidentSeverity = (typeof incidentSeverities)[number];

export const incidentStatuses = ['OPEN', 'INVESTIGATING', 'RESOLVED', 'CLOSED'] as const;
export type IncidentStatus = (typeof incidentStatuses)[number];

export const collectionActions = ['start', 'complete', 'cancel'] as const;
export type CollectionAction = (typeof collectionActions)[number];

export const transportActions = ['depart', 'deliver', 'cancel'] as const;
export type TransportAction = (typeof transportActions)[number];

export const incidentActions = ['investigate', 'resolve', 'close'] as const;
export type IncidentAction = (typeof incidentActions)[number];

export interface CollectionPlanRecord {
  id: string;
  manifestId: string | null;
  organizationId: string;
  establishmentId: string;
  status: CollectionPlanStatus;
  scheduledAt: string;
  confirmedAt: string | null;
  location: string;
  notes: string | null;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionAssignmentRecord {
  id: string;
  collectionPlanId: string;
  manifestId: string;
  transporterOrganizationId: string;
  driverId: string | null;
  vehicleId: string | null;
  status: CollectionAssignmentStatus;
  scheduledAt: string;
  confirmedAt: string | null;
  quantity: string | null;
  unitCode: string | null;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionEventRecord {
  id: string;
  collectionPlanId: string;
  assignmentId: string | null;
  eventType: CollectionEventType;
  actorId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface DriverRecord {
  id: string;
  userId: string;
  organizationId: string;
  employeeCode: string | null;
  licenseNumber: string | null;
  licenseExpiry: string | null;
  phone: string | null;
  status: DriverStatus;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleRecord {
  id: string;
  organizationId: string;
  registrationNumber: string;
  type: string;
  capacity: string | null;
  capacityUnitCode: string | null;
  authorizationReference: string | null;
  authorizationExpiry: string | null;
  status: VehicleStatus;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TransportAssignmentRecord {
  id: string;
  manifestId: string;
  transporterOrganizationId: string;
  driverId: string;
  vehicleId: string;
  status: TransportAssignmentStatus;
  departureAt: string | null;
  arrivalAt: string | null;
  departureLatitude: string | null;
  departureLongitude: string | null;
  arrivalLatitude: string | null;
  arrivalLongitude: string | null;
  deliveredQuantity: string | null;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TransportEventRecord {
  id: string;
  transportAssignmentId: string;
  eventType: TransportEventType;
  actorId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface GpsLocationRecord {
  id: string;
  transportAssignmentId: string | null;
  collectionAssignmentId: string | null;
  driverId: string;
  latitude: string;
  longitude: string;
  accuracyMeters: string | null;
  recordedAt: string;
  isDemo: boolean;
  createdAt: string;
}

export interface IncidentRecord {
  id: string;
  manifestId: string | null;
  transportAssignmentId: string | null;
  organizationId: string;
  reportedById: string;
  type: IncidentType;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  occurredAt: string;
  resolvedAt: string | null;
  resolutionNotes: string | null;
  metadata: Record<string, unknown>;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}
