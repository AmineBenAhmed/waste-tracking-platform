import { Prisma } from '../generated/prisma/client';
import type { ReportScope } from '@wtp/shared-types';
import type { AccessContext } from '../identity/access/access.types';
import type { ReportFilterInput } from '@wtp/shared-validation';
import { manifestWhere } from '../manifests/manifest-policy';

export function reportScope(context: AccessContext): ReportScope {
  if (context.nationalAccess) return 'NATIONAL';
  if (context.governmentRoles.length > 0) return 'REGIONAL';
  return 'ORGANIZATION';
}

function organizationScopeWhere(context: AccessContext): Prisma.OrganizationWhereInput {
  if (context.nationalAccess) return {};
  if (context.governmentRoles.length > 0) {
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
    return clauses.length > 0 ? { OR: clauses } : { id: '__no_scope__' };
  }
  const ids = context.memberships.map((membership) => membership.organizationId);
  return ids.length > 0 ? { id: { in: ids } } : { id: '__no_membership__' };
}

function geographyFilter(filter: ReportFilterInput): Prisma.OrganizationWhereInput {
  const clauses: Prisma.OrganizationWhereInput[] = [];
  if (filter.governorate) clauses.push({ governorate: filter.governorate });
  if (filter.delegation) clauses.push({ delegation: filter.delegation });
  if (clauses.length === 0) return {};
  return { AND: clauses };
}

export function reportOrganizationWhere(context: AccessContext, filter: ReportFilterInput): Prisma.OrganizationWhereInput {
  return { AND: [organizationScopeWhere(context), geographyFilter(filter)] };
}

export function reportManifestWhere(context: AccessContext, filter: ReportFilterInput): Prisma.ManifestWhereInput {
  const clauses: Prisma.ManifestWhereInput[] = [manifestWhere(context)];
  const geography = geographyFilter(filter);
  if (Object.keys(geography).length > 0) {
    clauses.push({
      OR: [
        { producerOrganization: geography },
        { transporterOrganization: geography },
        { destinationFacility: { organization: geography } },
      ],
    });
  }
  return { AND: clauses };
}
