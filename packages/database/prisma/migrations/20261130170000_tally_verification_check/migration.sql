CREATE TYPE "TallyVerificationOutcome" AS ENUM ('VOUCHER_FOUND', 'NOT_CONFIRMED', 'CHECK_FAILED');

CREATE TABLE "TallyVerificationCheck" (
    "id" UUID NOT NULL,
    "attemptId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "outcome" "TallyVerificationOutcome" NOT NULL,
    "code" TEXT,
    "voucherId" TEXT,
    CONSTRAINT "TallyVerificationCheck_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TallyVerificationCheck_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "TallyPurchaseAttempt"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "TallyVerificationCheck_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "TallyVerificationCheck_attemptId_checkedAt_id_idx" ON "TallyVerificationCheck"("attemptId", "checkedAt", "id");
CREATE INDEX "TallyVerificationCheck_actorId_idx" ON "TallyVerificationCheck"("actorId");
