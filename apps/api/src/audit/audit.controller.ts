import { Controller, Get, Query } from '@nestjs/common';
import { organizationFilterSchema, type OrganizationFilterInput } from '@wtp/shared-validation';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import { RequirePermissions } from '../identity/access/decorators';
import { Access } from '../identity/access/request.decorators';
import type { AccessContext } from '../identity/access/access.types';
import { OrganizationsService } from '../organizations/organizations.service';

@Controller('audit')
export class AuditController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @RequirePermissions('audit:read')
  list(@Query(zodPipe(organizationFilterSchema)) query: OrganizationFilterInput, @Access() access?: AccessContext) {
    if (!access) throw new Error('Access context unavailable');
    return this.organizations.listAudit(access, query);
  }
}
