import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, type Prisma } from '../generated/prisma/client';
import type { CatalogRuleScope } from '@wtp/shared-types';
import type {
  CatalogFilterInput,
  CatalogRuleFilterInput,
  CreateCatalogRuleInput,
  CreateCatalogRuleVersionInput,
  CreateMeasurementUnitInput,
  CreateTreatmentMethodInput,
  CreateWasteCategoryInput,
  CreateWasteCodeInput,
  CreateWasteHazardClassificationInput,
  CreateWastePropertyInput,
  CreateWasteSubcategoryInput,
  UpdateCatalogRuleInput,
  UpdateMeasurementUnitInput,
  UpdateTreatmentMethodInput,
  UpdateWasteCategoryInput,
  UpdateWasteCodeInput,
  UpdateWasteHazardClassificationInput,
  UpdateWastePropertyInput,
  UpdateWasteSubcategoryInput,
  WasteCodeFilterInput,
} from '@wtp/shared-validation';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../common/prisma/prisma.service';
import { OutboxService } from '../common/outbox/outbox.service';
import type { AccessContext } from '../identity/access/access.types';
import type { RequestMeta } from '../identity/auth/auth.service';

type CatalogClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  private assertGovernment(context: AccessContext): void {
    if (context.governmentRoles.length === 0) throw new ForbiddenException('Government role required');
  }

  private response<T>(items: T[], total: number, query: { page: number; pageSize: number }) {
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  private async record(
    client: CatalogClient,
    context: AccessContext,
    meta: RequestMeta,
    action: AuditAction,
    entityType: string,
    entityId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.audit.log(client, {
      action,
      entityType,
      entityId,
      actorId: context.user.id,
      ...meta,
    });
    await this.outbox.write(client, {
      aggregateType: entityType,
      aggregateId: entityId,
      eventType,
      payload: payload as Prisma.InputJsonValue,
    });
  }

  private async requireCategory(id: string) {
    const category = await this.prisma.wasteCategory.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('Waste category not found');
    return category;
  }

  private async requireSubcategory(id: string) {
    const subcategory = await this.prisma.wasteSubcategory.findUnique({ where: { id } });
    if (!subcategory) throw new NotFoundException('Waste subcategory not found');
    return subcategory;
  }

  private async requireHazardClassification(id: string) {
    const classification = await this.prisma.wasteHazardClassification.findUnique({ where: { id } });
    if (!classification) throw new NotFoundException('Hazard classification not found');
    return classification;
  }

  private async requireProperty(id: string) {
    const property = await this.prisma.wasteProperty.findUnique({ where: { id } });
    if (!property) throw new NotFoundException('Waste property not found');
    return property;
  }

  private async requireTreatmentMethod(id: string) {
    const method = await this.prisma.treatmentMethod.findUnique({ where: { id } });
    if (!method) throw new NotFoundException('Treatment method not found');
    return method;
  }

  private async requireWasteCode(id: string) {
    const wasteCode = await this.prisma.wasteCode.findUnique({ where: { id } });
    if (!wasteCode) throw new NotFoundException('Waste code not found');
    return wasteCode;
  }

  private async requireRule(id: string) {
    const rule = await this.prisma.catalogRule.findUnique({ where: { id } });
    if (!rule) throw new NotFoundException('Catalog rule not found');
    return rule;
  }

  private async assertPropertyIds(propertyIds: string[]): Promise<void> {
    const uniqueIds = [...new Set(propertyIds)];
    const count = await this.prisma.wasteProperty.count({ where: { id: { in: uniqueIds } } });
    if (count !== uniqueIds.length) throw new BadRequestException('Unknown waste property identifier');
  }

  private async assertTarget(scope: CatalogRuleScope, targetId: string | null | undefined): Promise<void> {
    if (scope === 'GLOBAL') {
      if (targetId) throw new BadRequestException('Global rules must not have a target');
      return;
    }
    if (!targetId) throw new BadRequestException('A target is required for this rule scope');
    if (scope === 'CATEGORY') await this.requireCategory(targetId);
    if (scope === 'SUBCATEGORY') await this.requireSubcategory(targetId);
    if (scope === 'WASTE_CODE') await this.requireWasteCode(targetId);
    if (scope === 'TREATMENT_METHOD') await this.requireTreatmentMethod(targetId);
  }

  async listCategories(query: CatalogFilterInput) {
    const where: Prisma.WasteCategoryWhereInput = query.includeDemo ? {} : { isDemo: false };
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { nameFr: { contains: query.search, mode: 'insensitive' } },
        { nameEn: { contains: query.search, mode: 'insensitive' } },
        { nameAr: { contains: query.search } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.wasteCategory.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.wasteCategory.count({ where }),
    ]);
    return this.response(items, total, query);
  }

  async createCategory(input: CreateWasteCategoryInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    if (input.parentId) await this.requireCategory(input.parentId);
    if (await this.prisma.wasteCategory.findUnique({ where: { code: input.code } })) {
      throw new ConflictException('Waste category code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.wasteCategory.create({ data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_CREATED, 'waste_category', created.id, 'catalog.category.created', {
        code: created.code,
        isDemo: created.isDemo,
      });
      return created;
    });
  }

  async updateCategory(id: string, input: UpdateWasteCategoryInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    const existing = await this.requireCategory(id);
    if (input.parentId === id) throw new BadRequestException('A category cannot be its own parent');
    if (input.parentId) await this.requireCategory(input.parentId);
    if (input.code && input.code !== existing.code) {
      const duplicate = await this.prisma.wasteCategory.findUnique({ where: { code: input.code } });
      if (duplicate) throw new ConflictException('Waste category code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.wasteCategory.update({ where: { id }, data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'waste_category', id, 'catalog.category.updated', {
        code: updated.code,
      });
      return updated;
    });
  }

  async deleteCategory(id: string, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.requireCategory(id);
    const [children, subcategories] = await Promise.all([
      this.prisma.wasteCategory.count({ where: { parentId: id } }),
      this.prisma.wasteSubcategory.count({ where: { categoryId: id } }),
    ]);
    if (children > 0 || subcategories > 0) throw new ConflictException('Category is still referenced');
    return this.prisma.$transaction(async (tx) => {
      await tx.wasteCategory.delete({ where: { id } });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'waste_category', id, 'catalog.category.deleted', { id });
      return { deleted: true };
    });
  }

  async listSubcategories(query: CatalogFilterInput) {
    const where: Prisma.WasteSubcategoryWhereInput = query.includeDemo ? {} : { isDemo: false };
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { nameFr: { contains: query.search, mode: 'insensitive' } },
        { nameEn: { contains: query.search, mode: 'insensitive' } },
        { nameAr: { contains: query.search } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.wasteSubcategory.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.wasteSubcategory.count({ where }),
    ]);
    return this.response(items, total, query);
  }

  async createSubcategory(input: CreateWasteSubcategoryInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.requireCategory(input.categoryId);
    const duplicate = await this.prisma.wasteSubcategory.findUnique({
      where: { categoryId_code: { categoryId: input.categoryId, code: input.code } },
    });
    if (duplicate) throw new ConflictException('Waste subcategory code already exists in this category');
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.wasteSubcategory.create({ data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_CREATED, 'waste_subcategory', created.id, 'catalog.subcategory.created', {
        code: created.code,
        categoryId: created.categoryId,
      });
      return created;
    });
  }

  async updateSubcategory(id: string, input: UpdateWasteSubcategoryInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    const existing = await this.requireSubcategory(id);
    const categoryId = input.categoryId ?? existing.categoryId;
    const code = input.code ?? existing.code;
    if (input.categoryId) await this.requireCategory(input.categoryId);
    if (input.code || input.categoryId) {
      const duplicate = await this.prisma.wasteSubcategory.findUnique({
        where: { categoryId_code: { categoryId, code } },
      });
      if (duplicate && duplicate.id !== id) throw new ConflictException('Waste subcategory code already exists in this category');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.wasteSubcategory.update({ where: { id }, data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'waste_subcategory', id, 'catalog.subcategory.updated', {
        code: updated.code,
      });
      return updated;
    });
  }

  async deleteSubcategory(id: string, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.requireSubcategory(id);
    const [wasteCodes, treatments] = await Promise.all([
      this.prisma.wasteCode.count({ where: { subcategoryId: id } }),
      this.prisma.treatmentMethod.count({ where: { subcategoryId: id } }),
    ]);
    if (wasteCodes > 0 || treatments > 0) throw new ConflictException('Subcategory is still referenced');
    return this.prisma.$transaction(async (tx) => {
      await tx.wasteSubcategory.delete({ where: { id } });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'waste_subcategory', id, 'catalog.subcategory.deleted', { id });
      return { deleted: true };
    });
  }

  async listHazardClassifications(query: CatalogFilterInput) {
    const where: Prisma.WasteHazardClassificationWhereInput = query.includeDemo ? {} : { isDemo: false };
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { labelFr: { contains: query.search, mode: 'insensitive' } },
        { labelEn: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.wasteHazardClassification.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.wasteHazardClassification.count({ where }),
    ]);
    return this.response(items, total, query);
  }

  async createHazardClassification(
    input: CreateWasteHazardClassificationInput,
    context: AccessContext,
    meta: RequestMeta,
  ) {
    this.assertGovernment(context);
    if (await this.prisma.wasteHazardClassification.findUnique({ where: { code: input.code } })) {
      throw new ConflictException('Hazard classification code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.wasteHazardClassification.create({ data: input });
      await this.record(
        tx,
        context,
        meta,
        AuditAction.CATALOG_CREATED,
        'waste_hazard_classification',
        created.id,
        'catalog.hazard_classification.created',
        { code: created.code },
      );
      return created;
    });
  }

  async updateHazardClassification(
    id: string,
    input: UpdateWasteHazardClassificationInput,
    context: AccessContext,
    meta: RequestMeta,
  ) {
    this.assertGovernment(context);
    await this.requireHazardClassification(id);
    if (input.code) {
      const duplicate = await this.prisma.wasteHazardClassification.findUnique({ where: { code: input.code } });
      if (duplicate && duplicate.id !== id) throw new ConflictException('Hazard classification code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.wasteHazardClassification.update({ where: { id }, data: input });
      await this.record(
        tx,
        context,
        meta,
        AuditAction.CATALOG_UPDATED,
        'waste_hazard_classification',
        id,
        'catalog.hazard_classification.updated',
        { code: updated.code },
      );
      return updated;
    });
  }

  async deleteHazardClassification(id: string, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.requireHazardClassification(id);
    if (await this.prisma.wasteCode.count({ where: { hazardClassificationId: id } })) {
      throw new ConflictException('Hazard classification is still referenced');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.wasteHazardClassification.delete({ where: { id } });
      await this.record(
        tx,
        context,
        meta,
        AuditAction.CATALOG_UPDATED,
        'waste_hazard_classification',
        id,
        'catalog.hazard_classification.deleted',
        { id },
      );
      return { deleted: true };
    });
  }

  async listProperties(query: CatalogFilterInput) {
    const where: Prisma.WastePropertyWhereInput = {};
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { labelFr: { contains: query.search, mode: 'insensitive' } },
        { labelEn: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.wasteProperty.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.wasteProperty.count({ where }),
    ]);
    return this.response(items, total, query);
  }

  async createProperty(input: CreateWastePropertyInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    if (await this.prisma.wasteProperty.findUnique({ where: { code: input.code } })) {
      throw new ConflictException('Waste property code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.wasteProperty.create({ data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_CREATED, 'waste_property', created.id, 'catalog.property.created', {
        code: created.code,
      });
      return created;
    });
  }

  async updateProperty(id: string, input: UpdateWastePropertyInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.requireProperty(id);
    if (input.code) {
      const duplicate = await this.prisma.wasteProperty.findUnique({ where: { code: input.code } });
      if (duplicate && duplicate.id !== id) throw new ConflictException('Waste property code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.wasteProperty.update({ where: { id }, data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'waste_property', id, 'catalog.property.updated', {
        code: updated.code,
      });
      return updated;
    });
  }

  async deleteProperty(id: string, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.requireProperty(id);
    if (await this.prisma.wasteCodeProperty.count({ where: { propertyId: id } })) {
      throw new ConflictException('Waste property is still referenced');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.wasteProperty.delete({ where: { id } });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'waste_property', id, 'catalog.property.deleted', { id });
      return { deleted: true };
    });
  }

  async listMeasurementUnits(query: CatalogFilterInput) {
    const where: Prisma.MeasurementUnitWhereInput = {};
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { labelFr: { contains: query.search, mode: 'insensitive' } },
        { labelEn: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.measurementUnit.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.measurementUnit.count({ where }),
    ]);
    return this.response(items, total, query);
  }

  async createMeasurementUnit(input: CreateMeasurementUnitInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    if (await this.prisma.measurementUnit.findUnique({ where: { code: input.code } })) {
      throw new ConflictException('Measurement unit code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.measurementUnit.create({ data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_CREATED, 'measurement_unit', created.code, 'catalog.measurement_unit.created', {
        code: created.code,
      });
      return created;
    });
  }

  async updateMeasurementUnit(
    code: string,
    input: UpdateMeasurementUnitInput,
    context: AccessContext,
    meta: RequestMeta,
  ) {
    this.assertGovernment(context);
    const existing = await this.prisma.measurementUnit.findUnique({ where: { code } });
    if (!existing) throw new NotFoundException('Measurement unit not found');
    if (input.code && input.code !== code) {
      const duplicate = await this.prisma.measurementUnit.findUnique({ where: { code: input.code } });
      if (duplicate) throw new ConflictException('Measurement unit code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.measurementUnit.update({ where: { code }, data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'measurement_unit', updated.code, 'catalog.measurement_unit.updated', {
        code: updated.code,
      });
      return updated;
    });
  }

  async deleteMeasurementUnit(code: string, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.prisma.measurementUnit.findUniqueOrThrow({ where: { code } }).catch(() => {
      throw new NotFoundException('Measurement unit not found');
    });
    const references = await Promise.all([
      this.prisma.manifest.count({ where: { unitCode: code } }),
      this.prisma.collectionAssignment.count({ where: { unitCode: code } }),
      this.prisma.receptionRecord.count({ where: { unitCode: code } }),
      this.prisma.treatmentOperation.count({ where: { unitCode: code } }),
      this.prisma.finalDestinationRecord.count({ where: { unitCode: code } }),
    ]);
    if (references.some((count) => count > 0)) throw new ConflictException('Measurement unit is still referenced');
    return this.prisma.$transaction(async (tx) => {
      await tx.measurementUnit.delete({ where: { code } });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'measurement_unit', code, 'catalog.measurement_unit.deleted', {
        code,
      });
      return { deleted: true };
    });
  }

  async listTreatmentMethods(query: CatalogFilterInput) {
    const where: Prisma.TreatmentMethodWhereInput = query.includeDemo ? {} : { isDemo: false };
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { nameFr: { contains: query.search, mode: 'insensitive' } },
        { nameEn: { contains: query.search, mode: 'insensitive' } },
        { category: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.treatmentMethod.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.treatmentMethod.count({ where }),
    ]);
    return this.response(items, total, query);
  }

  async createTreatmentMethod(input: CreateTreatmentMethodInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    if (input.subcategoryId) await this.requireSubcategory(input.subcategoryId);
    if (await this.prisma.treatmentMethod.findUnique({ where: { code: input.code } })) {
      throw new ConflictException('Treatment method code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.treatmentMethod.create({ data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_CREATED, 'treatment_method', created.id, 'catalog.treatment_method.created', {
        code: created.code,
      });
      return created;
    });
  }

  async updateTreatmentMethod(
    id: string,
    input: UpdateTreatmentMethodInput,
    context: AccessContext,
    meta: RequestMeta,
  ) {
    this.assertGovernment(context);
    await this.requireTreatmentMethod(id);
    if (input.subcategoryId) await this.requireSubcategory(input.subcategoryId);
    if (input.code) {
      const duplicate = await this.prisma.treatmentMethod.findUnique({ where: { code: input.code } });
      if (duplicate && duplicate.id !== id) throw new ConflictException('Treatment method code already exists');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.treatmentMethod.update({ where: { id }, data: input });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'treatment_method', id, 'catalog.treatment_method.updated', {
        code: updated.code,
      });
      return updated;
    });
  }

  async deleteTreatmentMethod(id: string, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.requireTreatmentMethod(id);
    const [manifests, operations] = await Promise.all([
      this.prisma.manifest.count({ where: { expectedTreatmentMethodId: id } }),
      this.prisma.treatmentOperation.count({ where: { methodId: id } }),
    ]);
    if (manifests > 0 || operations > 0) throw new ConflictException('Treatment method is still referenced');
    return this.prisma.$transaction(async (tx) => {
      await tx.treatmentMethod.delete({ where: { id } });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'treatment_method', id, 'catalog.treatment_method.deleted', { id });
      return { deleted: true };
    });
  }

  async listWasteCodes(query: WasteCodeFilterInput) {
    const where: Prisma.WasteCodeWhereInput = query.includeDemo ? {} : { isDemo: false };
    if (query.status) where.status = query.status;
    if (query.subcategoryId) where.subcategoryId = query.subcategoryId;
    if (query.hazardClassificationId) where.hazardClassificationId = query.hazardClassificationId;
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { nameFr: { contains: query.search, mode: 'insensitive' } },
        { nameEn: { contains: query.search, mode: 'insensitive' } },
        { nameAr: { contains: query.search } },
      ];
    }
    const [items, total] = await Promise.all([
      this.prisma.wasteCode.findMany({
        where,
        include: { properties: { include: { property: true } } },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.wasteCode.count({ where }),
    ]);
    return this.response(items, total, query);
  }

  async createWasteCode(input: CreateWasteCodeInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    if (input.subcategoryId) await this.requireSubcategory(input.subcategoryId);
    if (input.hazardClassificationId) await this.requireHazardClassification(input.hazardClassificationId);
    await this.assertPropertyIds(input.propertyIds);
    if (await this.prisma.wasteCode.findUnique({ where: { code: input.code } })) {
      throw new ConflictException('Waste code already exists');
    }
    const { propertyIds, ...data } = input;
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.wasteCode.create({
        data: {
          ...data,
          properties: { create: propertyIds.map((propertyId) => ({ propertyId })) },
        },
      });
      await this.record(tx, context, meta, AuditAction.CATALOG_CREATED, 'waste_code', created.id, 'catalog.waste_code.created', {
        code: created.code,
        status: created.status,
        isDemo: created.isDemo,
      });
      return created;
    });
  }

  async updateWasteCode(id: string, input: UpdateWasteCodeInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    const existing = await this.requireWasteCode(id);
    if (input.subcategoryId) await this.requireSubcategory(input.subcategoryId);
    if (input.hazardClassificationId) await this.requireHazardClassification(input.hazardClassificationId);
    if (input.propertyIds) await this.assertPropertyIds(input.propertyIds);
    if (input.code) {
      const duplicate = await this.prisma.wasteCode.findUnique({ where: { code: input.code } });
      if (duplicate && duplicate.id !== id) throw new ConflictException('Waste code already exists');
    }
    if (input.isDemo === false && (input.source ?? existing.source) === 'DEMO') {
      throw new BadRequestException('Non-demo waste codes require an explicit source');
    }
    const { propertyIds, ...data } = input;
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.wasteCode.update({
        where: { id },
        data: {
          ...data,
          ...(propertyIds
            ? {
                properties: {
                  deleteMany: {},
                  create: propertyIds.map((propertyId) => ({ propertyId })),
                },
              }
            : {}),
        },
      });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'waste_code', id, 'catalog.waste_code.updated', {
        code: updated.code,
        status: updated.status,
      });
      return updated;
    });
  }

  async deleteWasteCode(id: string, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.requireWasteCode(id);
    const [manifests, authorizations] = await Promise.all([
      this.prisma.manifest.count({ where: { wasteCodeId: id } }),
      this.prisma.facilityAuthorizedWaste.count({ where: { wasteCodeId: id } }),
    ]);
    if (manifests > 0 || authorizations > 0) throw new ConflictException('Waste code is still referenced');
    return this.prisma.$transaction(async (tx) => {
      await tx.wasteCode.delete({ where: { id } });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'waste_code', id, 'catalog.waste_code.deleted', { id });
      return { deleted: true };
    });
  }

  async listRules(query: CatalogRuleFilterInput) {
    const where: Prisma.CatalogRuleWhereInput = query.includeDemo ? {} : { isDemo: false };
    if (query.search) {
      where.OR = [
        { code: { contains: query.search, mode: 'insensitive' } },
        { nameFr: { contains: query.search, mode: 'insensitive' } },
        { nameEn: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.code) where.code = query.code;
    if (query.scope) where.scope = query.scope;
    if (query.targetId) where.targetId = query.targetId;
    if (query.active !== undefined) where.isActive = query.active;
    const [items, total] = await Promise.all([
      this.prisma.catalogRule.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [{ code: 'asc' }, { version: 'desc' }],
      }),
      this.prisma.catalogRule.count({ where }),
    ]);
    return this.response(items, total, query);
  }

  async createRule(input: CreateCatalogRuleInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    await this.assertTarget(input.scope, input.targetId);
    const duplicate = await this.prisma.catalogRule.findUnique({
      where: { code_version: { code: input.code, version: 1 } },
    });
    if (duplicate) throw new ConflictException('Catalog rule code already has version 1');
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.catalogRule.create({
        data: {
          ...input,
          version: 1,
          ruleConfig: input.ruleConfig as Prisma.InputJsonValue,
          effectiveFrom: new Date(input.effectiveFrom),
          effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
        },
      });
      await this.record(tx, context, meta, AuditAction.CATALOG_CREATED, 'catalog_rule', created.id, 'catalog.rule.created', {
        code: created.code,
        version: created.version,
        scope: created.scope,
      });
      return created;
    });
  }

  async createRuleVersion(
    id: string,
    input: CreateCatalogRuleVersionInput,
    context: AccessContext,
    meta: RequestMeta,
  ) {
    this.assertGovernment(context);
    const current = await this.requireRule(id);
    if (new Date(input.effectiveFrom) <= current.effectiveFrom) {
      throw new BadRequestException('A new rule version must start after the current version');
    }
    const latest = await this.prisma.catalogRule.findFirst({
      where: { code: current.code },
      orderBy: { version: 'desc' },
    });
    const version = (latest?.version ?? current.version) + 1;
    return this.prisma.$transaction(async (tx) => {
      await tx.catalogRule.update({
        where: { id },
        data: { isActive: false, effectiveTo: current.effectiveTo ?? new Date(input.effectiveFrom) },
      });
      const created = await tx.catalogRule.create({
        data: {
          code: current.code,
          version,
          nameFr: input.nameFr ?? current.nameFr,
          nameEn: input.nameEn ?? current.nameEn,
          nameAr: input.nameAr ?? current.nameAr,
          description: input.description ?? current.description,
          scope: current.scope,
          targetId: current.targetId,
          ruleConfig: input.ruleConfig as Prisma.InputJsonValue,
          effectiveFrom: new Date(input.effectiveFrom),
          effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
          isActive: input.isActive,
          isDemo: current.isDemo,
          source: current.source,
        },
      });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'catalog_rule', id, 'catalog.rule.version_closed', {
        code: current.code,
        version: current.version,
      });
      await this.record(tx, context, meta, AuditAction.CATALOG_CREATED, 'catalog_rule', created.id, 'catalog.rule.version_created', {
        code: created.code,
        version: created.version,
        scope: created.scope,
      });
      return created;
    });
  }

  async updateRule(id: string, input: UpdateCatalogRuleInput, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    const existing = await this.requireRule(id);
    if (input.effectiveTo && new Date(input.effectiveTo) <= existing.effectiveFrom) {
      throw new BadRequestException('effectiveTo must be after effectiveFrom');
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.catalogRule.update({
        where: { id },
        data: {
          ...input,
          ...(input.effectiveTo !== undefined ? { effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null } : {}),
        },
      });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'catalog_rule', id, 'catalog.rule.updated', {
        code: updated.code,
        version: updated.version,
        isActive: updated.isActive,
      });
      return updated;
    });
  }

  async deleteRule(id: string, context: AccessContext, meta: RequestMeta) {
    this.assertGovernment(context);
    const rule = await this.requireRule(id);
    if (rule.isActive) throw new ConflictException('Deactivate the rule version before deleting it');
    return this.prisma.$transaction(async (tx) => {
      await tx.catalogRule.delete({ where: { id } });
      await this.record(tx, context, meta, AuditAction.CATALOG_UPDATED, 'catalog_rule', id, 'catalog.rule.deleted', {
        code: rule.code,
        version: rule.version,
      });
      return { deleted: true };
    });
  }
}
