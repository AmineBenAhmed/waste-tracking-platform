import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assignTransporterActionSchema,
  createCatalogRuleSchema,
  createGpsLocationSchema,
  createCorrectiveActionSchema,
  createIncidentSchema,
  createInspectionFindingSchema,
  createInspectionReportSchema,
  createManifestSchema,
  createWasteCodeSchema,
  correctiveActionActionSchemas,
  findingActionSchemas,
  incidentFilterSchema,
  inspectionFilterSchema,
  manifestFilterSchema,
  paginationSchema,
  reportExportSchema,
  reportFilterSchema,
  transportActionSchemas,
  workflowActionSchema,
} from './index';

test('pagination rejects pageSize above the API maximum', () => {
  assert.equal(paginationSchema.safeParse({ pageSize: 101 }).success, false);
});

test('manifest quantity must be a positive decimal string', () => {
  assert.equal(createManifestSchema.safeParse({ quantity: 'abc' }).success, false);
});

test('workflow actions require a version and validate action metadata', () => {
  assert.equal(workflowActionSchema.safeParse({ version: 1 }).success, true);
  assert.equal(workflowActionSchema.safeParse({}).success, false);
  assert.equal(
    assignTransporterActionSchema.safeParse({
      version: 2,
      metadata: { transporterOrganizationId: '0e7d0d25-2e8e-4d0a-9b05-9d3cb61b8660' },
    }).success,
    true,
  );
  assert.equal(
    assignTransporterActionSchema.safeParse({
      version: 2,
      metadata: { transporterOrganizationId: 'not-a-uuid' },
    }).success,
    false,
  );
});

test('manifest filters hide demo records by default', () => {
  assert.equal(manifestFilterSchema.parse({}).includeDemo, false);
  assert.equal(manifestFilterSchema.parse({ includeDemo: 'true' }).includeDemo, true);
});

test('non-demo waste codes require an explicit source', () => {
  const base = {
    code: 'TEST-001',
    nameFr: 'Test',
    nameEn: 'Test',
    nameAr: 'اختبار',
    isDemo: false,
  };
  assert.equal(createWasteCodeSchema.safeParse(base).success, false);
  assert.equal(createWasteCodeSchema.safeParse({ ...base, source: 'TEST_AUTHORITY' }).success, true);
});

test('catalog rules reject an effective window that ends before it starts', () => {
  const result = createCatalogRuleSchema.safeParse({
    code: 'RULE-001',
    nameFr: 'Règle',
    nameEn: 'Rule',
    nameAr: 'قاعدة',
    scope: 'GLOBAL',
    ruleConfig: { maxQuantityKg: 1000 },
    effectiveFrom: '2026-01-02T00:00:00.000Z',
    effectiveTo: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(result.success, false);
});

test('operational actions require a version and transport metadata is typed', () => {
  assert.equal(transportActionSchemas.depart.safeParse({ version: 1 }).success, true);
  assert.equal(
    transportActionSchemas.deliver.safeParse({
      version: 1,
      metadata: { deliveredQuantity: '2.5000', latitude: 36.8, longitude: 10.2 },
    }).success,
    true,
  );
  assert.equal(
    transportActionSchemas.depart.safeParse({ version: 1, metadata: { latitude: 200 } }).success,
    false,
  );
});

test('GPS pings require exactly one assignment', () => {
  const base = {
    driverId: '0e7d0d25-2e8e-4d0a-9b05-9d3cb61b8660',
    latitude: 36.8,
    longitude: 10.2,
    recordedAt: '2026-01-01T00:00:00.000Z',
  };
  assert.equal(createGpsLocationSchema.safeParse(base).success, false);
  assert.equal(createGpsLocationSchema.safeParse({ ...base, transportAssignmentId: '5a5f0d25-2e8e-4d0a-9b05-9d3cb61b8660' }).success, true);
  assert.equal(
    createGpsLocationSchema.safeParse({
      ...base,
      transportAssignmentId: '5a5f0d25-2e8e-4d0a-9b05-9d3cb61b8660',
      collectionAssignmentId: '6a5f0d25-2e8e-4d0a-9b05-9d3cb61b8660',
    }).success,
    false,
  );
});

test('incidents require a linked record and hide demo records by default', () => {
  const manifestId = '0e7d0d25-2e8e-4d0a-9b05-9d3cb61b8660';
  const base = { type: 'SPILL', description: 'Spill at site', severity: 'HIGH', occurredAt: '2026-01-01T00:00:00.000Z' };
  assert.equal(createIncidentSchema.safeParse(base).success, false);
  assert.equal(createIncidentSchema.safeParse({ ...base, manifestId }).success, true);
  assert.equal(incidentFilterSchema.parse({}).includeDemo, false);
});

test('inspections require a target and hide demo records by default', () => {
  const organizationId = '0e7d0d25-2e8e-4d0a-9b05-9d3cb61b8660';
  assert.equal(createInspectionReportSchema.safeParse({ summary: 'Site review' }).success, false);
  assert.equal(createInspectionReportSchema.safeParse({ organizationId, summary: 'Site review' }).success, true);
  assert.equal(inspectionFilterSchema.parse({}).includeDemo, false);
});

test('inspection actions require versions and corrective action metadata defaults', () => {
  assert.equal(findingActionSchemas.acknowledge!.safeParse({ version: 1 }).success, true);
  assert.equal(findingActionSchemas.resolve!.safeParse({}).success, false);
  assert.equal(correctiveActionActionSchemas.verify!.safeParse({ version: 1 }).success, true);
  assert.equal(
    createInspectionFindingSchema.safeParse({ category: 'DOCUMENTATION', severity: 'MINOR', description: 'Missing attachment' }).success,
    true,
  );
  assert.equal(createCorrectiveActionSchema.safeParse({ description: 'Upload attachment' }).success, true);
});

test('report filters exclude demo by default and validate date ranges', () => {
  assert.equal(reportFilterSchema.parse({}).includeDemo, false);
  assert.equal(reportExportSchema.parse({ format: 'csv' }).format, 'csv');
  assert.equal(
    reportFilterSchema.safeParse({ from: '2026-03-02T00:00:00.000Z', to: '2026-03-01T00:00:00.000Z' }).success,
    false,
  );
});
