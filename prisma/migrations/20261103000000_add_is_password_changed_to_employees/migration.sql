-- AlterTable: Add is_password_changed to employees
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "is_password_changed" BOOLEAN NOT NULL DEFAULT false;

