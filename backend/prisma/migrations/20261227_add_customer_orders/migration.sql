-- Non-destructive migration for CustomerOrder (POS menu orders saved to cashflow)

DO $$ BEGIN
  CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'YANDEX');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "customer_orders" (
  "id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "business_date" TEXT NOT NULL,
  "shift_number" INTEGER NOT NULL DEFAULT 1,
  "payment_method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
  "total_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "yandex_net" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "customer_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "customer_orders_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "customer_orders_branch_id_business_date_shift_number_idx"
  ON "customer_orders"("branch_id", "business_date", "shift_number");

CREATE TABLE IF NOT EXISTS "customer_order_items" (
  "id" TEXT NOT NULL,
  "customer_order_id" TEXT NOT NULL,
  "menu_item_id" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unit_price" DOUBLE PRECISION NOT NULL,
  "line_total" DOUBLE PRECISION NOT NULL,
  CONSTRAINT "customer_order_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "customer_order_items_customer_order_id_fkey" FOREIGN KEY ("customer_order_id") REFERENCES "customer_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "customer_order_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "branch_menu_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "customer_order_items_customer_order_id_idx"
  ON "customer_order_items"("customer_order_id");
