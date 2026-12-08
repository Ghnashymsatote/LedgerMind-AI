CREATE TYPE "TallyPurchaseStatus" AS ENUM ('PENDING', 'CREATED', 'REJECTED', 'UNKNOWN');

CREATE TABLE "TallyPurchaseAttempt" (
    "id" UUID NOT NULL,
    "invoiceId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "invoiceVersion" INTEGER NOT NULL,
    "company" TEXT NOT NULL,
    "party" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "referenceKey" TEXT NOT NULL,
    "voucherDate" TEXT NOT NULL,
    "status" "TallyPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "code" TEXT,
    "voucherId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "TallyPurchaseAttempt_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TallyPurchaseAttempt_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TallyPurchaseAttempt_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "TallyPurchaseAttempt_invoiceId_createdAt_id_idx" ON "TallyPurchaseAttempt"("invoiceId", "createdAt", "id");
CREATE INDEX "TallyPurchaseAttempt_actorId_idx" ON "TallyPurchaseAttempt"("actorId");
CREATE UNIQUE INDEX "TallyPurchaseAttempt_active_invoice" ON "TallyPurchaseAttempt"("invoiceId") WHERE "status" <> 'REJECTED';
CREATE UNIQUE INDEX "TallyPurchaseAttempt_active_reference" ON "TallyPurchaseAttempt"("company", "referenceKey") WHERE "status" <> 'REJECTED';
