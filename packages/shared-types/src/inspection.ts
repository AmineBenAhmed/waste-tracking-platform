export const inspectionStatuses = ['DRAFT', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type InspectionStatus = (typeof inspectionStatuses)[number];

export const findingSeverities = ['INFO', 'MINOR', 'MAJOR', 'CRITICAL'] as const;
export type FindingSeverity = (typeof findingSeverities)[number];

export const findingStatuses = ['OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'CLOSED'] as const;
export type FindingStatus = (typeof findingStatuses)[number];

export const correctiveActionStatuses = ['REQUESTED', 'IN_PROGRESS', 'COMPLETED', 'VERIFIED', 'OVERDUE'] as const;
export type CorrectiveActionStatus = (typeof correctiveActionStatuses)[number];

export interface InspectionReportRecord {
  id: string;
  reference: string;
  inspectorId: string;
  organizationId: string | null;
  manifestId: string | null;
  facilityId: string | null;
  status: InspectionStatus;
  scheduledAt: string | null;
  completedAt: string | null;
  summary: string | null;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InspectionEventRecord {
  id: string;
  entityType: string;
  entityId: string;
  eventType: string;
  previousStatus: string | null;
  newStatus: string | null;
  actorId: string;
  organizationId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface InspectionFindingCategoryRecord {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  description: string | null;
  isDemo: boolean;
}

export interface InspectionFindingRecord {
  id: string;
  reportId: string;
  category: string;
  severity: FindingSeverity;
  description: string;
  ruleReference: string | null;
  status: FindingStatus;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CorrectiveActionRecord {
  id: string;
  findingId: string;
  description: string;
  assignedToId: string | null;
  dueAt: string | null;
  status: CorrectiveActionStatus;
  completedAt: string | null;
  version: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}
