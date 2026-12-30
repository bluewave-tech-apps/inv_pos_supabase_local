-- =============================================================================
-- Migration: 20261130000002_dashboard_notification_receipts
-- Feature: 021-company-dashboard-api (Migration B)
-- Description: Add app_notifications.severity, create per-employee
--              app_notification_receipts with ENABLE + FORCE ROW LEVEL SECURITY,
--              and tighten p_app_notifications_update policy so broadcast rows
--              cannot be mutated globally by individual employees.
-- =============================================================================

ALTER TABLE public.app_notifications
  ADD COLUMN IF NOT EXISTS severity VARCHAR(20) NOT NULL DEFAULT 'INFO';

CREATE TABLE IF NOT EXISTS public.app_notification_receipts (
  notification_id UUID NOT NULL REFERENCES public.app_notifications(id) ON DELETE CASCADE,
  employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ(6),
  acknowledged_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, employee_id)
);

CREATE INDEX IF NOT EXISTS idx_app_notification_receipts_emp_read
  ON public.app_notification_receipts (employee_id, is_read, acknowledged_at);

ALTER TABLE public.app_notification_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_notification_receipts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_app_notification_receipts_select ON public.app_notification_receipts;
CREATE POLICY p_app_notification_receipts_select ON public.app_notification_receipts
  FOR SELECT TO authenticated
  USING (employee_id = public.current_employee_id());

DROP POLICY IF EXISTS p_app_notification_receipts_insert ON public.app_notification_receipts;
CREATE POLICY p_app_notification_receipts_insert ON public.app_notification_receipts
  FOR INSERT TO authenticated
  WITH CHECK (employee_id = public.current_employee_id());

DROP POLICY IF EXISTS p_app_notification_receipts_update ON public.app_notification_receipts;
CREATE POLICY p_app_notification_receipts_update ON public.app_notification_receipts
  FOR UPDATE TO authenticated
  USING (employee_id = public.current_employee_id())
  WITH CHECK (employee_id = public.current_employee_id());

-- Tighten app_notifications update policy so broadcast rows (recipient_employee_id IS NULL)
-- are never mutated directly; per-employee state lives in app_notification_receipts.
DROP POLICY IF EXISTS p_app_notifications_update ON public.app_notifications;
CREATE POLICY p_app_notifications_update ON public.app_notifications
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND recipient_employee_id = public.current_employee_id()
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND recipient_employee_id = public.current_employee_id()
  );
