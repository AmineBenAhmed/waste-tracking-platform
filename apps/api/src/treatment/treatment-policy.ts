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

export function treatmentFacilityWhere(context: AccessContext): Prisma.TreatmentFacilityWhereInput {
  return { organization: organizationWhere(context) };
}

export function receptionWhere(context: AccessContext): Prisma.ReceptionRecordWhereInput {
  return { manifest: manifestWhere(context) };
}

export function treatmentOperationWhere(context: AccessContext): Prisma.TreatmentOperationWhereInput {
  return { manifest: manifestWhere(context) };
}

export function treatmentCertificateWhere(context: AccessContext): Prisma.TreatmentCertificateWhereInput {
  return { operation: { manifest: manifestWhere(context) } };
}

export function finalDestinationWhere(context: AccessContext): Prisma.FinalDestinationRecordWhereInput {
  return { operation: { manifest: manifestWhere(context) } };
}

export function treatmentEventWhere(context: AccessContext): Prisma.ManifestEventWhereInput {
  return {
    manifest: manifestWhere(context),
    eventType: {
      in: [
        'WasteReceived',
        'PartialReceptionRecorded',
        'TreatmentStarted',
        'TreatmentCompleted',
        'ManifestClosed',
        'WasteRejected',
      ],
    },
  };
}
