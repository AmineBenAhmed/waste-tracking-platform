export const wasteCodeStatuses = ['DRAFT', 'ACTIVE', 'DEPRECATED'] as const;
export type WasteCodeStatus = (typeof wasteCodeStatuses)[number];

export const catalogRuleScopes = ['GLOBAL', 'CATEGORY', 'SUBCATEGORY', 'WASTE_CODE', 'TREATMENT_METHOD'] as const;
export type CatalogRuleScope = (typeof catalogRuleScopes)[number];
