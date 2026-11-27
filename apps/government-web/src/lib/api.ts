import {
  assignCollectionFrom,
  authLogin,
  authLogout,
  authMe,
  createApiClient,
  createCatalogRuleFrom,
  createCollectionPlanFrom,
  createDriverFrom,
  createGpsLocationFrom,
  createCorrectiveActionFrom,
  createFindingFrom,
  createIncidentFrom,
  createInspectionFrom,
  createManifestFrom,
  createTransportAssignmentFrom,
  createVehicleFrom,
  createWasteCodeFrom,
  executeCollectionActionFrom,
  executeCorrectiveActionFrom,
  executeFindingActionFrom,
  executeIncidentActionFrom,
  executeInspectionActionFrom,
  executeManifestActionFrom,
  executeTransportActionFrom,
  fetchCatalogRulesFrom,
  fetchCollectionAssignmentsFrom,
  fetchCollectionEventsFrom,
  fetchCollectionPlansFrom,
  fetchDriversFrom,
  fetchEstablishmentsFrom,
  fetchFinalDestinationsFrom,
  fetchGpsLocationsFrom,
  fetchHealthFrom,
  fetchCorrectiveActionsFrom,
  fetchFindingsFrom,
  fetchIncidentsFrom,
  fetchInspectionFindingCategoriesFrom,
  fetchInspectionsFrom,
  fetchManifestEventsFrom,
  fetchReceptionsFrom,
  fetchManifestFrom,
  fetchManifestsFrom,
  fetchOrganizationsFrom,
  fetchReportCoverageFrom,
  fetchReportOverviewFrom,
  exportReportFrom,
  fetchTreatmentCertificatesFrom,
  fetchTreatmentEventsFrom,
  fetchTreatmentFacilitiesFrom,
  fetchTreatmentMethodsFrom,
  fetchTreatmentOperationsFrom,
  fetchTransportAssignmentsFrom,
  fetchTransportEventsFrom,
  fetchVehiclesFrom,
  fetchWasteCodesFrom,
  findCollectionPlanFrom,
  findIncidentFrom,
  findTransportAssignmentFrom,
} from '@wtp/api-client';

export const api = createApiClient(import.meta.env.VITE_API_URL ?? '/api/v1');

export const fetchHealth = () => fetchHealthFrom(api);
export const fetchMe = () => authMe(api);
export const login = (email: string, password: string) => authLogin(api, { email, password });
export const logout = () => authLogout(api);
export const fetchOrganizations = () => fetchOrganizationsFrom(api);
export const fetchWasteCodes = (params: Parameters<typeof fetchWasteCodesFrom>[1] = {}) => fetchWasteCodesFrom(api, params);
export const fetchCatalogRules = (params: Parameters<typeof fetchCatalogRulesFrom>[1] = {}) => fetchCatalogRulesFrom(api, params);
export const createWasteCode = (input: Parameters<typeof createWasteCodeFrom>[1]) => createWasteCodeFrom(api, input);
export const createCatalogRule = (input: Parameters<typeof createCatalogRuleFrom>[1]) => createCatalogRuleFrom(api, input);
export const fetchEstablishments = (organizationId: string) => fetchEstablishmentsFrom(api, organizationId);
export const fetchManifests = (params: Parameters<typeof fetchManifestsFrom>[1] = {}) => fetchManifestsFrom(api, params);
export const fetchManifest = (id: string) => fetchManifestFrom(api, id);
export const fetchManifestEvents = (id: string) => fetchManifestEventsFrom(api, id);
export const createManifest = (
  input: Parameters<typeof createManifestFrom>[1],
  idempotencyKey?: string,
) => createManifestFrom(api, input, idempotencyKey);
export const executeManifestAction = (
  id: string,
  action: string,
  input: Parameters<typeof executeManifestActionFrom>[3],
  idempotencyKey?: string,
) => executeManifestActionFrom(api, id, action, input, idempotencyKey);

export const fetchCollectionPlans = (params: Parameters<typeof fetchCollectionPlansFrom>[1] = {}) => fetchCollectionPlansFrom(api, params);
export const findCollectionPlan = (id: string) => findCollectionPlanFrom(api, id);
export const createCollectionPlan = (
  input: Parameters<typeof createCollectionPlanFrom>[1],
  idempotencyKey?: string,
) => createCollectionPlanFrom(api, input, idempotencyKey);
export const assignCollection = (
  planId: string,
  input: Parameters<typeof assignCollectionFrom>[2],
  idempotencyKey?: string,
) => assignCollectionFrom(api, planId, input, idempotencyKey);
export const executeCollectionAction = (
  id: string,
  action: string,
  input: Parameters<typeof executeCollectionActionFrom>[3],
  idempotencyKey?: string,
) => executeCollectionActionFrom(api, id, action, input, idempotencyKey);
export const fetchCollectionEvents = (id: string) => fetchCollectionEventsFrom(api, id);
export const fetchCollectionAssignments = (params: Parameters<typeof fetchCollectionAssignmentsFrom>[1] = {}) => fetchCollectionAssignmentsFrom(api, params);

export const fetchTransportAssignments = (params: Parameters<typeof fetchTransportAssignmentsFrom>[1] = {}) => fetchTransportAssignmentsFrom(api, params);
export const findTransportAssignment = (id: string) => findTransportAssignmentFrom(api, id);
export const createTransportAssignment = (
  input: Parameters<typeof createTransportAssignmentFrom>[1],
  idempotencyKey?: string,
) => createTransportAssignmentFrom(api, input, idempotencyKey);
export const executeTransportAction = (
  id: string,
  action: string,
  input: Parameters<typeof executeTransportActionFrom>[3],
  idempotencyKey?: string,
) => executeTransportActionFrom(api, id, action, input, idempotencyKey);
export const fetchTransportEvents = (params: Parameters<typeof fetchTransportEventsFrom>[1] = {}) => fetchTransportEventsFrom(api, params);

export const fetchDrivers = (params: Parameters<typeof fetchDriversFrom>[1] = {}) => fetchDriversFrom(api, params);
export const createDriver = (input: Parameters<typeof createDriverFrom>[1]) => createDriverFrom(api, input);
export const fetchVehicles = (params: Parameters<typeof fetchVehiclesFrom>[1] = {}) => fetchVehiclesFrom(api, params);
export const createVehicle = (input: Parameters<typeof createVehicleFrom>[1]) => createVehicleFrom(api, input);
export const fetchGpsLocations = (params: Parameters<typeof fetchGpsLocationsFrom>[1] = {}) => fetchGpsLocationsFrom(api, params);
export const createGpsLocation = (
  input: Parameters<typeof createGpsLocationFrom>[1],
  idempotencyKey?: string,
) => createGpsLocationFrom(api, input, idempotencyKey);

export const fetchIncidents = (params: Parameters<typeof fetchIncidentsFrom>[1] = {}) => fetchIncidentsFrom(api, params);
export const findIncident = (id: string) => findIncidentFrom(api, id);
export const createIncident = (
  input: Parameters<typeof createIncidentFrom>[1],
  idempotencyKey?: string,
) => createIncidentFrom(api, input, idempotencyKey);
export const executeIncidentAction = (
  id: string,
  action: string,
  input: Parameters<typeof executeIncidentActionFrom>[3],
  idempotencyKey?: string,
) => executeIncidentActionFrom(api, id, action, input, idempotencyKey);

export const fetchTreatmentFacilities = (params: Parameters<typeof fetchTreatmentFacilitiesFrom>[1] = {}) => fetchTreatmentFacilitiesFrom(api, params);
export const fetchTreatmentMethods = (params: Parameters<typeof fetchTreatmentMethodsFrom>[1] = {}) => fetchTreatmentMethodsFrom(api, params);
export const fetchReceptions = (params: Parameters<typeof fetchReceptionsFrom>[1] = {}) => fetchReceptionsFrom(api, params);
export const fetchTreatmentOperations = (params: Parameters<typeof fetchTreatmentOperationsFrom>[1] = {}) => fetchTreatmentOperationsFrom(api, params);
export const fetchTreatmentCertificates = (params: Parameters<typeof fetchTreatmentCertificatesFrom>[1] = {}) => fetchTreatmentCertificatesFrom(api, params);
export const fetchFinalDestinations = (params: Parameters<typeof fetchFinalDestinationsFrom>[1] = {}) => fetchFinalDestinationsFrom(api, params);
export const fetchTreatmentEvents = (params: Parameters<typeof fetchTreatmentEventsFrom>[1] = {}) => fetchTreatmentEventsFrom(api, params);

export const fetchReportOverview = (params: Parameters<typeof fetchReportOverviewFrom>[1] = {}) => fetchReportOverviewFrom(api, params);
export const fetchReportCoverage = (params: Parameters<typeof fetchReportCoverageFrom>[1] = {}) => fetchReportCoverageFrom(api, params);
export const exportReport = (params: Parameters<typeof exportReportFrom>[1] = { format: 'csv' }) => exportReportFrom(api, params);

export const fetchInspectionFindingCategories = (
  params: Parameters<typeof fetchInspectionFindingCategoriesFrom>[1] = {},
) => fetchInspectionFindingCategoriesFrom(api, params);
export const fetchInspections = (params: Parameters<typeof fetchInspectionsFrom>[1] = {}) => fetchInspectionsFrom(api, params);
export const createInspection = (
  input: Parameters<typeof createInspectionFrom>[1],
  idempotencyKey?: string,
) => createInspectionFrom(api, input, idempotencyKey);
export const executeInspectionAction = (
  id: string,
  action: string,
  input: Parameters<typeof executeInspectionActionFrom>[3],
  idempotencyKey?: string,
) => executeInspectionActionFrom(api, id, action, input, idempotencyKey);

export const fetchFindings = (params: Parameters<typeof fetchFindingsFrom>[1] = {}) => fetchFindingsFrom(api, params);
export const createFinding = (
  reportId: string,
  input: Parameters<typeof createFindingFrom>[2],
  idempotencyKey?: string,
) => createFindingFrom(api, reportId, input, idempotencyKey);
export const executeFindingAction = (
  id: string,
  action: string,
  input: Parameters<typeof executeFindingActionFrom>[3],
  idempotencyKey?: string,
) => executeFindingActionFrom(api, id, action, input, idempotencyKey);

export const fetchCorrectiveActions = (params: Parameters<typeof fetchCorrectiveActionsFrom>[1] = {}) => fetchCorrectiveActionsFrom(api, params);
export const createCorrectiveAction = (
  findingId: string,
  input: Parameters<typeof createCorrectiveActionFrom>[2],
  idempotencyKey?: string,
) => createCorrectiveActionFrom(api, findingId, input, idempotencyKey);
export const executeCorrectiveAction = (
  id: string,
  action: string,
  input: Parameters<typeof executeCorrectiveActionFrom>[3],
  idempotencyKey?: string,
) => executeCorrectiveActionFrom(api, id, action, input, idempotencyKey);

export type {
  CatalogListResponse,
  CatalogQuery,
  CatalogRuleItem,
  CatalogRuleQuery,
  CollectionAssignmentItem,
  CollectionEventItem,
  CollectionPlanItem,
  CreateCatalogRuleInput,
  CreateCollectionAssignmentInput,
  CreateCorrectiveActionPayload,
  CreateInspectionFindingPayload,
  CreateInspectionReportPayload,
  CreateCollectionPlanInput,
  CreateDriverInput,
  CreateGpsLocationInput,
  CreateIncidentInput,
  CreateManifestInput,
  CreateTransportAssignmentInput,
  CreateVehicleInput,
  CreateWasteCodeInput,
  DriverItem,
  EstablishmentItem,
  GpsLocationItem,
  IncidentItem,
  InspectionActionPayload,
  InspectionList,
  InspectionQuery,
  ManifestEventItem,
  ManifestEventsResponse,
  ManifestItem,
  ManifestListResponse,
  ManifestQuery,
  MeResponse,
  OperationList,
  OperationQuery,
  OrganizationListResponse,
  TransportAssignmentItem,
  TransportEventItem,
  TreatmentQuery,
  TreatmentList,
  VehicleItem,
  WasteCodeItem,
  WorkflowActionInput,
} from '@wtp/api-client';
