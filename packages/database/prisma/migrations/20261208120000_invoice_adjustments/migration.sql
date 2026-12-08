ALTER TABLE "Invoice"
  ADD COLUMN "discountAmount" DECIMAL(18,2),
  ADD COLUMN "roundingAdjustment" DECIMAL(18,2);
