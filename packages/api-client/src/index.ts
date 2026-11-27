import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type {
  CollectionAssignmentRecord,
  CollectionEventRecord,
  CollectionPlanRecord,
  CorrectiveActionRecord,
  DriverRecord,
  EnterpriseRole,
  FinalDestinationRecordItem,
  GovernmentRole,
  GpsLocationRecord,
  IncidentRecord,
  InspectionEventRecord,
  InspectionFindingCategoryRecord,
  InspectionFindingRecord,
  InspectionReportRecord,
  ManifestEventType,
  ManifestStatus,
  DashboardOverview,
  Permission,
  ReceptionRecordItem,
  ReportCoverage,
  ReportExportResult,
  TransportAssignmentRecord,
  TransportEventRecord,
  TreatmentCertificateRecord,
  TreatmentEventRecord,
  TreatmentFacilityRecord,
  TreatmentMethodItem,
  TreatmentOperationRecord,
  VehicleRecord,
} from '@wtp/shared-types';

export interface HealthResponse {
  status: string;
  database: string;
  redis: string;
  timestamp: string;
}

export interface AuthTokens {
  accessToken: string;
  tokenType: string;
  refreshExpiresAt: string;
}

export interface AuthUserResponse {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  locale: string;
}

export interface MembershipResponse {
  organizationId: string;
  roles: EnterpriseRole[];
  status: string;
}

export interface GovernmentRoleResponse {
  role: GovernmentRole;
  nationalAccess: boolean;
  scopes: Array<{ governorate: string; delegation: string | null }>;
}

export interface MeResponse {
  user: AuthUserResponse;
  memberships: MembershipResponse[];
  governmentRoles: GovernmentRoleResponse[];
  activeOrganizationId: string | null;
  permissions: Permission[];
  nationalAccess: boolean;
}

export interface OrganizationSummary {
  id: string;
  legalName: string;
  registrationIdentifier: string;
  type: string;
  city: string;
  governorate: string;
  delegation: string;
  approvalStatus: string;
}

export interface OrganizationListResponse {
  items: OrganizationSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CatalogListResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface WasteCodeItem {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  status: string;
  isDemo: boolean;
  source: string;
  subcategoryId: string | null;
}

export interface CatalogRuleItem {
  id: string;
  code: string;
  version: number;
  nameFr: string;
  scope: string;
  targetId: string | null;
  ruleConfig: Record<string, unknown>;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  isDemo: boolean;
  source: string;
}

export interface CatalogQuery {
  search?: string;
  includeDemo?: boolean;
  page?: number;
  pageSize?: number;
}

export interface CatalogRuleQuery extends CatalogQuery {
  code?: string;
  active?: boolean;
}

export interface CreateWasteCodeInput {
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  isDemo: boolean;
  source: string;
}

export interface CreateCatalogRuleInput {
  code: string;
  nameFr: string;
  nameEn: string;
  nameAr: string;
  scope: string;
  ruleConfig: Record<string, unknown>;
  effectiveFrom: string;
  isDemo: boolean;
  source: string;
}

export interface ManifestItem {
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

export interface ManifestEventItem {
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

export interface ManifestListResponse {
  items: ManifestItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ManifestEventsResponse {
  items: ManifestEventItem[];
  total: number;
}

export interface ManifestQuery {
  status?: ManifestStatus;
  organizationId?: string;
  wasteCodeId?: string;
  from?: string;
  to?: string;
  sort?: string;
  includeDemo?: boolean;
  page?: number;
  pageSize?: number;
}

export interface CreateManifestInput {
  producerEstablishmentId: string;
  wasteCodeId: string;
  description: string;
  quantity: string;
  unitCode: string;
  packagingInfo?: string;
  collectionDate?: string;
  transporterOrganizationId?: string;
  destinationFacilityId?: string;
  expectedTreatmentMethodId?: string;
  supportingDocumentIds?: string[];
}

export interface WorkflowActionInput {
  version: number;
  idempotencyKey?: string;
  metadata: Record<string, unknown>;
}

export interface EstablishmentItem {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  type: string;
  city: string;
  governorate: string;
  delegation: string;
}

let accessToken: string | null = null;

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

export function createApiClient(baseURL = '/api/v1'): AxiosInstance {
  const api = axios.create({
    baseURL,
    timeout: 15000,
    withCredentials: true,
    headers: { 'Content-Type': 'application/json' },
  });
  let refreshPromise: Promise<void> | null = null;

  api.interceptors.request.use((config) => {
    if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
    return config;
  });

  api.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      const original = error instanceof axios.AxiosError ? (error.config as RetriableConfig | undefined) : undefined;
      if (!original || original._retry || original.url?.includes('/auth/refresh')) throw error;
      if (!axios.isAxiosError(error) || error.response?.status !== 401) throw error;

      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api
            .post<AuthTokens>('/auth/refresh')
            .then((response) => {
              setAccessToken(response.data.accessToken);
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        await refreshPromise;
        return api(original);
      } catch {
        setAccessToken(null);
        throw error;
      }
    },
  );

  return api;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export async function authLogin(
  api: AxiosInstance,
  input: { email: string; password: string },
): Promise<AuthTokens> {
  const response = await api.post<AuthTokens>('/auth/login', input);
  setAccessToken(response.data.accessToken);
  return response.data;
}

export async function authLogout(api: AxiosInstance): Promise<void> {
  try {
    if (getAccessToken()) await api.post('/auth/logout');
  } finally {
    setAccessToken(null);
  }
}

export async function authMe(api: AxiosInstance): Promise<MeResponse> {
  const response = await api.get<MeResponse>('/auth/me');
  return response.data;
}

export async function fetchHealthFrom(api: AxiosInstance): Promise<HealthResponse> {
  const response = await api.get<HealthResponse>('/health');
  return response.data;
}

export async function fetchOrganizationsFrom(api: AxiosInstance): Promise<OrganizationListResponse> {
  const response = await api.get<OrganizationListResponse>('/organizations');
  return response.data;
}

export async function fetchWasteCodesFrom(
  api: AxiosInstance,
  params: CatalogQuery = {},
): Promise<CatalogListResponse<WasteCodeItem>> {
  const response = await api.get<CatalogListResponse<WasteCodeItem>>('/catalog/waste-codes', { params });
  return response.data;
}

export async function fetchCatalogRulesFrom(
  api: AxiosInstance,
  params: CatalogRuleQuery = {},
): Promise<CatalogListResponse<CatalogRuleItem>> {
  const response = await api.get<CatalogListResponse<CatalogRuleItem>>('/catalog/rules', { params });
  return response.data;
}

export async function createWasteCodeFrom(api: AxiosInstance, input: CreateWasteCodeInput): Promise<WasteCodeItem> {
  const response = await api.post<WasteCodeItem>('/catalog/waste-codes', input);
  return response.data;
}

export async function createCatalogRuleFrom(api: AxiosInstance, input: CreateCatalogRuleInput): Promise<CatalogRuleItem> {
  const response = await api.post<CatalogRuleItem>('/catalog/rules', input);
  return response.data;
}

export async function fetchEstablishmentsFrom(
  api: AxiosInstance,
  organizationId: string,
): Promise<CatalogListResponse<EstablishmentItem>> {
  const response = await api.get<CatalogListResponse<EstablishmentItem>>(
    `/organizations/${organizationId}/establishments`,
    { params: { pageSize: 100 } },
  );
  return response.data;
}

export async function fetchManifestsFrom(
  api: AxiosInstance,
  params: ManifestQuery = {},
): Promise<ManifestListResponse> {
  const response = await api.get<ManifestListResponse>('/manifests', { params });
  return response.data;
}

export async function fetchManifestFrom(api: AxiosInstance, id: string): Promise<ManifestItem> {
  const response = await api.get<ManifestItem>(`/manifests/${id}`);
  return response.data;
}

export async function fetchManifestEventsFrom(
  api: AxiosInstance,
  id: string,
): Promise<ManifestEventsResponse> {
  const response = await api.get<ManifestEventsResponse>(`/manifests/${id}/events`);
  return response.data;
}

export async function createManifestFrom(
  api: AxiosInstance,
  input: CreateManifestInput,
  idempotencyKey?: string,
): Promise<ManifestItem> {
  const response = await api.post<ManifestItem>('/manifests', input, {
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
  return response.data;
}

export async function executeManifestActionFrom(
  api: AxiosInstance,
  id: string,
  action: string,
  input: WorkflowActionInput,
  idempotencyKey?: string,
): Promise<ManifestItem> {
  const response = await api.post<ManifestItem>(`/manifests/${id}/${action}`, input, {
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
  return response.data;
}

export interface OperationList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type CollectionPlanItem = CollectionPlanRecord;
export type CollectionAssignmentItem = CollectionAssignmentRecord;
export type CollectionEventItem = CollectionEventRecord;
export type TransportAssignmentItem = TransportAssignmentRecord;
export type TransportEventItem = TransportEventRecord;
export type DriverItem = DriverRecord;
export type VehicleItem = VehicleRecord;
export type GpsLocationItem = GpsLocationRecord;
export type IncidentItem = IncidentRecord;
export type OperationalActionInput = WorkflowActionInput;

export interface OperationQuery {
  page?: number;
  pageSize?: number;
  status?: string;
  organizationId?: string;
  includeDemo?: boolean;
  from?: string;
  to?: string;
  sort?: string;
  transporterOrganizationId?: string;
  driverId?: string;
  collectionPlanId?: string;
  manifestId?: string;
  transportAssignmentId?: string;
  collectionAssignmentId?: string;
  severity?: string;
  type?: string;
}

export interface CreateCollectionPlanInput {
  manifestId?: string;
  establishmentId: string;
  scheduledAt: string;
  location: string;
  notes?: string;
}

export interface CreateCollectionAssignmentInput {
  transporterOrganizationId: string;
  driverId?: string;
  vehicleId?: string;
  scheduledAt: string;
  quantity?: string;
  unitCode?: string;
}

export interface CreateTransportAssignmentInput {
  manifestId: string;
  driverId: string;
  vehicleId: string;
}

export interface CreateDriverInput {
  userId: string;
  employeeCode?: string;
  licenseNumber?: string;
  licenseExpiry?: string;
  phone?: string;
}

export interface CreateVehicleInput {
  registrationNumber: string;
  type: string;
  capacity?: string;
  capacityUnitCode?: string;
  authorizationReference?: string;
  authorizationExpiry?: string;
}

export interface CreateGpsLocationInput {
  transportAssignmentId?: string;
  collectionAssignmentId?: string;
  driverId: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  recordedAt: string;
  idempotencyKey?: string;
}

export interface CreateIncidentInput {
  manifestId?: string;
  transportAssignmentId?: string;
  type: string;
  description: string;
  severity: string;
  occurredAt: string;
  metadata?: Record<string, unknown>;
}

function idempotencyHeaders(key?: string) {
  return key ? { 'Idempotency-Key': key } : undefined;
}

export async function fetchCollectionPlansFrom(api: AxiosInstance, params: OperationQuery = {}): Promise<OperationList<CollectionPlanItem>> {
  const response = await api.get<OperationList<CollectionPlanItem>>('/collections/plans', { params });
  return response.data;
}

export async function findCollectionPlanFrom(api: AxiosInstance, id: string): Promise<CollectionPlanItem> {
  const response = await api.get<CollectionPlanItem>(`/collections/plans/${id}`);
  return response.data;
}

export async function createCollectionPlanFrom(
  api: AxiosInstance,
  input: CreateCollectionPlanInput,
  idempotencyKey?: string,
): Promise<CollectionPlanItem> {
  const response = await api.post<CollectionPlanItem>('/collections/plans', input, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function assignCollectionFrom(
  api: AxiosInstance,
  planId: string,
  input: CreateCollectionAssignmentInput,
  idempotencyKey?: string,
): Promise<CollectionAssignmentItem> {
  const response = await api.post<CollectionAssignmentItem>(`/collections/plans/${planId}/assignments`, input, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function executeCollectionActionFrom(
  api: AxiosInstance,
  planId: string,
  action: string,
  input: OperationalActionInput,
  idempotencyKey?: string,
): Promise<CollectionPlanItem> {
  const response = await api.post<CollectionPlanItem>(`/collections/plans/${planId}/${action}`, input, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function fetchCollectionEventsFrom(api: AxiosInstance, planId: string) {
  const response = await api.get<{ items: CollectionEventItem[]; total: number }>(`/collections/plans/${planId}/events`);
  return response.data;
}

export async function fetchCollectionAssignmentsFrom(api: AxiosInstance, params: OperationQuery = {}): Promise<OperationList<CollectionAssignmentItem>> {
  const response = await api.get<OperationList<CollectionAssignmentItem>>('/collections/assignments', { params });
  return response.data;
}

export async function fetchTransportAssignmentsFrom(api: AxiosInstance, params: OperationQuery = {}): Promise<OperationList<TransportAssignmentItem>> {
  const response = await api.get<OperationList<TransportAssignmentItem>>('/transport/assignments', { params });
  return response.data;
}

export async function findTransportAssignmentFrom(api: AxiosInstance, id: string): Promise<TransportAssignmentItem> {
  const response = await api.get<TransportAssignmentItem>(`/transport/assignments/${id}`);
  return response.data;
}

export async function createTransportAssignmentFrom(
  api: AxiosInstance,
  input: CreateTransportAssignmentInput,
  idempotencyKey?: string,
): Promise<TransportAssignmentItem> {
  const response = await api.post<TransportAssignmentItem>('/transport/assignments', input, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function executeTransportActionFrom(
  api: AxiosInstance,
  assignmentId: string,
  action: string,
  input: OperationalActionInput,
  idempotencyKey?: string,
): Promise<TransportAssignmentItem> {
  const response = await api.post<TransportAssignmentItem>(`/transport/assignments/${assignmentId}/${action}`, input, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function fetchTransportEventsFrom(api: AxiosInstance, params: OperationQuery = {}): Promise<OperationList<TransportEventItem>> {
  const response = await api.get<OperationList<TransportEventItem>>('/transport/events', { params });
  return response.data;
}

export async function fetchDriversFrom(api: AxiosInstance, params: OperationQuery = {}): Promise<OperationList<DriverItem>> {
  const response = await api.get<OperationList<DriverItem>>('/drivers', { params });
  return response.data;
}

export async function createDriverFrom(api: AxiosInstance, input: CreateDriverInput): Promise<DriverItem> {
  const response = await api.post<DriverItem>('/drivers', input);
  return response.data;
}

export async function fetchVehiclesFrom(api: AxiosInstance, params: OperationQuery = {}): Promise<OperationList<VehicleItem>> {
  const response = await api.get<OperationList<VehicleItem>>('/vehicles', { params });
  return response.data;
}

export async function createVehicleFrom(api: AxiosInstance, input: CreateVehicleInput): Promise<VehicleItem> {
  const response = await api.post<VehicleItem>('/vehicles', input);
  return response.data;
}

export async function fetchGpsLocationsFrom(api: AxiosInstance, params: OperationQuery = {}): Promise<OperationList<GpsLocationItem>> {
  const response = await api.get<OperationList<GpsLocationItem>>('/gps/locations', { params });
  return response.data;
}

export async function createGpsLocationFrom(
  api: AxiosInstance,
  input: CreateGpsLocationInput,
  idempotencyKey?: string,
): Promise<GpsLocationItem> {
  const response = await api.post<GpsLocationItem>('/gps/locations', input, {
    headers: idempotencyHeaders(idempotencyKey ?? input.idempotencyKey),
  });
  return response.data;
}

export async function fetchIncidentsFrom(api: AxiosInstance, params: OperationQuery = {}): Promise<OperationList<IncidentItem>> {
  const response = await api.get<OperationList<IncidentItem>>('/incidents', { params });
  return response.data;
}

export async function findIncidentFrom(api: AxiosInstance, id: string): Promise<IncidentItem> {
  const response = await api.get<IncidentItem>(`/incidents/${id}`);
  return response.data;
}

export async function createIncidentFrom(
  api: AxiosInstance,
  input: CreateIncidentInput,
  idempotencyKey?: string,
): Promise<IncidentItem> {
  const response = await api.post<IncidentItem>('/incidents', input, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function executeIncidentActionFrom(
  api: AxiosInstance,
  incidentId: string,
  action: string,
  input: OperationalActionInput,
  idempotencyKey?: string,
): Promise<IncidentItem> {
  const response = await api.post<IncidentItem>(`/incidents/${incidentId}/${action}`, input, {
    headers: idempotencyHeaders(idempotencyKey ?? input.idempotencyKey),
  });
  return response.data;
}

export interface TreatmentQuery extends Record<string, unknown> {
  page?: number;
  pageSize?: number;
  includeDemo?: boolean;
}

export interface TreatmentList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export async function fetchTreatmentMethodsFrom(api: AxiosInstance, params: TreatmentQuery = {}): Promise<CatalogListResponse<TreatmentMethodItem>> {
  const response = await api.get<CatalogListResponse<TreatmentMethodItem>>('/catalog/treatment-methods', { params });
  return response.data;
}

export async function fetchTreatmentFacilitiesFrom(api: AxiosInstance, params: TreatmentQuery = {}): Promise<TreatmentList<TreatmentFacilityRecord>> {
  const response = await api.get<TreatmentList<TreatmentFacilityRecord>>('/treatment/facilities', { params });
  return response.data;
}

export async function fetchReceptionsFrom(api: AxiosInstance, params: TreatmentQuery = {}): Promise<TreatmentList<ReceptionRecordItem>> {
  const response = await api.get<TreatmentList<ReceptionRecordItem>>('/treatment/receptions', { params });
  return response.data;
}

export async function fetchTreatmentOperationsFrom(api: AxiosInstance, params: TreatmentQuery = {}): Promise<TreatmentList<TreatmentOperationRecord>> {
  const response = await api.get<TreatmentList<TreatmentOperationRecord>>('/treatment/operations', { params });
  return response.data;
}

export async function fetchTreatmentCertificatesFrom(api: AxiosInstance, params: TreatmentQuery = {}): Promise<TreatmentList<TreatmentCertificateRecord>> {
  const response = await api.get<TreatmentList<TreatmentCertificateRecord>>('/treatment/certificates', { params });
  return response.data;
}

export async function fetchFinalDestinationsFrom(api: AxiosInstance, params: TreatmentQuery = {}): Promise<TreatmentList<FinalDestinationRecordItem>> {
  const response = await api.get<TreatmentList<FinalDestinationRecordItem>>('/treatment/destinations', { params });
  return response.data;
}

export async function fetchTreatmentEventsFrom(api: AxiosInstance, params: TreatmentQuery = {}): Promise<TreatmentList<TreatmentEventRecord>> {
  const response = await api.get<TreatmentList<TreatmentEventRecord>>('/treatment/events', { params });
  return response.data;
}

export interface InspectionQuery extends Record<string, unknown> {
  page?: number;
  pageSize?: number;
  includeDemo?: boolean;
  organizationId?: string;
  manifestId?: string;
  facilityId?: string;
  findingId?: string;
  entityType?: string;
  status?: string;
  severity?: string;
  reportId?: string;
  sort?: 'createdAt:desc' | 'createdAt:asc';
}

export interface InspectionList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateInspectionReportPayload {
  organizationId?: string;
  manifestId?: string;
  facilityId?: string;
  scheduledAt?: string;
  summary?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateInspectionFindingPayload {
  category: string;
  severity: string;
  description: string;
  ruleReference?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateCorrectiveActionPayload {
  description: string;
  assignedToId?: string;
  dueAt?: string;
  metadata?: Record<string, unknown>;
}

export interface InspectionActionPayload {
  version: number;
  metadata?: Record<string, unknown>;
}

export interface InspectionFindingCategoryList {
  items: InspectionFindingCategoryRecord[];
  total: number;
}

export async function fetchInspectionFindingCategoriesFrom(
  api: AxiosInstance,
  params: { includeDemo?: boolean } = {},
): Promise<InspectionFindingCategoryList> {
  const response = await api.get<InspectionFindingCategoryList>('/inspection-finding-categories', { params });
  return response.data;
}

export async function fetchInspectionsFrom(api: AxiosInstance, params: InspectionQuery = {}): Promise<InspectionList<InspectionReportRecord>> {
  const response = await api.get<InspectionList<InspectionReportRecord>>('/inspections', { params });
  return response.data;
}

export async function findInspectionFrom(api: AxiosInstance, id: string): Promise<InspectionReportRecord> {
  const response = await api.get<InspectionReportRecord>(`/inspections/${id}`);
  return response.data;
}

export async function createInspectionFrom(
  api: AxiosInstance,
  payload: CreateInspectionReportPayload,
  idempotencyKey?: string,
): Promise<InspectionReportRecord> {
  const response = await api.post<InspectionReportRecord>('/inspections', payload, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function executeInspectionActionFrom(
  api: AxiosInstance,
  id: string,
  action: string,
  payload: InspectionActionPayload,
  idempotencyKey?: string,
): Promise<InspectionReportRecord> {
  const response = await api.post<InspectionReportRecord>(`/inspections/${id}/${action}`, payload, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function fetchFindingsFrom(api: AxiosInstance, params: InspectionQuery = {}): Promise<InspectionList<InspectionFindingRecord>> {
  const response = await api.get<InspectionList<InspectionFindingRecord>>('/findings', { params });
  return response.data;
}

export async function createFindingFrom(
  api: AxiosInstance,
  reportId: string,
  payload: CreateInspectionFindingPayload,
  idempotencyKey?: string,
): Promise<InspectionFindingRecord> {
  const response = await api.post<InspectionFindingRecord>(`/inspections/${reportId}/findings`, payload, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function executeFindingActionFrom(
  api: AxiosInstance,
  id: string,
  action: string,
  payload: InspectionActionPayload,
  idempotencyKey?: string,
): Promise<InspectionFindingRecord> {
  const response = await api.post<InspectionFindingRecord>(`/findings/${id}/${action}`, payload, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function fetchCorrectiveActionsFrom(
  api: AxiosInstance,
  params: InspectionQuery = {},
): Promise<InspectionList<CorrectiveActionRecord>> {
  const response = await api.get<InspectionList<CorrectiveActionRecord>>('/corrective-actions', { params });
  return response.data;
}

export async function createCorrectiveActionFrom(
  api: AxiosInstance,
  findingId: string,
  payload: CreateCorrectiveActionPayload,
  idempotencyKey?: string,
): Promise<CorrectiveActionRecord> {
  const response = await api.post<CorrectiveActionRecord>(`/findings/${findingId}/corrective-actions`, payload, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export async function fetchInspectionEventsFrom(
  api: AxiosInstance,
  params: InspectionQuery & { reportId: string },
): Promise<InspectionList<InspectionEventRecord>> {
  const response = await api.get<InspectionList<InspectionEventRecord>>('/inspection-events', { params });
  return response.data;
}

export async function executeCorrectiveActionFrom(
  api: AxiosInstance,
  id: string,
  action: string,
  payload: InspectionActionPayload,
  idempotencyKey?: string,
): Promise<CorrectiveActionRecord> {
  const response = await api.post<CorrectiveActionRecord>(`/corrective-actions/${id}/${action}`, payload, {
    headers: idempotencyHeaders(idempotencyKey),
  });
  return response.data;
}

export interface ReportQuery {
  from?: string;
  to?: string;
  governorate?: string;
  delegation?: string;
  includeDemo?: boolean;
}

export async function fetchReportOverviewFrom(api: AxiosInstance, params: ReportQuery = {}): Promise<DashboardOverview> {
  const response = await api.get<DashboardOverview>('/reports/overview', { params });
  return response.data;
}

export async function fetchReportCoverageFrom(api: AxiosInstance, params: ReportQuery = {}): Promise<ReportCoverage> {
  const response = await api.get<ReportCoverage>('/reports/coverage', { params });
  return response.data;
}

export interface ReportCsvExport {
  content: string;
  truncated: boolean;
}

export async function exportReportFrom(
  api: AxiosInstance,
  params: ReportQuery & { format: 'csv' } = { format: 'csv' },
): Promise<ReportCsvExport> {
  const response = await api.get<string>('/reports/export', { params, responseType: 'text' });
  return {
    content: response.data,
    truncated: response.headers?.['x-report-truncated'] === 'true',
  };
}

export async function exportReportJsonFrom(api: AxiosInstance, params: ReportQuery = {}): Promise<ReportExportResult> {
  const response = await api.get<ReportExportResult>('/reports/export', { params: { ...params, format: 'json' } });
  return response.data;
}
