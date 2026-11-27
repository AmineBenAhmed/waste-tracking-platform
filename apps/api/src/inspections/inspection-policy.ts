import { Prisma } from '../generated/prisma/client';
import type { AccessContext } from '../identity/access/access.types';
import { manifestWhere } from '../manifests/manifest-policy';
import { treatmentFacilityWhere } from '../treatment/treatment-policy';

export function inspectionOrganizationWhere(context: AccessContext): Prisma.OrganizationWhereInput {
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
  const ids = context.memberships.filter((membership) => membership.status === 'ACTIVE').map((membership) => membership.organizationId);
  return ids.length > 0 ? { id: { in: ids } } : { id: '__no_membership__' };
}

export function inspectionWhere(context: AccessContext): Prisma.InspectionReportWhereInput {
  if (context.nationalAccess) return {};
  const organization = inspectionOrganizationWhere(context);
  const clauses: Prisma.InspectionReportWhereInput[] = [
    { organization: organization },
    { manifest: manifestWhere(context) },
    { facility: treatmentFacilityWhere(context) },
  ];
  if (context.governmentRoles.length > 0) clauses.push({ inspectorId: context.user.id });
  return { OR: clauses };
}

export function inspectionFindingWhere(context: AccessContext): Prisma.InspectionFindingWhereInput {
  return { report: inspectionWhere(context) };
}

export function correctiveActionWhere(context: AccessContext): Prisma.CorrectiveActionWhereInput {
  return { finding: inspectionFindingWhere(context) };
}
