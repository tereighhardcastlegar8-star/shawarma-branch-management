-- Non-destructive migration for Daily Tasks (Ежедневные задачи)
CREATE TABLE IF NOT EXISTS "daily_tasks" (
  "id" TEXT NOT NULL,
  "branch_id" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "reminder_interval_minutes" INTEGER NOT NULL DEFAULT 15,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "daily_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "daily_tasks_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "daily_tasks_branch_id_is_active_idx" ON "daily_tasks"("branch_id", "is_active");

CREATE TABLE IF NOT EXISTS "daily_task_completions" (
  "id" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "branch_id" TEXT NOT NULL,
  "business_date" TEXT NOT NULL,
  "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "daily_task_completions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "daily_task_completions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "daily_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "daily_task_completions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "daily_task_completions_task_id_branch_id_business_date_key"
  ON "daily_task_completions"("task_id", "branch_id", "business_date");
CREATE INDEX IF NOT EXISTS "daily_task_completions_business_date_idx" ON "daily_task_completions"("business_date");
