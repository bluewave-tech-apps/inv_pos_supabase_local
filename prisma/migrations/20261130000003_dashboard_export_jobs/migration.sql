-- =============================================================================
-- Migration: 20261130000003_dashboard_export_jobs
-- Feature: 021-company-dashboard-api (Migration C)
-- Description: Create public.dashboard_export_jobs with ENABLE + FORCE ROW
--              LEVEL SECURITY restricted to company + requesting employee.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.dashboard_export_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  requested_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  dataset VARCHAR(80) NOT NULL,
  format VARCHAR(16) NOT NULL,
  filters_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  allowed_columns TEXT[] NOT NULL DEFAULT '{}',
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  row_count INT,
  content_text TEXT,
  content_base64 TEXT,
  file_name VARCHAR(255),
  mime_type VARCHAR(120),
  error_message TEXT,
  expires_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ(6)
);

CREATE INDEX IF NOT EXISTS idx_dashboard_export_jobs_owner_created
  ON public.dashboard_export_jobs (company_id, requested_by_employee_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_dashboard_export_jobs_status_created
  ON public.dashboard_export_jobs (status, created_at);

ALTER TABLE public.dashboard_export_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dashboard_export_jobs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_dashboard_export_jobs_select ON public.dashboard_export_jobs;
CREATE POLICY p_dashboard_export_jobs_select ON public.dashboard_export_jobs
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND requested_by_employee_id = public.current_employee_id()
  );

DROP POLICY IF EXISTS p_dashboard_export_jobs_insert ON public.dashboard_export_jobs;
CREATE POLICY p_dashboard_export_jobs_insert ON public.dashboard_export_jobs
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND requested_by_employee_id = public.current_employee_id()
  );

DROP POLICY IF EXISTS p_dashboard_export_jobs_update ON public.dashboard_export_jobs;
CREATE POLICY p_dashboard_export_jobs_update ON public.dashboard_export_jobs
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND requested_by_employee_id = public.current_employee_id()
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND requested_by_employee_id = public.current_employee_id()
  );
