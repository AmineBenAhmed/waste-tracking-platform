export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    pageSize: number;
  };
}

export interface PaginationQuery {
  page: number;
  pageSize: number;
}

export interface ApiErrorResponse {
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
  correlationId: string;
}

export interface DataCoverage {
  totalRecords: number;
  validatedRecords: number;
  excludedDemoRecords: number;
  generatedAt: string;
}

export const organizationTypes = [
  'GOVERNMENT',
  'PRODUCER',
  'COLLECTOR',
  'TRANSPORTER',
  'TREATMENT_FACILITY',
  'RECYCLER',
  'DISPOSAL_FACILITY',
  'INTERMEDIARY',
] as const;

export type OrganizationType = (typeof organizationTypes)[number];

export const locales = ['fr', 'en', 'ar'] as const;
export type Locale = (typeof locales)[number];
