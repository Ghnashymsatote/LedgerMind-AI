CREATE TYPE "TallySyncJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'NEEDS_VERIFICATION');

CREATE TABLE "TallySyncJob" (
  "id" UUID NOT NULL,
  "invoiceId" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "invoiceVersion" INTEGER NOT NULL,
  "company" TEXT NOT NULL,
  "status" "TallySyncJobStatus" NOT NULL DEFAULT 'QUEUED',
  "runId" UUID,
  "error" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "TallySyncJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TallySyncJob_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TallySyncJob_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "TallySyncJob_invoiceId_createdAt_id_idx" ON "TallySyncJob"("invoiceId", "createdAt", "id");
CREATE INDEX "TallySyncJob_status_id_idx" ON "TallySyncJob"("status", "id");
CREATE UNIQUE INDEX "TallySyncJob_one_active_per_invoice" ON "TallySyncJob"("invoiceId")
  WHERE "status" IN ('QUEUED', 'PROCESSING');
