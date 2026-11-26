import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../common/prisma/prisma.service';
import { enterpriseRolePermissions, governmentRolePermissions, type Permission } from '@wtp/shared-types';
import { IS_PUBLIC_KEY } from './decorators';
import type { AccessContext, AuthenticatedRequest } from './access.types';

@Injectable()
export class AccessContextGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])) {
      return true;
    }
    if (context.getType() !== 'http') return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) throw new ForbiddenException('Access context unavailable');

    const [memberRows, roleRows] = await Promise.all([
      this.prisma.organizationMember.findMany({
        where: { userId: request.user.id, status: 'ACTIVE' },
        select: { organizationId: true, roles: true, status: true },
      }),
      this.prisma.governmentRoleAssignment.findMany({
        where: { userId: request.user.id },
        include: { scopes: true },
      }),
    ]);

    const memberships = memberRows.map((row) => ({
      organizationId: row.organizationId,
      roles: row.roles,
      status: row.status,
    }));
    const governmentRoles = roleRows.map((row) => ({
      role: row.role,
      nationalAccess: row.nationalAccess,
      scopes: row.scopes.map((scope) => ({ governorate: scope.governorate, delegation: scope.delegation })),
    }));

    const requestedOrganizationId = this.requestedOrganizationId(request);
    let activeOrganizationId: string | null = null;
    if (requestedOrganizationId) {
      if (!memberships.some((membership) => membership.organizationId === requestedOrganizationId)) {
        throw new ForbiddenException('Organization is not available to this user');
      }
      activeOrganizationId = requestedOrganizationId;
    } else {
      activeOrganizationId = memberships[0]?.organizationId ?? null;
    }

    const permissions = new Set<Permission>();
    for (const membership of memberships) {
      for (const role of membership.roles) {
        for (const permission of enterpriseRolePermissions[role] ?? []) permissions.add(permission);
      }
    }
    for (const assignment of governmentRoles) {
      for (const permission of governmentRolePermissions[assignment.role] ?? []) permissions.add(permission);
    }

    const access: AccessContext = {
      user: request.user,
      memberships,
      governmentRoles,
      activeOrganizationId,
      permissions: [...permissions],
      nationalAccess: governmentRoles.some((role) => role.nationalAccess),
    };
    request.access = access;
    return true;
  }

  private requestedOrganizationId(request: AuthenticatedRequest): string | null {
    const header = request.headers['x-organization-id'];
    return typeof header === 'string' && header ? header : null;
  }
}
