import type { CorrelationRequest } from '../../common/interceptors/correlation.interceptor';
import type { EnterpriseRole, GovernmentRole, Permission } from '@wtp/shared-types';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  locale: string;
  tokenVersion: number;
}

export interface MembershipInfo {
  organizationId: string;
  roles: EnterpriseRole[];
  status: string;
}

export interface RegionScopeInfo {
  governorate: string;
  delegation: string | null;
}

export interface GovernmentRoleInfo {
  role: GovernmentRole;
  nationalAccess: boolean;
  scopes: RegionScopeInfo[];
}

export interface AccessContext {
  user: AuthUser;
  memberships: MembershipInfo[];
  governmentRoles: GovernmentRoleInfo[];
  activeOrganizationId: string | null;
  permissions: Permission[];
  nationalAccess: boolean;
}

export interface AuthenticatedRequest extends CorrelationRequest {
  user?: AuthUser;
  access?: AccessContext;
  sessionId?: string;
  cookies?: Record<string, string>;
}
