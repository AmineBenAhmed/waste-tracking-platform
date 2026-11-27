import { Prisma } from '../generated/prisma/client';
import type { AccessContext } from '../identity/access/access.types';
import { manifestWhere } from '../manifests/manifest-policy';

function geographyClauses(context: AccessContext): Prisma.OrganizationWhereInput[] {
  const clauses: Prisma.OrganizationWhereInput[] = [];
  for (const assignment of context.governmentRoles) {
    for (const scope of assignment.scopes) {
      clauses.push(
        scope.delegation
          ? { governorate: scope.governorate, delegation: scope.delegation }
          : { governorate: scope.governorate },
      );
    }
  }
  return clauses;
}

function organizationWhere(context: AccessContext): Prisma.OrganizationWhereInput {
  if (context.nationalAccess) return {};
  if (context.governmentRoles.length > 0) {
    const clauses = geographyClauses(context);
    return clauses.length > 0 ? { OR: clauses } : { id: '__no_scope__' };
  }
  const ids = context.memberships.map((membership) => membership.organizationId);
  return ids.length > 0 ? { id: { in: ids } } : { id: '__no_membership__' };
}

export function collectionPlanWhere(context: AccessContext): Prisma.CollectionPlanWhereInput {
  if (context.nationalAccess) return {};
  if (context.governmentRoles.length > 0) {
    const clauses = geographyClauses(context);
    return clauses.length > 0 ? { organization: { OR: clauses } } : { id: '__no_scope__' };
  }
  const ids = context.memberships.map((membership) => membership.organizationId);
  return ids.length > 0 ? { organizationId: { in: ids } } : { id: '__no_membership__' };
}

export function collectionAssignmentWhere(context: AccessContext): Prisma.CollectionAssignmentWhereInput {
  if (context.nationalAccess) return {};
  if (context.governmentRoles.length > 0) {
    const clauses = geographyClauses(context);
    return clauses.length > 0
      ? {
          OR: [
            { transporterOrganization: { OR: clauses } },
            { manifest: manifestWhere(context) },
          ],
        }
      : { id: '__no_scope__' };
  }
  const ids = context.memberships.map((membership) => membership.organizationId);
  return {
    OR: [
      { transporterOrganizationId: { in: ids } },
      { driver: { userId: context.user.id } },
      { manifest: manifestWhere(context) },
    ],
  };
}

export function transportAssignmentWhere(context: AccessContext): Prisma.TransportAssignmentWhereInput {
  if (context.nationalAccess) return {};
  if (context.governmentRoles.length > 0) {
    const clauses = geographyClauses(context);
    return clauses.length > 0
      ? {
          OR: [
            { transporterOrganization: { OR: clauses } },
            { manifest: manifestWhere(context) },
          ],
        }
      : { id: '__no_scope__' };
  }
  const ids = context.memberships.map((membership) => membership.organizationId);
  return {
    OR: [
      { transporterOrganizationId: { in: ids } },
      { driver: { userId: context.user.id } },
      { manifest: manifestWhere(context) },
    ],
  };
}

export function fleetWhere(context: AccessContext): Prisma.OrganizationWhereInput {
  return organizationWhere(context);
}

export function gpsLocationWhere(context: AccessContext): Prisma.GpsLocationWhereInput {
  if (context.nationalAccess) return {};
  if (context.governmentRoles.length > 0) {
    const clauses = geographyClauses(context);
    return clauses.length > 0
      ? {
          OR: [
            { transportAssignment: { transporterOrganization: { OR: clauses } } },
            { collectionAssignment: { transporterOrganization: { OR: clauses } } },
          ],
        }
      : { id: '__no_scope__' };
  }
  const ids = context.memberships.map((membership) => membership.organizationId);
  return {
    OR: [
      { driver: { userId: context.user.id } },
      { transportAssignment: { transporterOrganizationId: { in: ids } } },
      { collectionAssignment: { transporterOrganizationId: { in: ids } } },
    ],
  };
}

export function incidentWhere(context: AccessContext): Prisma.IncidentWhereInput {
  if (context.nationalAccess) return {};
  if (context.governmentRoles.length > 0) {
    const clauses = geographyClauses(context);
    return clauses.length > 0
      ? { OR: [{ organization: { OR: clauses } }, { manifest: manifestWhere(context) }] }
      : { id: '__no_scope__' };
  }
  const ids = context.memberships.map((membership) => membership.organizationId);
  return {
    OR: [{ organizationId: { in: ids } }, { manifest: manifestWhere(context) }],
  };
}

export function jsonObject(value: Prisma.JsonValue): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
