/*
  Warnings:

  - A unique constraint covering the columns `[collectionPlanId,idempotencyKey]` on the table `CollectionAssignment` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[collectionPlanId,idempotencyKey]` on the table `CollectionEvent` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[transportAssignmentId,idempotencyKey]` on the table `GpsLocation` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[collectionAssignmentId,idempotencyKey]` on the table `GpsLocation` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[organizationId,idempotencyKey]` on the table `Incident` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[manifestId,idempotencyKey]` on the table `TransportAssignment` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'COLLECTION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'COLLECTION_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'TRANSPORT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'TRANSPORT_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'DRIVER_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'DRIVER_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'VEHICLE_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'VEHICLE_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'GPS_RECORDED';
ALTER TYPE "AuditAction" ADD VALUE 'INCIDENT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'INCIDENT_UPDATED';

-- AlterTable
ALTER TABLE "CollectionAssignment" ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CollectionEvent" ADD COLUMN     "idempotencyKey" TEXT;

-- AlterTable
ALTER TABLE "CollectionPlan" ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "DriverProfile" ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "GpsLocation" ADD COLUMN     "collectionAssignmentId" TEXT,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "transportAssignmentId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Incident" ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "resolutionNotes" TEXT,
ADD COLUMN     "resolvedAt" TIMESTAMP(3),
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TransportAssignment" ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "isDemo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "CollectionAssignment_collectionPlanId_idempotencyKey_key" ON "CollectionAssignment"("collectionPlanId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "CollectionEvent_collectionPlanId_idempotencyKey_key" ON "CollectionEvent"("collectionPlanId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "GpsLocation_collectionAssignmentId_recordedAt_idx" ON "GpsLocation"("collectionAssignmentId", "recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "GpsLocation_transportAssignmentId_idempotencyKey_key" ON "GpsLocation"("transportAssignmentId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "GpsLocation_collectionAssignmentId_idempotencyKey_key" ON "GpsLocation"("collectionAssignmentId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Incident_organizationId_idempotencyKey_key" ON "Incident"("organizationId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "TransportAssignment_manifestId_idempotencyKey_key" ON "TransportAssignment"("manifestId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "GpsLocation" ADD CONSTRAINT "GpsLocation_collectionAssignmentId_fkey" FOREIGN KEY ("collectionAssignmentId") REFERENCES "CollectionAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
