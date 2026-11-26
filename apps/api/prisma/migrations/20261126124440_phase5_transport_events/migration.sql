-- CreateTable
CREATE TABLE "TransportEvent" (
    "id" TEXT NOT NULL,
    "transportAssignmentId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransportEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TransportEvent_transportAssignmentId_createdAt_idx" ON "TransportEvent"("transportAssignmentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TransportEvent_transportAssignmentId_idempotencyKey_key" ON "TransportEvent"("transportAssignmentId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "TransportEvent" ADD CONSTRAINT "TransportEvent_transportAssignmentId_fkey" FOREIGN KEY ("transportAssignmentId") REFERENCES "TransportAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportEvent" ADD CONSTRAINT "TransportEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
