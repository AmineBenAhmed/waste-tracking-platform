import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  governmentRoleAssignmentSchema,
  organizationFilterSchema,
  updateUserSchema,
  type GovernmentRoleAssignmentInput,
  type OrganizationFilterInput,
  type UpdateUserInput,
} from '@wtp/shared-validation';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import { RequirePermissions } from '../identity/access/decorators';
import { Access } from '../identity/access/request.decorators';
import type { AccessContext } from '../identity/access/access.types';
import { requestMeta } from '../identity/auth/request-meta';
import { OrganizationsService } from './organizations.service';

@Controller('users')
export class UsersController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @RequirePermissions('user:manage')
  list(@Query(zodPipe(organizationFilterSchema)) query: OrganizationFilterInput, @Access() access?: AccessContext) {
    return this.organizations.listUsers(this.access(access), query);
  }

  @Patch(':id')
  @RequirePermissions('user:manage')
  update(
    @Param('id') id: string,
    @Body(zodPipe(updateUserSchema)) input: UpdateUserInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.updateUser(this.access(access), id, input, requestMeta(request!));
  }

  @Post(':id/government-roles')
  @RequirePermissions('user:manage')
  assignRole(
    @Param('id') id: string,
    @Body(zodPipe(governmentRoleAssignmentSchema)) input: GovernmentRoleAssignmentInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.organizations.assignGovernmentRole(this.access(access), id, input, requestMeta(request!));
  }

  private access(context?: AccessContext): AccessContext {
    if (!context) throw new Error('Access context unavailable');
    return context;
  }
}
