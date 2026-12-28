-- Non-destructive migration for split payment (Cash + Card / MIXED)
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'MIXED';
ALTER TABLE "customer_orders" ADD COLUMN IF NOT EXISTS "cash_paid" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "customer_orders" ADD COLUMN IF NOT EXISTS "card_paid" DOUBLE PRECISION NOT NULL DEFAULT 0;
