import assert from 'node:assert/strict';
import test from 'node:test';
import { enterpriseRolePermissions, governmentRolePermissions } from './roles';

test('every enterprise role can read manifests', () => {
  for (const rolePermissions of Object.values(enterpriseRolePermissions)) {
    assert.ok(rolePermissions.includes('manifest:read'));
  }
});

test('government roles never grant system management except super admin', () => {
  for (const [role, rolePermissions] of Object.entries(governmentRolePermissions)) {
    assert.equal(rolePermissions.includes('system:manage'), role === 'SUPER_ADMIN');
  }
});

test('workflow actors have the permissions required by seeded transitions', () => {
  assert.ok(enterpriseRolePermissions.PRODUCER.includes('manifest:assign-transporter'));
  assert.ok(enterpriseRolePermissions.PRODUCER.includes('manifest:cancel'));
  assert.ok(enterpriseRolePermissions.TRANSPORTER.includes('manifest:collect'));
  assert.ok(enterpriseRolePermissions.DRIVER.includes('manifest:collect'));
  assert.ok(enterpriseRolePermissions.TREATMENT_OPERATOR.includes('manifest:reject'));
  assert.ok(governmentRolePermissions.INSPECTOR.includes('manifest:incident'));
  assert.ok(governmentRolePermissions.REGIONAL_ADMIN.includes('manifest:close'));
});

test('operational actors have collection, transport and incident permissions', () => {
  assert.ok(enterpriseRolePermissions.COLLECTOR.includes('collection:manage'));
  assert.ok(enterpriseRolePermissions.TRANSPORTER.includes('transport:manage'));
  assert.ok(enterpriseRolePermissions.TRANSPORTER.includes('driver:manage'));
  assert.ok(enterpriseRolePermissions.DRIVER.includes('incident:manage'));
  assert.ok(governmentRolePermissions.INSPECTOR.includes('incident:manage'));
});

test('inspections are manageable by inspectors and regional admins only', () => {
  assert.ok(governmentRolePermissions.INSPECTOR.includes('inspection:read'));
  assert.ok(governmentRolePermissions.INSPECTOR.includes('inspection:manage'));
  assert.ok(governmentRolePermissions.REGIONAL_ADMIN.includes('inspection:manage'));
  assert.ok(governmentRolePermissions.REGULATORY_OFFICER.includes('inspection:read'));
  assert.equal(governmentRolePermissions.REGULATORY_OFFICER.includes('inspection:manage'), false);
  assert.equal(enterpriseRolePermissions.ORGANIZATION_OWNER.includes('inspection:manage'), false);
  assert.equal(enterpriseRolePermissions.ORGANIZATION_ADMIN.includes('inspection:manage'), false);
  assert.equal(enterpriseRolePermissions.PRODUCER.includes('inspection:read'), false);
});
