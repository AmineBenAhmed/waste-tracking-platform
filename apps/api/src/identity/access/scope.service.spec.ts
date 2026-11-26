import { ScopeService } from './scope.service';
import type { AccessContext } from './access.types';

const baseContext: AccessContext = {
  user: {
    id: 'user-1',
    email: 'user@example.test',
    firstName: 'Test',
    lastName: 'User',
    locale: 'en',
    tokenVersion: 0,
  },
  memberships: [],
  governmentRoles: [],
  activeOrganizationId: null,
  permissions: [],
  nationalAccess: false,
};

describe('ScopeService', () => {
  const service = new ScopeService();

  it('scopes enterprise users to their memberships', () => {
    const context: AccessContext = {
      ...baseContext,
      memberships: [{ organizationId: 'org-1', roles: ['ORGANIZATION_OWNER'], status: 'ACTIVE' }],
      activeOrganizationId: 'org-1',
      permissions: ['organization:update'],
    };
    expect(service.organizationWhere(context)).toEqual({ id: { in: ['org-1'] } });
    expect(
      service.canAccessOrganization(context, { id: 'org-1', governorate: 'Tunis', delegation: 'Tunis Centre' }),
    ).toBe(true);
    expect(
      service.canAccessOrganization(context, { id: 'org-2', governorate: 'Sfax', delegation: 'Sfax Ville' }),
    ).toBe(false);
  });

  it('scopes government users to assigned regions', () => {
    const context: AccessContext = {
      ...baseContext,
      governmentRoles: [
        {
          role: 'REGIONAL_ADMIN',
          nationalAccess: false,
          scopes: [{ governorate: 'Tunis', delegation: null }],
        },
      ],
      permissions: ['organization:read'],
    };
    expect(service.organizationWhere(context)).toEqual({ OR: [{ governorate: 'Tunis' }] });
    expect(
      service.canAccessOrganization(context, { id: 'org-1', governorate: 'Tunis', delegation: 'Tunis Centre' }),
    ).toBe(true);
    expect(
      service.canAccessOrganization(context, { id: 'org-2', governorate: 'Sfax', delegation: 'Sfax Ville' }),
    ).toBe(false);
  });

  it('grants national access without geography filters', () => {
    const context: AccessContext = {
      ...baseContext,
      nationalAccess: true,
      permissions: ['audit:read'],
    };
    expect(service.organizationWhere(context)).toEqual({});
    expect(service.auditWhere(context)).toEqual({});
  });
});
