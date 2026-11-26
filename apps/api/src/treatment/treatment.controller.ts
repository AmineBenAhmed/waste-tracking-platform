import { Controller, Get, Query } from '@nestjs/common';
import type {
  FinalDestinationFilterInput,
  ReceptionFilterInput,
  TreatmentCertificateFilterInput,
  TreatmentEventFilterInput,
  TreatmentFacilityFilterInput,
  TreatmentOperationFilterInput,
} from '@wtp/shared-validation';
import {
  finalDestinationFilterSchema,
  receptionFilterSchema,
  treatmentCertificateFilterSchema,
  treatmentEventFilterSchema,
  treatmentFacilityFilterSchema,
  treatmentOperationFilterSchema,
} from '@wtp/shared-validation';
import { Access } from '../identity/access/request.decorators';
import { RequirePermissions } from '../identity/access/decorators';
import type { AccessContext } from '../identity/access/access.types';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import { TreatmentService } from './treatment.service';

@Controller('treatment')
@RequirePermissions('treatment:read')
export class TreatmentController {
  constructor(private readonly treatment: TreatmentService) {}

  @Get('facilities')
  facilities(@Query(zodPipe(treatmentFacilityFilterSchema)) query: TreatmentFacilityFilterInput, @Access() access?: AccessContext) {
    return this.treatment.listFacilities(query, this.access(access));
  }

  @Get('receptions')
  receptions(@Query(zodPipe(receptionFilterSchema)) query: ReceptionFilterInput, @Access() access?: AccessContext) {
    return this.treatment.listReceptions(query, this.access(access));
  }

  @Get('operations')
  operations(@Query(zodPipe(treatmentOperationFilterSchema)) query: TreatmentOperationFilterInput, @Access() access?: AccessContext) {
    return this.treatment.listOperations(query, this.access(access));
  }

  @Get('certificates')
  certificates(@Query(zodPipe(treatmentCertificateFilterSchema)) query: TreatmentCertificateFilterInput, @Access() access?: AccessContext) {
    return this.treatment.listCertificates(query, this.access(access));
  }

  @Get('destinations')
  destinations(@Query(zodPipe(finalDestinationFilterSchema)) query: FinalDestinationFilterInput, @Access() access?: AccessContext) {
    return this.treatment.listDestinations(query, this.access(access));
  }

  @Get('events')
  events(@Query(zodPipe(treatmentEventFilterSchema)) query: TreatmentEventFilterInput, @Access() access?: AccessContext) {
    return this.treatment.listEvents(query, this.access(access));
  }

  private access(access?: AccessContext): AccessContext {
    if (!access) throw new Error('Missing access context');
    return access;
  }
}
