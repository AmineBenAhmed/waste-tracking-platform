-- CreateEnum
CREATE TYPE "CatalogRuleScope" AS ENUM ('GLOBAL', 'CATEGORY', 'SUBCATEGORY', 'WASTE_CODE', 'TREATMENT_METHOD');

-- CreateTable
CREATE TABLE "CatalogRule" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "nameFr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "description" TEXT,
    "scope" "CatalogRuleScope" NOT NULL,
    "targetId" TEXT,
    "ruleConfig" JSONB NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDemo" BOOLEAN NOT NULL DEFAULT true,
    "source" TEXT NOT NULL DEFAULT 'DEMO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CatalogRule_scope_targetId_isActive_idx" ON "CatalogRule"("scope", "targetId", "isActive");

-- CreateIndex
CREATE INDEX "CatalogRule_effectiveFrom_effectiveTo_idx" ON "CatalogRule"("effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogRule_code_version_key" ON "CatalogRule"("code", "version");
