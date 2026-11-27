import type { DataCoverage } from './api';

export type ReportScope = 'NATIONAL' | 'REGIONAL' | 'ORGANIZATION';

export interface CountByKey {
  key: string;
  count: number;
}

export interface QuantityByUnit {
  unitCode: string;
  quantity: number;
}

export interface ReportCoverage extends DataCoverage {
  scope: ReportScope;
  includeDemo: boolean;
  demoRecords: number;
}

export interface DashboardOverview {
  generatedAt: string;
  scope: ReportScope;
  includeDemo: boolean;
  totals: {
    organizations: number;
    manifests: number;
    closedManifests: number;
    collectionPlans: number;
    collectionAssignments: number;
    transportAssignments: number;
    incidents: number;
    inspections: number;
    openFindings: number;
    verifiedActions: number;
    treatmentCertificates: number;
  };
  manifestsByStatus: CountByKey[];
  wasteByCode: CountByKey[];
  quantitiesByUnit: QuantityByUnit[];
  inspectionsByStatus: CountByKey[];
  findingsBySeverity: CountByKey[];
  coverage: ReportCoverage;
}

export interface ReportExportRow {
  reference: string;
  createdAt: string;
  status: string;
  wasteCode: string;
  quantity: number;
  unitCode: string;
  producerOrganization: string;
  governorate: string;
  delegation: string | null;
  isDemo: boolean;
}

export interface ReportExportResult {
  generatedAt: string;
  scope: ReportScope;
  includeDemo: boolean;
  truncated: boolean;
  rows: ReportExportRow[];
}
