import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  createManifestSchema,
  manifestActionSchemas,
  manifestFilterSchema,
  type CreateManifestInput,
  type ManifestActionName,
  type ManifestFilterInput,
  type WorkflowActionInput,
} from '@wtp/shared-validation';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import type { AccessContext } from '../identity/access/access.types';
import { RequirePermissions } from '../identity/access/decorators';
import { Access } from '../identity/access/request.decorators';
import { requestMeta } from '../identity/auth/request-meta';
import { ManifestsService } from './manifests.service';

@Controller('manifests')
export class ManifestsController {
  constructor(private readonly manifests: ManifestsService) {}

  @Post()
  @RequirePermissions('manifest:create')
  create(
    @Body(zodPipe(createManifestSchema)) body: CreateManifestInput,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.manifests.create(body, idempotencyKey, this.access(access), requestMeta(request!));
  }

  @Get()
  @RequirePermissions('manifest:read')
  list(
    @Query(zodPipe(manifestFilterSchema)) query: ManifestFilterInput,
    @Access() access?: AccessContext,
  ) {
    return this.manifests.list(query, this.access(access));
  }

  @Get(':id')
  @RequirePermissions('manifest:read')
  find(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.manifests.find(id, this.access(access));
  }

  @Get(':id/events')
  @RequirePermissions('manifest:read')
  events(@Param('id') id: string, @Access() access?: AccessContext) {
    return this.manifests.events(id, this.access(access));
  }

  @Post(':id/:action')
  @RequirePermissions('manifest:read')
  transition(
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() body: unknown,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    const schema = manifestActionSchemas[action as ManifestActionName];
    if (!schema) throw new BadRequestException('Unknown manifest action');
    const input = schema.parse(body) as WorkflowActionInput;
    return this.manifests.transition(
      id,
      action,
      input,
      this.access(access),
      requestMeta(request!),
      idempotencyKey,
    );
  }

  private access(access?: AccessContext): AccessContext {
    if (!access) throw new BadRequestException('Access context unavailable');
    return access;
  }
}
