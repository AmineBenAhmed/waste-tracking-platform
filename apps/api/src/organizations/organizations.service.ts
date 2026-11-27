import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Prisma } from '../generated/prisma/client';
import argon2 from 'argon2';
import type {
  CreateEstablishmentInput,
  CreateOrganizationInput,
  GovernmentRoleAssignmentInput,
  InvitationAcceptInput,
  InviteMemberInput,
  OrganizationDecisionInput,
  OrganizationFilterInput,
  UpdateEstablishmentInput,
  UpdateMemberInput,
  UpdateOrganizationInput,
  UpdateUserInput,
} from '@wtp/shared-validation';
import { PrismaService } from '../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OutboxService } from '../common/outbox/outbox.service';
import { TokenService } from '../identity/tokens/token.service';
import { ScopeService } from '../identity/access/scope.service';
import { ttlToMs } from '../identity/auth/ttl';
import type { RequestMeta } from '../identity/auth/auth.service';
import type { AccessContext } from '../identity/access/access.types';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly tokens: TokenService,
  ) {}

  async create(input: CreateOrganizationInput, context: AccessContext, meta: RequestMeta) {
    const organization = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: { ...input, approvalStatus: 'PENDING' },
      });
      if (context.memberships.length > 0 && !context.nationalAccess) {
        await tx.organizationMember.create({
          data: {
            organizationId: created.id,
            userId: context.user.id,
            roles: ['ORGANIZATION_OWNER'],
            status: 'ACTIVE',
            joinedAt: new Date(),
          },
        });
      }
      await this.audit.log(tx, {
        action: AuditAction.ORGANIZATION_CREATED,
        entityType: 'organization',
        entityId: created.id,
        actorId: context.user.id,
        organizationId: created.id,
        ...meta,
      });
      await this.outbox.write(tx, {
        aggregateType: 'organization',
        aggregateId: created.id,
        eventType: 'organization.created',
        payload: { legalName: created.legalName, type: created.type, governorate: created.governorate },
      });
      return created;
    });
    return organization;
  }

  async list(context: AccessContext, query: OrganizationFilterInput) {
    const where: Prisma.OrganizationWhereInput = {
      ...this.scope.organizationWhere(context),
      deletedAt: null,
    };
    if (query.status) where.approvalStatus = query.status;
    if (query.type) where.type = query.type;
    if (query.search) {
      where.OR = [
        { legalName: { contains: query.search, mode: 'insensitive' } },
        { registrationIdentifier: { contains: query.search, mode: 'insensitive' } },
        { city: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.organization.count({ where }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async findOne(context: AccessContext, id: string) {
    const organization = await this.getOrganization(id);
    this.assertOrganizationAccess(context, organization);
    return organization;
  }

  async update(context: AccessContext, id: string, input: UpdateOrganizationInput, meta: RequestMeta) {
    const organization = await this.getOrganization(id);
    this.assertManage(context, organization, 'organization:update');
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.organization.update({ where: { id }, data: input });
      await this.audit.log(tx, {
        action: AuditAction.ORGANIZATION_UPDATED,
        entityType: 'organization',
        entityId: id,
        actorId: context.user.id,
        organizationId: id,
        metadata: input as Prisma.InputJsonValue,
        ...meta,
      });
      await this.outbox.write(tx, {
        aggregateType: 'organization',
        aggregateId: id,
        eventType: 'organization.updated',
        payload: { updatedFields: Object.keys(input) },
      });
      return result;
    });
    return updated;
  }

  async decide(context: AccessContext, id: string, input: OrganizationDecisionInput, meta: RequestMeta) {
    if (context.governmentRoles.length === 0) throw new ForbiddenException('Government role required');
    const organization = await this.getOrganization(id);
    this.assertManage(context, organization, 'organization:update');
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.organization.update({
        where: { id },
        data: {
          approvalStatus: input.status,
          rejectedReason: input.status === 'REJECTED' ? input.reason : null,
        },
      });
      await this.audit.log(tx, {
        action: AuditAction.ORGANIZATION_APPROVED,
        entityType: 'organization',
        entityId: id,
        actorId: context.user.id,
        organizationId: id,
        metadata: { status: input.status, reason: input.reason },
        ...meta,
      });
      await this.outbox.write(tx, {
        aggregateType: 'organization',
        aggregateId: id,
        eventType: 'organization.approval_decided',
        payload: { status: input.status },
      });
      return result;
    });
    return updated;
  }

  async listEstablishments(context: AccessContext, organizationId: string, query: OrganizationFilterInput) {
    const organization = await this.getOrganization(organizationId);
    this.assertOrganizationAccess(context, organization);
    const [items, total] = await Promise.all([
      this.prisma.establishment.findMany({
        where: { organizationId },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.establishment.count({ where: { organizationId } }),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async createEstablishment(
    context: AccessContext,
    organizationId: string,
    input: CreateEstablishmentInput,
    meta: RequestMeta,
  ) {
    const organization = await this.getOrganization(organizationId);
    this.assertManage(context, organization, 'establishment:manage');
    const existing = await this.prisma.establishment.findFirst({
      where: { organizationId, code: input.code },
    });
    if (existing) throw new ConflictException('Establishment code already exists');
    const establishment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.establishment.create({
        data: { ...input, organizationId },
      });
      await this.audit.log(tx, {
        action: AuditAction.ESTABLISHMENT_CREATED,
        entityType: 'establishment',
        entityId: created.id,
        actorId: context.user.id,
        organizationId,
        ...meta,
      });
      await this.outbox.write(tx, {
        aggregateType: 'establishment',
        aggregateId: created.id,
        eventType: 'establishment.created',
        payload: { organizationId, name: created.name },
      });
      return created;
    });
    return establishment;
  }

  async updateEstablishment(
    context: AccessContext,
    organizationId: string,
    establishmentId: string,
    input: UpdateEstablishmentInput,
    meta: RequestMeta,
  ) {
    const organization = await this.getOrganization(organizationId);
    this.assertManage(context, organization, 'establishment:manage');
    const establishment = await this.prisma.establishment.findFirst({
      where: { id: establishmentId, organizationId },
    });
    if (!establishment) throw new NotFoundException('Establishment not found');
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.establishment.update({ where: { id: establishmentId }, data: input });
      await this.audit.log(tx, {
        action: AuditAction.ESTABLISHMENT_UPDATED,
        entityType: 'establishment',
        entityId: establishmentId,
        actorId: context.user.id,
        organizationId,
        ...meta,
      });
      return result;
    });
    return updated;
  }

  async listMembers(context: AccessContext, organizationId: string) {
    const organization = await this.getOrganization(organizationId);
    this.assertOrganizationAccess(context, organization);
    return this.prisma.organizationMember.findMany({
      where: { organizationId },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async inviteMember(
    context: AccessContext,
    organizationId: string,
    input: InviteMemberInput,
    meta: RequestMeta,
  ) {
    const organization = await this.getOrganization(organizationId);
    this.assertManage(context, organization, 'member:invite');
    const email = input.email.trim().toLowerCase();

    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          firstName: 'Invited',
          lastName: 'User',
          status: 'INVITED',
          passwordHash: await argon2.hash(this.tokens.randomToken()),
        },
      });
    }

    const token = this.tokens.randomToken();
    const expiresAt = new Date(Date.now() + ttlToMs('7d'));
    await this.prisma.$transaction(async (tx) => {
      const invitation = await tx.invitation.create({
        data: {
          email,
          organizationId,
          roles: input.roles,
          invitedById: context.user.id,
          tokenHash: this.tokens.hashToken(token),
          expiresAt,
        },
      });
      await tx.organizationMember.upsert({
        where: { organizationId_userId: { organizationId, userId: user.id } },
        create: {
          organizationId,
          userId: user.id,
          roles: input.roles,
          status: user.status === 'ACTIVE' ? 'ACTIVE' : 'INVITED',
          joinedAt: user.status === 'ACTIVE' ? new Date() : null,
        },
        update: {
          roles: input.roles,
          status: user.status === 'ACTIVE' ? 'ACTIVE' : 'INVITED',
        },
      });
      await this.outbox.write(tx, {
        aggregateType: 'invitation',
        aggregateId: invitation.id,
        eventType: 'invitation.created',
        payload: { email, token, organizationId, roles: input.roles },
      });
      await this.audit.log(tx, {
        action: AuditAction.MEMBERSHIP_CREATED,
        entityType: 'organization_member',
        entityId: user.id,
        actorId: context.user.id,
        organizationId,
        metadata: { roles: input.roles, email },
        ...meta,
      });
    });
    return { invited: true };
  }

  async acceptInvitation(context: AccessContext, input: InvitationAcceptInput, meta: RequestMeta) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: this.tokens.hashToken(input.token) },
    });
    if (!invitation || invitation.acceptedAt || invitation.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Invalid or expired invitation');
    }
    if (invitation.email !== context.user.email) throw new ForbiddenException('Invitation belongs to another user');

    const passwordHash = input.password ? await argon2.hash(input.password) : undefined;
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.invitation.updateMany({
        where: { id: invitation.id, acceptedAt: null },
        data: { acceptedAt: new Date() },
      });
      if (claimed.count !== 1) throw new BadRequestException('Invalid or expired invitation');
      await tx.organizationMember.upsert({
        where: {
          organizationId_userId: { organizationId: invitation.organizationId, userId: context.user.id },
        },
        create: {
          organizationId: invitation.organizationId,
          userId: context.user.id,
          roles: invitation.roles,
          status: 'ACTIVE',
          joinedAt: new Date(),
        },
        update: { roles: invitation.roles, status: 'ACTIVE', joinedAt: new Date() },
      });
      await tx.user.update({
        where: { id: context.user.id },
        data: {
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
          ...(passwordHash ? { passwordHash } : {}),
        },
      });
      await this.audit.log(tx, {
        action: AuditAction.MEMBERSHIP_UPDATED,
        entityType: 'organization_member',
        entityId: context.user.id,
        actorId: context.user.id,
        organizationId: invitation.organizationId,
        metadata: { roles: invitation.roles, accepted: true },
        ...meta,
      });
    });
    return { accepted: true };
  }

  async updateMember(
    context: AccessContext,
    organizationId: string,
    userId: string,
    input: UpdateMemberInput,
    meta: RequestMeta,
  ) {
    const organization = await this.getOrganization(organizationId);
    this.assertManage(context, organization, 'member:manage');
    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!membership) throw new NotFoundException('Membership not found');

    const nextRoles = input.roles ?? membership.roles;
    const nextStatus = input.status ?? membership.status;
    const targetIsActiveOwner =
      membership.status === 'ACTIVE' && membership.roles.includes('ORGANIZATION_OWNER');
    const remainsActiveOwner = nextStatus === 'ACTIVE' && nextRoles.includes('ORGANIZATION_OWNER');
    if (targetIsActiveOwner && !remainsActiveOwner) {
      const ownerCount = await this.prisma.organizationMember.count({
        where: { organizationId, status: 'ACTIVE', roles: { has: 'ORGANIZATION_OWNER' } },
      });
      if (ownerCount <= 1) throw new ConflictException('Organization must keep one active owner');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.organizationMember.update({
        where: { id: membership.id },
        data: { roles: nextRoles, status: nextStatus },
      });
      await this.audit.log(tx, {
        action: AuditAction.MEMBERSHIP_UPDATED,
        entityType: 'organization_member',
        entityId: membership.id,
        actorId: context.user.id,
        organizationId,
        metadata: { roles: nextRoles, status: nextStatus },
        ...meta,
      });
      return result;
    });
    return updated;
  }

  async listUsers(context: AccessContext, query: OrganizationFilterInput) {
    if (context.governmentRoles.length === 0) throw new ForbiddenException('Government role required');
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where: query.search
          ? { OR: [{ email: { contains: query.search, mode: 'insensitive' } }] }
          : undefined,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          status: true,
          locale: true,
          createdAt: true,
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count(),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async updateUser(context: AccessContext, userId: string, input: UpdateUserInput, meta: RequestMeta) {
    if (context.governmentRoles.length === 0) throw new ForbiddenException('Government role required');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw new NotFoundException('User not found');
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.user.update({
        where: { id: userId },
        data: {
          ...input,
          ...(input.status === 'SUSPENDED' ? { tokenVersion: { increment: 1 } } : {}),
        },
      });
      if (input.status === 'SUSPENDED') {
        await tx.session.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await this.audit.log(tx, {
        action: AuditAction.USER_UPDATED,
        entityType: 'user',
        entityId: userId,
        actorId: context.user.id,
        metadata: input as Prisma.InputJsonValue,
        ...meta,
      });
      return result;
    });
    return { id: updated.id, status: updated.status };
  }

  async assignGovernmentRole(
    context: AccessContext,
    userId: string,
    input: GovernmentRoleAssignmentInput,
    meta: RequestMeta,
  ) {
    if (context.governmentRoles.length === 0) throw new ForbiddenException('Government role required');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw new NotFoundException('User not found');
    if (!input.nationalAccess && input.scopes.length === 0) {
      throw new BadRequestException('Scoped government roles require at least one scope');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.governmentRoleAssignment.deleteMany({ where: { userId, role: input.role } });
      await tx.governmentRoleAssignment.create({
        data: {
          userId,
          role: input.role,
          nationalAccess: input.nationalAccess,
          scopes: {
            create: input.scopes.map((scope) => ({
              governorate: scope.governorate,
              delegation: scope.delegation ?? null,
            })),
          },
        },
      });
      await this.audit.log(tx, {
        action: AuditAction.PERMISSION_CHANGED,
        entityType: 'government_role_assignment',
        entityId: userId,
        actorId: context.user.id,
        metadata: input as Prisma.InputJsonValue,
        ...meta,
      });
    });
    return { assigned: true };
  }

  async listAudit(context: AccessContext, query: OrganizationFilterInput) {
    if (context.governmentRoles.length === 0) throw new ForbiddenException('Government role required');
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: {
          ...this.scope.auditWhere(context),
          ...(query.search ? { entityType: { contains: query.search, mode: 'insensitive' } } : {}),
        },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count(),
    ]);
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  private async getOrganization(id: string) {
    const organization = await this.prisma.organization.findUnique({ where: { id } });
    if (!organization || organization.deletedAt) throw new NotFoundException('Organization not found');
    return organization;
  }

  private assertOrganizationAccess(context: AccessContext, organization: { id: string; governorate: string; delegation: string }) {
    if (!this.scope.canAccessOrganization(context, organization)) {
      throw new ForbiddenException('Organization is outside your access scope');
    }
  }

  private assertManage(
    context: AccessContext,
    organization: { id: string; governorate: string; delegation: string },
    permission: Parameters<ScopeService['canManageOrganization']>[2],
  ) {
    if (!this.scope.canManageOrganization(context, organization, permission)) {
      throw new ForbiddenException('Insufficient organization permissions');
    }
  }
}
