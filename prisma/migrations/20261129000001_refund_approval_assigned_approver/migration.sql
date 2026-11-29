ALTER TABLE "public"."refund_approvals"
  ADD COLUMN IF NOT EXISTS "assigned_approver_id" BIGINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'refund_approvals_assigned_approver_id_fkey'
  ) THEN
    ALTER TABLE "public"."refund_approvals"
      ADD CONSTRAINT "refund_approvals_assigned_approver_id_fkey"
      FOREIGN KEY ("assigned_approver_id") REFERENCES "public"."employees"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "refund_approvals_assigned_approver_id_decision_idx"
  ON "public"."refund_approvals"("assigned_approver_id", "decision");

COMMENT ON COLUMN "public"."refund_approvals"."assigned_approver_id"
  IS 'Explicitly assigned eligible employee designated to approve/reject this approval level.';
