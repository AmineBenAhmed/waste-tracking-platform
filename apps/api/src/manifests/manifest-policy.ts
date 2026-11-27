import { UnprocessableEntityException } from '@nestjs/common';
import { Prisma, type ManifestStatus } from '../generated/prisma/client';
import type { AccessContext } from '../identity/access/access.types';

export interface ManifestRelationshipTarget {
  producerOrganizationId: string;
  transporterOrganizationId?: string | null;
  destinationFacilityId?: string | null;
}

function organizationInvolvement(organizationId: string): Prisma.ManifestWhereInput {
  return {
    OR: [
      { producerOrganizationId: organizationId },
      { transporterOrganizationId: organizationId },
      { destinationFacility: { organizationId } },
    ],
  };
}

export function manifestWhere(context: AccessContext, organizationId?: string): Prisma.ManifestWhereInput {
  let scopeClause: Prisma.ManifestWhereInput;

  if (context.nationalAccess) {
    scopeClause = {};
  } else if (context.governmentRoles.length > 0) {
    const geographyClauses: Prisma.ManifestWhereInput[] = [];
    for (const assignment of context.governmentRoles) {
      for (const scope of assignment.scopes) {
        const organizationWhere: Prisma.OrganizationWhereInput = scope.delegation
          ? { governorate: scope.governorate, delegation: scope.delegation }
          : { governorate: scope.governorate };
        geographyClauses.push(
          { producerOrganization: organizationWhere },
          { transporterOrganization: organizationWhere },
          { destinationFacility: { organization: organizationWhere } },
        );
      }
    }
    scopeClause =
      geographyClauses.length > 0
        ? { OR: geographyClauses }
        : { id: '__no_scope__' };
  } else {
    const organizationIds = context.memberships.map((membership) => membership.organizationId);
    scopeClause =
      organizationIds.length > 0
        ? { OR: organizationIds.map(organizationInvolvement) }
        : { id: '__no_membership__' };
  }

  const clauses: Prisma.ManifestWhereInput[] = [scopeClause];
  if (organizationId) clauses.push(organizationInvolvement(organizationId));
  return { AND: clauses };
}

export function assertTransitionAllowed(
  currentStatus: ManifestStatus,
  nextStatus: ManifestStatus,
  version: number,
): void {
  if (nextStatus === 'DRAFT') {
    throw new UnprocessableEntityException(
      `Manifest is ${currentStatus} at version ${version}; returning to DRAFT requires a correction workflow`,
    );
  }
  if (['CLOSED', 'CANCELLED', 'RETURNED'].includes(currentStatus)) {
    throw new UnprocessableEntityException(
      `Manifest is ${currentStatus} at version ${version}; terminal status cannot transition`,
    );
  }
}

export function jsonObject(value: Prisma.JsonValue): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
