ALTER TYPE "InvoiceStatus" ADD VALUE 'APPROVED';
ALTER TYPE "InvoiceStatus" ADD VALUE 'REJECTED';

CREATE TYPE "InvoiceReviewAction" AS ENUM ('CORRECTED', 'APPROVED', 'REJECTED', 'REOPENED');

ALTER TABLE "Invoice"
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "documentHash" TEXT,
  ADD COLUMN "approvedDocumentHash" TEXT,
  ADD COLUMN "approvedNumberKey" TEXT;

CREATE UNIQUE INDEX "Invoice_approvedDocumentHash_key" ON "Invoice"("approvedDocumentHash");
CREATE UNIQUE INDEX "Invoice_supplierId_approvedNumberKey_key" ON "Invoice"("supplierId", "approvedNumberKey");

CREATE TABLE "InvoiceReviewEvent" (
  "id" UUID NOT NULL,
  "invoiceId" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "action" "InvoiceReviewAction" NOT NULL,
  "invoiceVersion" INTEGER NOT NULL,
  "reason" TEXT,
  "snapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceReviewEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InvoiceReviewEvent_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "InvoiceReviewEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "InvoiceReviewEvent_invoiceId_createdAt_idx" ON "InvoiceReviewEvent"("invoiceId", "createdAt");
CREATE INDEX "InvoiceReviewEvent_actorId_idx" ON "InvoiceReviewEvent"("actorId");
