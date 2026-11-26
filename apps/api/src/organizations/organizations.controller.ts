import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  createEstablishmentSchema,
  createOrganizationSchema,
  inviteMemberSchema,
  organizationDecisionSchema,
  organizationFilterSchema,
  updateEstablishmentSchema,
  updateMemberSchema,
  updateOrganizationSchema,
  type CreateEstablishmentInput,
  type CreateOrganizationInput,
  type InviteMemberInput,
  type OrganizationDecisionInput,
  type OrganizationFilterInput,
  type UpdateEstablishmentInput,
  type UpdateMemberInput,
  type UpdateOrganizationInput,
} from '@wtp/shared-validation';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import { RequirePermissions } from '../identity/access/decorators';
import { Access } from '../identity/access/request.decorators';
import type { AccessContext } from '../identity/access/access.types';
import { requestMeta } from '../identity/auth/request-meta';
import { OrganizationsService } from './organizations.service';

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Post()
  @RequirePermissions('organization:create')
  create(
    @Body(zodPipe(createOrganizationSchema)) input: CreateOrganizationInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.create(input, this.access(access), requestMeta(request!));
  }

  @Get()
  @RequirePermissions('organization:read')
  list(
    @Query(zodPipe(organizationFilterSchema)) query: OrganizationFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.organizations.list(this.access(access), query);
  }

  @Get(':id')
  @RequirePermissions('organization:read')
  findOne(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.organizations.findOne(this.access(access), id);
  }

  @Patch(':id')
  @RequirePermissions('organization:update')
  update(
    @Param('id') id: string,
    @Body(zodPipe(updateOrganizationSchema)) input: UpdateOrganizationInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.update(this.access(access), id, input, requestMeta(request!));
  }

  @Post(':id/decision')
  @RequirePermissions('organization:update')
  decide(
    @Param('id') id: string,
    @Body(zodPipe(organizationDecisionSchema)) input: OrganizationDecisionInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.decide(this.access(access), id, input, requestMeta(request!));
  }

  @Get(':id/establishments')
  @RequirePermissions('establishment:read')
  listEstablishments(
    @Param('id') id: string,
    @Query(zodPipe(organizationFilterSchema)) query: OrganizationFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.organizations.listEstablishments(this.access(access), id, query);
  }

  @Post(':id/establishments')
  @RequirePermissions('establishment:manage')
  createEstablishment(
    @Param('id') id: string,
    @Body(zodPipe(createEstablishmentSchema)) input: CreateEstablishmentInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.createEstablishment(this.access(access), id, input, requestMeta(request!));
  }

  @Patch(':id/establishments/:establishmentId')
  @RequirePermissions('establishment:manage')
  updateEstablishment(
    @Param('id') id: string,
    @Param('establishmentId') establishmentId: string,
    @Body(zodPipe(updateEstablishmentSchema)) input: UpdateEstablishmentInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.updateEstablishment(
      this.access(access),
      id,
      establishmentId,
      input,
      requestMeta(request!),
    );
  }

  @Get(':id/members')
  @RequirePermissions('member:read')
  listMembers(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.organizations.listMembers(this.access(access), id);
  }

  @Post(':id/members')
  @RequirePermissions('member:invite')
  inviteMember(
    @Param('id') id: string,
    @Body(zodPipe(inviteMemberSchema)) input: InviteMemberInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.inviteMember(this.access(access), id, input, requestMeta(request!));
  }

  @Patch(':id/members/:userId')
  @RequirePermissions('member:manage')
  updateMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body(zodPipe(updateMemberSchema)) input: UpdateMemberInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.updateMember(this.access(access), id, userId, input, requestMeta(request!));
  }

  private access(context?: AccessContext): AccessContext {
    if (!context) throw new Error('Access context unavailable');
    return context;
  }
}
