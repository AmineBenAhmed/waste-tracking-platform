import { z } from 'zod';
import {
  approvalStatuses,
  catalogRuleScopes,
  collectionAssignmentStatuses,
  collectionPlanStatuses,
  correctiveActionStatuses,
  driverStatuses,
  enterpriseRoles,
  facilityOperatingStatuses,
  findingSeverities,
  findingStatuses,
  governmentRoles,
  incidentSeverities,
  incidentStatuses,
  incidentTypes,
  inspectionStatuses,
  locales,
  manifestStatuses,
  memberStatuses,
  organizationTypes,
  transportAssignmentStatuses,
  treatmentEventTypes,
  treatmentOperationStatuses,
  userStatuses,
  vehicleStatuses,
  wasteCodeStatuses,
  type ManifestAction,
} from '@wtp/shared-types';

export const idempotencyKeySchema = z.string().min(8).max(128);

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const booleanQuery = z.preprocess((value) => value === true || value === 'true', z.boolean());

export const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
});

export const createOrganizationSchema = z.object({
  legalName: z.string().min(2).max(200),
  registrationIdentifier: z.string().min(3).max(64),
  type: z.enum(organizationTypes),
  addressLine1: z.string().min(2).max(200),
  city: z.string().min(1).max(100),
  governorate: z.string().min(1).max(100),
  delegation: z.string().min(1).max(100),
  phone: z.string().max(32).optional(),
  email: z.string().email().optional(),
  responsibleName: z.string().min(2).max(150),
});

export const createEstablishmentSchema = z.object({
  name: z.string().min(2).max(200),
  code: z.string().min(1).max(64),
  type: z.string().min(1).max(64),
  addressLine1: z.string().min(2).max(200),
  city: z.string().min(1).max(100),
  governorate: z.string().min(1).max(100),
  delegation: z.string().min(1).max(100),
  phone: z.string().max(32).optional(),
  email: z.string().email().optional(),
  activities: z.array(z.string().min(1)).max(50).default([]),
});

const decimalQuantity = z.string().regex(/^\d+(\.\d{1,4})?$/);

export const createManifestSchema = z.object({
  producerEstablishmentId: z.string().uuid(),
  wasteCodeId: z.string().uuid(),
  description: z.string().min(3).max(2000),
  quantity: decimalQuantity,
  unitCode: z.string().min(1).max(16),
  packagingInfo: z.string().max(500).optional(),
  collectionDate: z.string().datetime().optional(),
  transporterOrganizationId: z.string().uuid().optional(),
  destinationFacilityId: z.string().uuid().optional(),
  expectedTreatmentMethodId: z.string().uuid().optional(),
  supportingDocumentIds: z.array(z.string().uuid()).max(20).default([]),
});

export const workflowActionSchema = z.object({
  version: z.number().int().min(0),
  idempotencyKey: idempotencyKeySchema.optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export type ManifestActionName = Exclude<ManifestAction, 'create'>;

const actionMetadataSchema = z.object({
  reason: z.string().min(3).max(1000).optional(),
  location: z.string().min(1).max(500).optional(),
  documentIds: z.array(z.string().uuid()).max(20).optional(),
  receivedQuantity: decimalQuantity.optional(),
  notes: z.string().max(2000).optional(),
});

export const submitManifestActionSchema = workflowActionSchema;
export const confirmManifestActionSchema = workflowActionSchema;
export const assignTransporterActionSchema = workflowActionSchema.extend({
  metadata: actionMetadataSchema
    .extend({
      transporterOrganizationId: z.string().uuid().optional(),
      transporterEstablishmentId: z.string().uuid().optional(),
      vehicleId: z.string().uuid().optional(),
    })
    .default({}),
});
export const collectManifestActionSchema = workflowActionSchema.extend({
  metadata: actionMetadataSchema.default({}),
});
export const departManifestActionSchema = collectManifestActionSchema;
const receptionMetadataSchema = actionMetadataSchema.extend({
  receivedQuantity: decimalQuantity,
  acceptedQuantity: decimalQuantity,
  rejectedQuantity: decimalQuantity.default('0'),
  unitCode: z.string().min(1).max(16).optional(),
});
const treatmentStartMetadataSchema = actionMetadataSchema.extend({
  methodId: z.string().uuid().optional(),
  treatmentDate: z.string().datetime().optional(),
});
const treatmentCompletionMetadataSchema = actionMetadataSchema.extend({
  processedQuantity: decimalQuantity,
  residualQuantity: decimalQuantity.optional(),
  residualUnitCode: z.string().min(1).max(16).optional(),
  destinationName: z.string().min(2).max(200),
  destinationType: z.string().min(2).max(100),
  address: z.string().min(2).max(500),
  destinationQuantity: decimalQuantity.optional(),
  destinationUnitCode: z.string().min(1).max(16).optional(),
  certificateNumber: z.string().min(3).max(64).optional(),
});
export const receiveManifestActionSchema = workflowActionSchema.extend({
  metadata: receptionMetadataSchema,
});
export const partiallyReceiveManifestActionSchema = receiveManifestActionSchema;
export const startTreatmentManifestActionSchema = workflowActionSchema.extend({
  metadata: treatmentStartMetadataSchema.default({}),
});
export const completeTreatmentManifestActionSchema = workflowActionSchema.extend({
  metadata: treatmentCompletionMetadataSchema,
});
export const closeManifestActionSchema = workflowActionSchema.extend({
  metadata: actionMetadataSchema.default({}),
});
export const rejectManifestActionSchema = collectManifestActionSchema;
export const reportIncidentManifestActionSchema = collectManifestActionSchema;
export const returnManifestActionSchema = collectManifestActionSchema;
export const cancelManifestActionSchema = collectManifestActionSchema;

export const manifestActionSchemas: Record<ManifestActionName, z.ZodTypeAny> = {
  submit: submitManifestActionSchema,
  confirm: confirmManifestActionSchema,
  assignTransporter: assignTransporterActionSchema,
  collect: collectManifestActionSchema,
  depart: departManifestActionSchema,
  receive: receiveManifestActionSchema,
  partiallyReceive: partiallyReceiveManifestActionSchema,
  startTreatment: startTreatmentManifestActionSchema,
  completeTreatment: completeTreatmentManifestActionSchema,
  close: closeManifestActionSchema,
  reject: rejectManifestActionSchema,
  reportIncident: reportIncidentManifestActionSchema,
  return: returnManifestActionSchema,
  cancel: cancelManifestActionSchema,
};

export const manifestFilterSchema = paginationSchema.extend({
  status: z.enum(manifestStatuses).optional(),
  organizationId: z.string().uuid().optional(),
  wasteCodeId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sort: z.string().max(64).optional(),
  includeDemo: booleanQuery.default(false),
});

export const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  phone: z.string().max(32).optional(),
  locale: z.enum(locales),
});

export const passwordSchema = z
  .string()
  .min(12)
  .max(128)
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/\d/, 'Password must contain a digit');

export const registerSchema = z.object({
  email: z.string().email().max(254),
  password: passwordSchema,
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  phone: z.string().max(32).optional(),
  locale: z.enum(locales).default('fr'),
});

export const organizationFilterSchema = paginationSchema.extend({
  status: z.enum(approvalStatuses).optional(),
  type: z.enum(organizationTypes).optional(),
  search: z.string().max(120).optional(),
});

export const invitationAcceptSchema = z.object({
  token: z.string().min(32).max(256),
  password: passwordSchema.optional(),
});

export const passwordResetRequestSchema = z.object({ email: z.string().email().max(254) });

export const passwordResetConfirmSchema = z.object({
  token: z.string().min(32).max(256),
  password: passwordSchema,
});

export const inviteMemberSchema = z.object({
  email: z.string().email().max(254),
  roles: z.array(z.enum(enterpriseRoles)).min(1).max(9),
});

export const updateMemberSchema = z.object({
  roles: z.array(z.enum(enterpriseRoles)).min(1).max(9).optional(),
  status: z.enum(memberStatuses).optional(),
});

export const updateOrganizationSchema = createOrganizationSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const organizationDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']),
  reason: z.string().max(500).optional(),
});

export const updateEstablishmentSchema = createEstablishmentSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const governmentRoleAssignmentSchema = z.object({
  role: z.enum(governmentRoles),
  nationalAccess: z.boolean().default(false),
  scopes: z
    .array(
      z.object({
        governorate: z.string().min(1).max(100),
        delegation: z.string().max(100).optional(),
      }),
    )
    .max(50)
    .default([]),
});

export const updateUserSchema = z.object({
  status: z.enum(userStatuses).optional(),
});

const catalogCode = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]+$/, 'Code may only contain letters, digits, dot, underscore, colon or hyphen');
const catalogName = z.string().trim().min(1).max(200);
const catalogDescription = z.string().trim().max(1000);
const catalogBooleanQuery = booleanQuery;

function hasValidEffectiveWindow(value: { effectiveFrom: string; effectiveTo?: string | null }): boolean {
  return !value.effectiveTo || new Date(value.effectiveTo) > new Date(value.effectiveFrom);
}

export const catalogFilterSchema = paginationSchema.extend({
  search: z.string().trim().max(120).optional(),
  includeDemo: catalogBooleanQuery.default(false),
});

export const wasteCodeFilterSchema = catalogFilterSchema.extend({
  status: z.enum(wasteCodeStatuses).optional(),
  subcategoryId: z.string().uuid().optional(),
  hazardClassificationId: z.string().uuid().optional(),
});

export const catalogRuleFilterSchema = catalogFilterSchema.extend({
  code: catalogCode.optional(),
  scope: z.enum(catalogRuleScopes).optional(),
  targetId: z.string().uuid().optional(),
  active: catalogBooleanQuery.optional(),
});

export const createWasteCategorySchema = z.object({
  code: catalogCode,
  nameFr: catalogName,
  nameEn: catalogName,
  nameAr: catalogName,
  parentId: z.string().uuid().optional(),
  isDemo: z.boolean().default(false),
});

export const updateWasteCategorySchema = createWasteCategorySchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const createWasteSubcategorySchema = z.object({
  categoryId: z.string().uuid(),
  code: catalogCode,
  nameFr: catalogName,
  nameEn: catalogName,
  nameAr: catalogName,
  isDemo: z.boolean().default(false),
});

export const updateWasteSubcategorySchema = createWasteSubcategorySchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const createWasteHazardClassificationSchema = z.object({
  code: catalogCode,
  labelFr: catalogName,
  labelEn: catalogName,
  labelAr: catalogName,
  description: catalogDescription.optional(),
  isDemo: z.boolean().default(false),
});

export const updateWasteHazardClassificationSchema = createWasteHazardClassificationSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const createWastePropertySchema = z.object({
  code: catalogCode,
  labelFr: catalogName,
  labelEn: catalogName,
  labelAr: catalogName,
  description: catalogDescription.optional(),
});

export const updateWastePropertySchema = createWastePropertySchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const createMeasurementUnitSchema = z.object({
  code: z.string().trim().min(1).max(16).regex(/^[A-Za-z0-9._:/-]+$/),
  labelFr: catalogName,
  labelEn: catalogName,
  labelAr: catalogName,
  dimension: z.string().trim().min(1).max(64),
  precision: z.number().int().min(0).max(6).default(2),
});

export const updateMeasurementUnitSchema = createMeasurementUnitSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const createTreatmentMethodSchema = z.object({
  code: catalogCode,
  nameFr: catalogName,
  nameEn: catalogName,
  nameAr: catalogName,
  category: z.string().trim().min(1).max(100),
  subcategoryId: z.string().uuid().optional(),
  isActive: z.boolean().default(true),
  isDemo: z.boolean().default(false),
});

export const updateTreatmentMethodSchema = createTreatmentMethodSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

const createWasteCodeBaseSchema = z.object({
  subcategoryId: z.string().uuid().optional(),
  hazardClassificationId: z.string().uuid().optional(),
  code: catalogCode,
  nameFr: catalogName,
  nameEn: catalogName,
  nameAr: catalogName,
  description: catalogDescription.optional(),
  status: z.enum(wasteCodeStatuses).default('DRAFT'),
  isDemo: z.boolean().default(true),
  source: z.string().trim().min(2).max(64).default('DEMO'),
  propertyIds: z.array(z.string().uuid()).max(50).default([]),
});

export const createWasteCodeSchema = createWasteCodeBaseSchema.refine(
  (value) => value.isDemo || value.source !== 'DEMO',
  {
    message: 'Non-demo waste codes require an explicit source',
    path: ['source'],
  },
);

export const updateWasteCodeSchema = createWasteCodeBaseSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field is required' },
);

export const createCatalogRuleSchema = z
  .object({
    code: catalogCode,
    nameFr: catalogName,
    nameEn: catalogName,
    nameAr: catalogName,
    description: catalogDescription.optional(),
    scope: z.enum(catalogRuleScopes),
    targetId: z.string().uuid().optional(),
    ruleConfig: z.record(z.string(), z.unknown()).refine((value) => Object.keys(value).length > 0, {
      message: 'At least one rule setting is required',
    }),
    effectiveFrom: z.string().datetime(),
    effectiveTo: z.string().datetime().optional(),
    isActive: z.boolean().default(true),
    isDemo: z.boolean().default(true),
    source: z.string().trim().min(2).max(64).default('DEMO'),
  })
  .refine((value) => hasValidEffectiveWindow(value), { message: 'effectiveTo must be after effectiveFrom', path: ['effectiveTo'] })
  .refine((value) => value.isDemo || value.source !== 'DEMO', {
    message: 'Non-demo rules require an explicit source',
    path: ['source'],
  });

export const createCatalogRuleVersionSchema = z
  .object({
    ruleConfig: z.record(z.string(), z.unknown()).refine((value) => Object.keys(value).length > 0, {
      message: 'At least one rule setting is required',
    }),
    effectiveFrom: z.string().datetime(),
    effectiveTo: z.string().datetime().optional(),
    nameFr: catalogName.optional(),
    nameEn: catalogName.optional(),
    nameAr: catalogName.optional(),
    description: catalogDescription.optional(),
    isActive: z.boolean().default(true),
  })
  .refine((value) => hasValidEffectiveWindow(value), { message: 'effectiveTo must be after effectiveFrom', path: ['effectiveTo'] });

export const updateCatalogRuleSchema = z
  .object({
    isActive: z.boolean().optional(),
    effectiveTo: z.string().datetime().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' });

const operationalActionSchema = z.object({
  version: z.number().int().min(0),
  idempotencyKey: idempotencyKeySchema.optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

const operationalMetadataSchema = z.object({
  reason: z.string().min(3).max(1000).optional(),
  location: z.string().min(1).max(500).optional(),
  notes: z.string().max(2000).optional(),
  documentIds: z.array(z.string().uuid()).max(20).optional(),
});

const latitudeSchema = z.number().min(-90).max(90);
const longitudeSchema = z.number().min(-180).max(180);

export const createCollectionPlanSchema = z.object({
  manifestId: z.string().uuid().optional(),
  establishmentId: z.string().uuid(),
  scheduledAt: z.string().datetime(),
  location: z.string().min(1).max(500),
  notes: z.string().max(2000).optional(),
  idempotencyKey: idempotencyKeySchema.optional(),
});

export const createCollectionAssignmentSchema = z.object({
  transporterOrganizationId: z.string().uuid(),
  driverId: z.string().uuid().optional(),
  vehicleId: z.string().uuid().optional(),
  scheduledAt: z.string().datetime(),
  quantity: decimalQuantity.optional(),
  unitCode: z.string().min(1).max(16).optional(),
  idempotencyKey: idempotencyKeySchema.optional(),
});

export const collectionActionSchemas: Record<string, z.ZodTypeAny> = {
  start: operationalActionSchema.extend({ metadata: operationalMetadataSchema.default({}) }),
  complete: operationalActionSchema.extend({ metadata: operationalMetadataSchema.default({}) }),
  cancel: operationalActionSchema.extend({
    metadata: operationalMetadataSchema.extend({ reason: z.string().min(3).max(1000) }).default({ reason: 'Annulation' }),
  }),
};

export const collectionPlanFilterSchema = paginationSchema.extend({
  status: z.enum(collectionPlanStatuses).optional(),
  organizationId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sort: z.enum(['scheduledAt:desc', 'scheduledAt:asc']).default('scheduledAt:desc'),
  includeDemo: booleanQuery.default(false),
});

export const collectionAssignmentFilterSchema = paginationSchema.extend({
  status: z.enum(collectionAssignmentStatuses).optional(),
  transporterOrganizationId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
  collectionPlanId: z.string().uuid().optional(),
  includeDemo: booleanQuery.default(false),
});

export const createTransportAssignmentSchema = z.object({
  manifestId: z.string().uuid(),
  driverId: z.string().uuid(),
  vehicleId: z.string().uuid(),
});

export const transportActionSchemas = {
  depart: operationalActionSchema.extend({
    metadata: operationalMetadataSchema
      .extend({
        latitude: latitudeSchema.optional(),
        longitude: longitudeSchema.optional(),
      })
      .default({}),
  }),
  deliver: operationalActionSchema.extend({
    metadata: operationalMetadataSchema
      .extend({
        deliveredQuantity: decimalQuantity.optional(),
        latitude: latitudeSchema.optional(),
        longitude: longitudeSchema.optional(),
      })
      .default({}),
  }),
  cancel: operationalActionSchema.extend({
    metadata: operationalMetadataSchema.extend({ reason: z.string().min(3).max(1000) }).default({ reason: 'Annulation' }),
  }),
} satisfies Record<string, z.ZodTypeAny>;

export const transportAssignmentFilterSchema = paginationSchema.extend({
  status: z.enum(transportAssignmentStatuses).optional(),
  transporterOrganizationId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
  manifestId: z.string().uuid().optional(),
  includeDemo: booleanQuery.default(false),
});

export const transportEventFilterSchema = paginationSchema.extend({
  transportAssignmentId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  includeDemo: booleanQuery.default(false),
});

export const createDriverSchema = z.object({
  userId: z.string().uuid(),
  employeeCode: z.string().min(1).max(64).optional(),
  licenseNumber: z.string().min(1).max(64).optional(),
  licenseExpiry: z.string().datetime().optional(),
  phone: z.string().max(32).optional(),
});

export const driverFilterSchema = paginationSchema.extend({
  organizationId: z.string().uuid().optional(),
  status: z.enum(driverStatuses).optional(),
  includeDemo: booleanQuery.default(false),
});

export const createVehicleSchema = z.object({
  registrationNumber: z.string().min(2).max(64),
  type: z.string().min(1).max(64),
  capacity: decimalQuantity.optional(),
  capacityUnitCode: z.string().min(1).max(16).optional(),
  authorizationReference: z.string().min(1).max(128).optional(),
  authorizationExpiry: z.string().datetime().optional(),
});

export const vehicleFilterSchema = paginationSchema.extend({
  organizationId: z.string().uuid().optional(),
  status: z.enum(vehicleStatuses).optional(),
  includeDemo: booleanQuery.default(false),
});

export const createGpsLocationSchema = z
  .object({
    transportAssignmentId: z.string().uuid().optional(),
    collectionAssignmentId: z.string().uuid().optional(),
    driverId: z.string().uuid(),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    accuracyMeters: z.number().min(0).max(100000).optional(),
    recordedAt: z.string().datetime(),
    idempotencyKey: idempotencyKeySchema.optional(),
  })
  .refine((value) => Boolean(value.transportAssignmentId) !== Boolean(value.collectionAssignmentId), {
    message: 'Exactly one assignment id is required',
  });

export const gpsLocationFilterSchema = paginationSchema.extend({
  transportAssignmentId: z.string().uuid().optional(),
  collectionAssignmentId: z.string().uuid().optional(),
  driverId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  includeDemo: booleanQuery.default(false),
});

export const createIncidentSchema = z
  .object({
    manifestId: z.string().uuid().optional(),
    transportAssignmentId: z.string().uuid().optional(),
    type: z.enum(incidentTypes),
    description: z.string().min(3).max(2000),
    severity: z.enum(incidentSeverities),
    occurredAt: z.string().datetime(),
    metadata: z.record(z.string(), z.unknown()).default({}),
  })
  .refine((value) => Boolean(value.manifestId) || Boolean(value.transportAssignmentId), {
    message: 'An incident must reference a manifest or transport assignment',
  });

export const incidentFilterSchema = paginationSchema.extend({
  status: z.enum(incidentStatuses).optional(),
  severity: z.enum(incidentSeverities).optional(),
  type: z.enum(incidentTypes).optional(),
  manifestId: z.string().uuid().optional(),
  transportAssignmentId: z.string().uuid().optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  sort: z.enum(['occurredAt:desc', 'occurredAt:asc']).default('occurredAt:desc'),
  includeDemo: booleanQuery.default(false),
});

export const incidentActionSchemas: Record<string, z.ZodTypeAny> = {
  investigate: operationalActionSchema.extend({ metadata: operationalMetadataSchema.default({}) }),
  resolve: operationalActionSchema.extend({
    metadata: operationalMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Résolu' }),
  }),
  close: operationalActionSchema.extend({
    metadata: operationalMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Clôturé' }),
  }),
};

export const treatmentFacilityFilterSchema = paginationSchema.extend({
  organizationId: z.string().uuid().optional(),
  operatingStatus: z.enum(facilityOperatingStatuses).optional(),
  includeDemo: booleanQuery.default(false),
});

export const receptionFilterSchema = paginationSchema.extend({
  facilityId: z.string().uuid().optional(),
  manifestId: z.string().uuid().optional(),
  includeDemo: booleanQuery.default(false),
});

export const treatmentOperationFilterSchema = paginationSchema.extend({
  facilityId: z.string().uuid().optional(),
  manifestId: z.string().uuid().optional(),
  status: z.enum(treatmentOperationStatuses).optional(),
  includeDemo: booleanQuery.default(false),
});

export const treatmentCertificateFilterSchema = paginationSchema.extend({
  operationId: z.string().uuid().optional(),
  includeDemo: booleanQuery.default(false),
});

export const finalDestinationFilterSchema = paginationSchema.extend({
  operationId: z.string().uuid().optional(),
  includeDemo: booleanQuery.default(false),
});

export const treatmentEventFilterSchema = paginationSchema.extend({
  manifestId: z.string().uuid().optional(),
  eventType: z.enum(treatmentEventTypes).optional(),
  sort: z.enum(['createdAt:desc', 'createdAt:asc']).default('createdAt:desc'),
  includeDemo: booleanQuery.default(false),
});

const inspectionActionMetadataSchema = z.object({
  notes: z.string().min(3).max(2000).optional(),
});

export const createInspectionReportSchema = z
  .object({
    organizationId: z.string().uuid().optional(),
    manifestId: z.string().uuid().optional(),
    facilityId: z.string().uuid().optional(),
    scheduledAt: z.string().datetime().optional(),
    summary: z.string().min(3).max(4000).optional(),
    metadata: inspectionActionMetadataSchema.default({}),
  })
  .refine(
    (value) => Boolean(value.organizationId) || Boolean(value.manifestId) || Boolean(value.facilityId),
    { message: 'An inspection must reference an organization, manifest, or facility' },
  );

export const inspectionFilterSchema = paginationSchema.extend({
  organizationId: z.string().uuid().optional(),
  manifestId: z.string().uuid().optional(),
  facilityId: z.string().uuid().optional(),
  status: z.enum(inspectionStatuses).optional(),
  sort: z.enum(['createdAt:desc', 'createdAt:asc']).default('createdAt:desc'),
  includeDemo: booleanQuery.default(false),
});

export const inspectionFindingCategoryFilterSchema = z.object({
  includeDemo: booleanQuery.default(false),
});

export const createInspectionFindingSchema = z.object({
  category: z.string().regex(/^[A-Z][A-Z0-9_]{1,99}$/),
  severity: z.enum(findingSeverities),
  description: z.string().min(3).max(4000),
  ruleReference: z.string().min(1).max(200).optional(),
  metadata: inspectionActionMetadataSchema.default({}),
});

export const inspectionFindingFilterSchema = paginationSchema.extend({
  reportId: z.string().uuid().optional(),
  severity: z.enum(findingSeverities).optional(),
  status: z.enum(findingStatuses).optional(),
  includeDemo: booleanQuery.default(false),
});

const inspectionActionSchema = z.object({
  version: z.number().int().min(0),
  metadata: inspectionActionMetadataSchema.default({}),
});

export const inspectionActionSchemas: Record<string, z.ZodTypeAny> = {
  schedule: inspectionActionSchema,
  start: inspectionActionSchema,
  complete: inspectionActionSchema.extend({
    metadata: inspectionActionMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Action recorded' }),
  }),
  cancel: inspectionActionSchema.extend({
    metadata: inspectionActionMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Action recorded' }),
  }),
};

export const findingActionSchemas: Record<string, z.ZodTypeAny> = {
  acknowledge: inspectionActionSchema,
  resolve: inspectionActionSchema.extend({
    metadata: inspectionActionMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Action recorded' }),
  }),
  close: inspectionActionSchema.extend({
    metadata: inspectionActionMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Action recorded' }),
  }),
  reopen: inspectionActionSchema.extend({
    metadata: inspectionActionMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Action recorded' }),
  }),
};

export const createCorrectiveActionSchema = z.object({
  description: z.string().min(3).max(4000),
  assignedToId: z.string().uuid().optional(),
  dueAt: z.string().datetime().optional(),
  metadata: inspectionActionMetadataSchema.default({}),
});

export const correctiveActionFilterSchema = paginationSchema.extend({
  findingId: z.string().uuid().optional(),
  status: z.enum(correctiveActionStatuses).optional(),
  includeDemo: booleanQuery.default(false),
});

export const correctiveActionActionSchemas: Record<string, z.ZodTypeAny> = {
  start: inspectionActionSchema,
  complete: inspectionActionSchema.extend({
    metadata: inspectionActionMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Action recorded' }),
  }),
  verify: inspectionActionSchema.extend({
    metadata: inspectionActionMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Action recorded' }),
  }),
  reopen: inspectionActionSchema.extend({
    metadata: inspectionActionMetadataSchema.extend({ notes: z.string().min(3).max(2000) }).default({ notes: 'Action recorded' }),
  }),
};

export const inspectionEventFilterSchema = paginationSchema.extend({
  reportId: z.string().uuid(),
  entityType: z.enum([
    'inspection',
    'inspection-create',
    'finding',
    'finding-create',
    'corrective-action',
    'corrective-action-create',
  ]).optional(),
  sort: z.enum(['createdAt:desc', 'createdAt:asc']).default('createdAt:desc'),
  includeDemo: booleanQuery.default(false),
});

const reportFilterBaseSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  governorate: z.string().min(2).max(120).optional(),
  delegation: z.string().min(2).max(120).optional(),
  includeDemo: booleanQuery.default(false),
});

const validateReportDates = (value: { from?: string; to?: string }) =>
  !value.from || !value.to || new Date(value.from) <= new Date(value.to);

export const reportFilterSchema = reportFilterBaseSchema.refine(validateReportDates, {
  message: 'from must be before to',
});

export const reportExportSchema = reportFilterBaseSchema
  .extend({ format: z.enum(['csv', 'json']).default('csv') })
  .refine(validateReportDates, { message: 'from must be before to' });

export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type CreateEstablishmentInput = z.infer<typeof createEstablishmentSchema>;
export type CreateManifestInput = z.infer<typeof createManifestSchema>;
export type ManifestFilterInput = z.infer<typeof manifestFilterSchema>;
export type WorkflowActionInput = z.infer<typeof workflowActionSchema>;
export type ManifestActionInput = WorkflowActionInput;
export type RegisterInput = z.infer<typeof registerSchema>;
export type PasswordResetConfirmInput = z.infer<typeof passwordResetConfirmSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type OrganizationDecisionInput = z.infer<typeof organizationDecisionSchema>;
export type UpdateEstablishmentInput = z.infer<typeof updateEstablishmentSchema>;
export type GovernmentRoleAssignmentInput = z.infer<typeof governmentRoleAssignmentSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type OrganizationFilterInput = z.infer<typeof organizationFilterSchema>;
export type InvitationAcceptInput = z.infer<typeof invitationAcceptSchema>;
export type CatalogFilterInput = z.infer<typeof catalogFilterSchema>;
export type WasteCodeFilterInput = z.infer<typeof wasteCodeFilterSchema>;
export type CatalogRuleFilterInput = z.infer<typeof catalogRuleFilterSchema>;
export type CreateWasteCategoryInput = z.infer<typeof createWasteCategorySchema>;
export type UpdateWasteCategoryInput = z.infer<typeof updateWasteCategorySchema>;
export type CreateWasteSubcategoryInput = z.infer<typeof createWasteSubcategorySchema>;
export type UpdateWasteSubcategoryInput = z.infer<typeof updateWasteSubcategorySchema>;
export type CreateWasteHazardClassificationInput = z.infer<typeof createWasteHazardClassificationSchema>;
export type UpdateWasteHazardClassificationInput = z.infer<typeof updateWasteHazardClassificationSchema>;
export type CreateWastePropertyInput = z.infer<typeof createWastePropertySchema>;
export type UpdateWastePropertyInput = z.infer<typeof updateWastePropertySchema>;
export type CreateMeasurementUnitInput = z.infer<typeof createMeasurementUnitSchema>;
export type UpdateMeasurementUnitInput = z.infer<typeof updateMeasurementUnitSchema>;
export type CreateTreatmentMethodInput = z.infer<typeof createTreatmentMethodSchema>;
export type UpdateTreatmentMethodInput = z.infer<typeof updateTreatmentMethodSchema>;
export type CreateWasteCodeInput = z.infer<typeof createWasteCodeSchema>;
export type UpdateWasteCodeInput = z.infer<typeof updateWasteCodeSchema>;
export type CreateCatalogRuleInput = z.infer<typeof createCatalogRuleSchema>;
export type CreateCatalogRuleVersionInput = z.infer<typeof createCatalogRuleVersionSchema>;
export type UpdateCatalogRuleInput = z.infer<typeof updateCatalogRuleSchema>;
export type CreateCollectionPlanInput = z.infer<typeof createCollectionPlanSchema>;
export type CreateCollectionAssignmentInput = z.infer<typeof createCollectionAssignmentSchema>;
export type CollectionPlanFilterInput = z.infer<typeof collectionPlanFilterSchema>;
export type CollectionAssignmentFilterInput = z.infer<typeof collectionAssignmentFilterSchema>;
export type OperationalActionInput = z.infer<typeof operationalActionSchema>;
export type CreateTransportAssignmentInput = z.infer<typeof createTransportAssignmentSchema>;
export type TransportAssignmentFilterInput = z.infer<typeof transportAssignmentFilterSchema>;
export type TransportEventFilterInput = z.infer<typeof transportEventFilterSchema>;
export type CreateDriverInput = z.infer<typeof createDriverSchema>;
export type DriverFilterInput = z.infer<typeof driverFilterSchema>;
export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type VehicleFilterInput = z.infer<typeof vehicleFilterSchema>;
export type CreateGpsLocationInput = z.infer<typeof createGpsLocationSchema>;
export type GpsLocationFilterInput = z.infer<typeof gpsLocationFilterSchema>;
export type CreateIncidentInput = z.infer<typeof createIncidentSchema>;
export type IncidentFilterInput = z.infer<typeof incidentFilterSchema>;
export type TreatmentFacilityFilterInput = z.infer<typeof treatmentFacilityFilterSchema>;
export type ReceptionFilterInput = z.infer<typeof receptionFilterSchema>;
export type TreatmentOperationFilterInput = z.infer<typeof treatmentOperationFilterSchema>;
export type TreatmentCertificateFilterInput = z.infer<typeof treatmentCertificateFilterSchema>;
export type FinalDestinationFilterInput = z.infer<typeof finalDestinationFilterSchema>;
export type TreatmentEventFilterInput = z.infer<typeof treatmentEventFilterSchema>;
export type CreateInspectionReportInput = z.infer<typeof createInspectionReportSchema>;
export type InspectionFilterInput = z.infer<typeof inspectionFilterSchema>;
export type CreateInspectionFindingInput = z.infer<typeof createInspectionFindingSchema>;
export type InspectionFindingFilterInput = z.infer<typeof inspectionFindingFilterSchema>;
export type InspectionFindingCategoryFilterInput = z.infer<typeof inspectionFindingCategoryFilterSchema>;
export type InspectionActionInput = z.infer<typeof inspectionActionSchema>;
export type CreateCorrectiveActionInput = z.infer<typeof createCorrectiveActionSchema>;
export type CorrectiveActionFilterInput = z.infer<typeof correctiveActionFilterSchema>;
export type InspectionEventFilterInput = z.infer<typeof inspectionEventFilterSchema>;
export type ReportFilterInput = z.infer<typeof reportFilterSchema>;
export type ReportExportInput = z.infer<typeof reportExportSchema>;
