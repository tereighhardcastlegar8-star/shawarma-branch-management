-- Non-destructive migration: add category to branch_menu_items
ALTER TABLE "branch_menu_items" ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'LAVASH';

UPDATE "branch_menu_items"
SET "category" = 'PITA'
WHERE LOWER("name_ru") LIKE '%пит%';

UPDATE "branch_menu_items"
SET "category" = 'PLATE'
WHERE LOWER("name_ru") LIKE '%тарел%';
