import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { enterpriseRolePermissions, type Permission } from '@wtp/shared-types';
import type { AccessContext } from './access.types';

export interface OrganizationGeography {
  id: string;
  governorate: string;
  delegation: string;
}

@Injectable()
export class ScopeService {
  organizationWhere(context: AccessContext): Prisma.OrganizationWhereInput {
    if (context.nationalAccess) return {};

    if (context.governmentRoles.length > 0) {
      const conditions: Prisma.OrganizationWhereInput[] = [];
      for (const assignment of context.governmentRoles) {
        for (const scope of assignment.scopes) {
          conditions.push(
            scope.delegation
              ? { governorate: scope.governorate, delegation: scope.delegation }
              : { governorate: scope.governorate },
          );
        }
      }
      return conditions.length > 0 ? { OR: conditions } : { id: '__no_scope__' };
    }

    const organizationIds = context.memberships.map((membership) => membership.organizationId);
    return organizationIds.length > 0 ? { id: { in: organizationIds } } : { id: '__no_membership__' };
  }

  auditWhere(context: AccessContext): Prisma.AuditLogWhereInput {
    if (context.nationalAccess) return {};

    if (context.governmentRoles.length > 0) {
      const conditions: Prisma.AuditLogWhereInput[] = [];
      for (const assignment of context.governmentRoles) {
        for (const scope of assignment.scopes) {
          conditions.push(
            scope.delegation
              ? { organization: { governorate: scope.governorate, delegation: scope.delegation } }
              : { organization: { governorate: scope.governorate } },
          );
        }
      }
      return conditions.length > 0 ? { OR: conditions } : { id: '__no_scope__' };
    }

    const ids = context.memberships.map((membership) => membership.organizationId);
    return ids.length > 0 ? { organizationId: { in: ids } } : { id: '__no_membership__' };
  }

  canAccessOrganization(context: AccessContext, organization: OrganizationGeography): boolean {
    if (context.nationalAccess) return true;
    if (context.governmentRoles.length > 0) {
      return context.governmentRoles.some((assignment) =>
        assignment.scopes.some(
          (scope) =>
            scope.governorate === organization.governorate &&
            (!scope.delegation || scope.delegation === organization.delegation),
        ),
      );
    }
    return context.memberships.some((membership) => membership.organizationId === organization.id);
  }

  canManageOrganization(
    context: AccessContext,
    organization: OrganizationGeography,
    permission: Permission,
  ): boolean {
    if (!context.permissions.includes(permission)) return false;
    if (context.nationalAccess) return true;

    const membership = context.memberships.find((item) => item.organizationId === organization.id);
    if (membership && context.activeOrganizationId === organization.id) {
      return membership.roles.some((role) => enterpriseRolePermissions[role]?.includes(permission));
    }

    return this.canAccessOrganization(context, organization) && context.governmentRoles.length > 0;
  }
}
