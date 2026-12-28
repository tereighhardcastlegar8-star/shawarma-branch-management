-- Non-destructive migration for hidden admin support
ALTER TABLE "AdminUser" ADD COLUMN IF NOT EXISTS "is_hidden" BOOLEAN NOT NULL DEFAULT false;
