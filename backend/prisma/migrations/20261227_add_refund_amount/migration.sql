-- Non-destructive migration for refund_amount (Возврат) on DailyCashflow
ALTER TABLE "DailyCashflow" ADD COLUMN IF NOT EXISTS "refund_amount" DOUBLE PRECISION NOT NULL DEFAULT 0;
