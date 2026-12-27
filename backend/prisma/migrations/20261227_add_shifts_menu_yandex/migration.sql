-- Non-destructive migration for per-branch menu, 2 shifts per day, cash before/after, and Yandex (35% deduction)

CREATE TABLE IF NOT EXISTS "branch_menu_items" (
  "id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "name_ru" TEXT NOT NULL,
  "name_ar" TEXT NOT NULL,
  "name_en" TEXT NOT NULL,
  "price" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_menu_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branch_menu_items_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "branch_menu_items_branch_id_is_active_idx" ON "branch_menu_items"("branch_id", "is_active");

ALTER TABLE "DailyCashflow" ADD COLUMN IF NOT EXISTS "shift_number" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "DailyCashflow" ADD COLUMN IF NOT EXISTS "cash_before_shift" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "DailyCashflow" ADD COLUMN IF NOT EXISTS "cash_after_shift" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "DailyCashflow" ADD COLUMN IF NOT EXISTS "cash_delta" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "DailyCashflow" ADD COLUMN IF NOT EXISTS "yandex_gross" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "DailyCashflow" ADD COLUMN IF NOT EXISTS "yandex_net" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "DailyCashflow" ADD COLUMN IF NOT EXISTS "sales_total" DOUBLE PRECISION NOT NULL DEFAULT 0;

DROP INDEX IF EXISTS "DailyCashflow_branchId_businessDate_key";
CREATE UNIQUE INDEX IF NOT EXISTS "DailyCashflow_branchId_businessDate_shift_number_key"
  ON "DailyCashflow"("branchId", "businessDate", "shift_number");

CREATE TABLE IF NOT EXISTS "shift_sale_items" (
  "id" TEXT NOT NULL,
  "cashflow_id" TEXT NOT NULL,
  "menu_item_id" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unit_price" DOUBLE PRECISION NOT NULL,
  "line_total" DOUBLE PRECISION NOT NULL,
  CONSTRAINT "shift_sale_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "shift_sale_items_cashflow_id_fkey" FOREIGN KEY ("cashflow_id") REFERENCES "DailyCashflow"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "shift_sale_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "branch_menu_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "shift_sale_items_cashflow_id_idx" ON "shift_sale_items"("cashflow_id");
