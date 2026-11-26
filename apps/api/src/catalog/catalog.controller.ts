import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  catalogFilterSchema,
  catalogRuleFilterSchema,
  createCatalogRuleSchema,
  createCatalogRuleVersionSchema,
  createMeasurementUnitSchema,
  createTreatmentMethodSchema,
  createWasteCategorySchema,
  createWasteCodeSchema,
  createWasteHazardClassificationSchema,
  createWastePropertySchema,
  createWasteSubcategorySchema,
  updateCatalogRuleSchema,
  updateMeasurementUnitSchema,
  updateTreatmentMethodSchema,
  updateWasteCategorySchema,
  updateWasteCodeSchema,
  updateWasteHazardClassificationSchema,
  updateWastePropertySchema,
  updateWasteSubcategorySchema,
  wasteCodeFilterSchema,
  type CatalogFilterInput,
  type CatalogRuleFilterInput,
  type CreateCatalogRuleInput,
  type CreateCatalogRuleVersionInput,
  type CreateMeasurementUnitInput,
  type CreateTreatmentMethodInput,
  type CreateWasteCategoryInput,
  type CreateWasteCodeInput,
  type CreateWasteHazardClassificationInput,
  type CreateWastePropertyInput,
  type CreateWasteSubcategoryInput,
  type UpdateCatalogRuleInput,
  type UpdateMeasurementUnitInput,
  type UpdateTreatmentMethodInput,
  type UpdateWasteCategoryInput,
  type UpdateWasteCodeInput,
  type UpdateWasteHazardClassificationInput,
  type UpdateWastePropertyInput,
  type UpdateWasteSubcategoryInput,
  type WasteCodeFilterInput,
} from '@wtp/shared-validation';
import { zodPipe } from '../common/pipes/zod-validation.pipe';
import { RequirePermissions } from '../identity/access/decorators';
import type { AccessContext } from '../identity/access/access.types';
import { Access } from '../identity/access/request.decorators';
import { requestMeta } from '../identity/auth/request-meta';
import { CatalogService } from './catalog.service';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  @RequirePermissions('catalog:read')
  listCategories(@Query(zodPipe(catalogFilterSchema)) query: CatalogFilterInput) {
    return this.catalog.listCategories(query);
  }

  @Post('categories')
  @RequirePermissions('catalog:manage')
  createCategory(
    @Body(zodPipe(createWasteCategorySchema)) body: CreateWasteCategoryInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createCategory(body, this.access(access), requestMeta(request!));
  }

  @Patch('categories/:id')
  @RequirePermissions('catalog:manage')
  updateCategory(
    @Param('id') id: string,
    @Body(zodPipe(updateWasteCategorySchema)) body: UpdateWasteCategoryInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.updateCategory(id, body, this.access(access), requestMeta(request!));
  }

  @Delete('categories/:id')
  @RequirePermissions('catalog:manage')
  deleteCategory(@Param('id') id: string, @Access() access?: AccessContext, @Req() request?: Request) {
    return this.catalog.deleteCategory(id, this.access(access), requestMeta(request!));
  }

  @Get('subcategories')
  @RequirePermissions('catalog:read')
  listSubcategories(@Query(zodPipe(catalogFilterSchema)) query: CatalogFilterInput) {
    return this.catalog.listSubcategories(query);
  }

  @Post('subcategories')
  @RequirePermissions('catalog:manage')
  createSubcategory(
    @Body(zodPipe(createWasteSubcategorySchema)) body: CreateWasteSubcategoryInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createSubcategory(body, this.access(access), requestMeta(request!));
  }

  @Patch('subcategories/:id')
  @RequirePermissions('catalog:manage')
  updateSubcategory(
    @Param('id') id: string,
    @Body(zodPipe(updateWasteSubcategorySchema)) body: UpdateWasteSubcategoryInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.updateSubcategory(id, body, this.access(access), requestMeta(request!));
  }

  @Delete('subcategories/:id')
  @RequirePermissions('catalog:manage')
  deleteSubcategory(@Param('id') id: string, @Access() access?: AccessContext, @Req() request?: Request) {
    return this.catalog.deleteSubcategory(id, this.access(access), requestMeta(request!));
  }

  @Get('hazard-classifications')
  @RequirePermissions('catalog:read')
  listHazardClassifications(@Query(zodPipe(catalogFilterSchema)) query: CatalogFilterInput) {
    return this.catalog.listHazardClassifications(query);
  }

  @Post('hazard-classifications')
  @RequirePermissions('catalog:manage')
  createHazardClassification(
    @Body(zodPipe(createWasteHazardClassificationSchema)) body: CreateWasteHazardClassificationInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createHazardClassification(body, this.access(access), requestMeta(request!));
  }

  @Patch('hazard-classifications/:id')
  @RequirePermissions('catalog:manage')
  updateHazardClassification(
    @Param('id') id: string,
    @Body(zodPipe(updateWasteHazardClassificationSchema)) body: UpdateWasteHazardClassificationInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.updateHazardClassification(id, body, this.access(access), requestMeta(request!));
  }

  @Delete('hazard-classifications/:id')
  @RequirePermissions('catalog:manage')
  deleteHazardClassification(@Param('id') id: string, @Access() access?: AccessContext, @Req() request?: Request) {
    return this.catalog.deleteHazardClassification(id, this.access(access), requestMeta(request!));
  }

  @Get('properties')
  @RequirePermissions('catalog:read')
  listProperties(@Query(zodPipe(catalogFilterSchema)) query: CatalogFilterInput) {
    return this.catalog.listProperties(query);
  }

  @Post('properties')
  @RequirePermissions('catalog:manage')
  createProperty(
    @Body(zodPipe(createWastePropertySchema)) body: CreateWastePropertyInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createProperty(body, this.access(access), requestMeta(request!));
  }

  @Patch('properties/:id')
  @RequirePermissions('catalog:manage')
  updateProperty(
    @Param('id') id: string,
    @Body(zodPipe(updateWastePropertySchema)) body: UpdateWastePropertyInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.updateProperty(id, body, this.access(access), requestMeta(request!));
  }

  @Delete('properties/:id')
  @RequirePermissions('catalog:manage')
  deleteProperty(@Param('id') id: string, @Access() access?: AccessContext, @Req() request?: Request) {
    return this.catalog.deleteProperty(id, this.access(access), requestMeta(request!));
  }

  @Get('measurement-units')
  @RequirePermissions('catalog:read')
  listMeasurementUnits(@Query(zodPipe(catalogFilterSchema)) query: CatalogFilterInput) {
    return this.catalog.listMeasurementUnits(query);
  }

  @Post('measurement-units')
  @RequirePermissions('catalog:manage')
  createMeasurementUnit(
    @Body(zodPipe(createMeasurementUnitSchema)) body: CreateMeasurementUnitInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createMeasurementUnit(body, this.access(access), requestMeta(request!));
  }

  @Patch('measurement-units/:code')
  @RequirePermissions('catalog:manage')
  updateMeasurementUnit(
    @Param('code') code: string,
    @Body(zodPipe(updateMeasurementUnitSchema)) body: UpdateMeasurementUnitInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.updateMeasurementUnit(code, body, this.access(access), requestMeta(request!));
  }

  @Delete('measurement-units/:code')
  @RequirePermissions('catalog:manage')
  deleteMeasurementUnit(@Param('code') code: string, @Access() access?: AccessContext, @Req() request?: Request) {
    return this.catalog.deleteMeasurementUnit(code, this.access(access), requestMeta(request!));
  }

  @Get('treatment-methods')
  @RequirePermissions('catalog:read')
  listTreatmentMethods(@Query(zodPipe(catalogFilterSchema)) query: CatalogFilterInput) {
    return this.catalog.listTreatmentMethods(query);
  }

  @Post('treatment-methods')
  @RequirePermissions('catalog:manage')
  createTreatmentMethod(
    @Body(zodPipe(createTreatmentMethodSchema)) body: CreateTreatmentMethodInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createTreatmentMethod(body, this.access(access), requestMeta(request!));
  }

  @Patch('treatment-methods/:id')
  @RequirePermissions('catalog:manage')
  updateTreatmentMethod(
    @Param('id') id: string,
    @Body(zodPipe(updateTreatmentMethodSchema)) body: UpdateTreatmentMethodInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.updateTreatmentMethod(id, body, this.access(access), requestMeta(request!));
  }

  @Delete('treatment-methods/:id')
  @RequirePermissions('catalog:manage')
  deleteTreatmentMethod(@Param('id') id: string, @Access() access?: AccessContext, @Req() request?: Request) {
    return this.catalog.deleteTreatmentMethod(id, this.access(access), requestMeta(request!));
  }

  @Get('waste-codes')
  @RequirePermissions('catalog:read')
  listWasteCodes(@Query(zodPipe(wasteCodeFilterSchema)) query: WasteCodeFilterInput) {
    return this.catalog.listWasteCodes(query);
  }

  @Post('waste-codes')
  @RequirePermissions('catalog:manage')
  createWasteCode(
    @Body(zodPipe(createWasteCodeSchema)) body: CreateWasteCodeInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createWasteCode(body, this.access(access), requestMeta(request!));
  }

  @Patch('waste-codes/:id')
  @RequirePermissions('catalog:manage')
  updateWasteCode(
    @Param('id') id: string,
    @Body(zodPipe(updateWasteCodeSchema)) body: UpdateWasteCodeInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.updateWasteCode(id, body, this.access(access), requestMeta(request!));
  }

  @Delete('waste-codes/:id')
  @RequirePermissions('catalog:manage')
  deleteWasteCode(@Param('id') id: string, @Access() access?: AccessContext, @Req() request?: Request) {
    return this.catalog.deleteWasteCode(id, this.access(access), requestMeta(request!));
  }

  @Get('rules')
  @RequirePermissions('catalog:read')
  listRules(@Query(zodPipe(catalogRuleFilterSchema)) query: CatalogRuleFilterInput) {
    return this.catalog.listRules(query);
  }

  @Post('rules')
  @RequirePermissions('catalog:manage')
  createRule(
    @Body(zodPipe(createCatalogRuleSchema)) body: CreateCatalogRuleInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createRule(body, this.access(access), requestMeta(request!));
  }

  @Post('rules/:id/versions')
  @RequirePermissions('catalog:manage')
  createRuleVersion(
    @Param('id') id: string,
    @Body(zodPipe(createCatalogRuleVersionSchema)) body: CreateCatalogRuleVersionInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.createRuleVersion(id, body, this.access(access), requestMeta(request!));
  }

  @Patch('rules/:id')
  @RequirePermissions('catalog:manage')
  updateRule(
    @Param('id') id: string,
    @Body(zodPipe(updateCatalogRuleSchema)) body: UpdateCatalogRuleInput,
    @Access() access?: AccessContext,
    @Req() request?: Request,
  ) {
    return this.catalog.updateRule(id, body, this.access(access), requestMeta(request!));
  }

  @Delete('rules/:id')
  @RequirePermissions('catalog:manage')
  deleteRule(@Param('id') id: string, @Access() access?: AccessContext, @Req() request?: Request) {
    return this.catalog.deleteRule(id, this.access(access), requestMeta(request!));
  }

  private access(context?: AccessContext): AccessContext {
    if (!context) throw new Error('Access context unavailable');
    return context;
  }
}
