-- AlterTable
ALTER TABLE "InspectionEvent" ADD COLUMN "scopeId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "InspectionEvent_entityType_scopeId_idempotencyKey_key" ON "InspectionEvent"("entityType", "scopeId", "idempotencyKey");
