import { Body, Controller, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  invitationAcceptSchema,
  type InvitationAcceptInput,
} from '@wtp/shared-validation';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import { Access } from '../identity/access/request.decorators';
import type { AccessContext } from '../identity/access/access.types';
import { requestMeta } from '../identity/auth/request-meta';
import { OrganizationsService } from './organizations.service';

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Post('accept')
  async accept(
    @Body(zodPipe(invitationAcceptSchema)) input: InvitationAcceptInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    if (!access) throw new Error('Access context unavailable');
    return this.organizations.acceptInvitation(access, input, requestMeta(request!));
  }
}
