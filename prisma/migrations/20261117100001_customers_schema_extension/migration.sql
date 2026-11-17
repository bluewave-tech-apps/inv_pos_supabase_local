-- =============================================================================
-- Migration: 20261117100001_customers_schema_extension
-- Description: Non-destructive Customer Management schema extension:
--   enums, extended columns on customer_groups/customers/customer_addresses/
--   customer_credit_profiles, 13 new tables, subtype mutual-exclusion &
--   deferred completeness trigger, partial unique indexes, geography validation,
--   append-only immutability triggers, search indexes, and SQL comments.
-- =============================================================================

-- 1. Enums
DO $$ BEGIN
  CREATE TYPE public."CustomerType" AS ENUM ('INDIVIDUAL', 'BUSINESS');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."CustomerStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'BLOCKED', 'MERGED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."CustomerApprovalStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."CustomerSource" AS ENUM ('MANUAL', 'POS', 'ONLINE', 'PHONE', 'IMPORT', 'API');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public."DuplicateCheckPolicy" AS ENUM ('DISABLED', 'WARNING', 'BLOCK');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Extend customer_groups
ALTER TABLE public.customer_groups
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS default_price_list_id BIGINT REFERENCES public.price_lists(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS allow_credit_sales BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS default_credit_limit DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  ADD COLUMN IF NOT EXISTS created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL;

DO $$ BEGIN
  ALTER TABLE public.customer_groups
    ADD CONSTRAINT chk_customer_groups_default_credit_limit_nonneg CHECK (default_credit_limit >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Extend customers
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS customer_type public."CustomerType" NOT NULL DEFAULT 'INDIVIDUAL',
  ADD COLUMN IF NOT EXISTS normalized_phone VARCHAR(30),
  ADD COLUMN IF NOT EXISTS normalized_email VARCHAR(150),
  ADD COLUMN IF NOT EXISTS source public."CustomerSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN IF NOT EXISTS status public."CustomerStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS approval_status public."CustomerApprovalStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS merged_into_customer_id BIGINT REFERENCES public.customers(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS is_walkin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Synchronize status & normalized fields on pre-existing rows
UPDATE public.customers
SET
  status = CASE WHEN is_active THEN 'ACTIVE'::public."CustomerStatus" ELSE 'INACTIVE'::public."CustomerStatus" END,
  normalized_phone = CASE
    WHEN phone IS NOT NULL AND length(regexp_replace(trim(phone), '[^0-9]', '', 'g')) > 0 THEN
      CASE
        WHEN left(trim(phone), 1) = '+' THEN '+' || regexp_replace(trim(phone), '[^0-9]', '', 'g')
        WHEN left(regexp_replace(trim(phone), '[^0-9]', '', 'g'), 2) = '00' AND length(regexp_replace(trim(phone), '[^0-9]', '', 'g')) > 4
          THEN '+' || substring(regexp_replace(trim(phone), '[^0-9]', '', 'g') from 3)
        ELSE regexp_replace(trim(phone), '[^0-9]', '', 'g')
      END
    ELSE NULL
  END,
  normalized_email = CASE
    WHEN email IS NOT NULL AND length(trim(email)) > 0 THEN lower(trim(email))
    ELSE NULL
  END;

DO $$ BEGIN
  ALTER TABLE public.customers
    ADD CONSTRAINT uq_customers_id_type UNIQUE (id, customer_type);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.customers
    ADD CONSTRAINT chk_customers_no_self_merge CHECK (merged_into_customer_id IS NULL OR merged_into_customer_id <> id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.customers
    ADD CONSTRAINT chk_customers_merged_target CHECK ((status = 'MERGED' AND merged_into_customer_id IS NOT NULL) OR (status <> 'MERGED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.customers
    ADD CONSTRAINT chk_customers_walkin_invariant CHECK (NOT is_walkin OR (status = 'ACTIVE' AND allow_credit_sales = FALSE AND deleted_at IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_single_walkin
  ON public.customers (company_id)
  WHERE is_walkin = TRUE;

CREATE INDEX IF NOT EXISTS idx_customers_company_status_approval
  ON public.customers (company_id, status, approval_status);

CREATE INDEX IF NOT EXISTS idx_customers_company_normalized_phone
  ON public.customers (company_id, normalized_phone);

CREATE INDEX IF NOT EXISTS idx_customers_company_normalized_email
  ON public.customers (company_id, normalized_email);

CREATE INDEX IF NOT EXISTS idx_customers_company_tax_id
  ON public.customers (company_id, tax_id);

CREATE INDEX IF NOT EXISTS idx_customers_company_group
  ON public.customers (company_id, customer_group_id);

CREATE INDEX IF NOT EXISTS idx_customers_name_lower
  ON public.customers (company_id, lower(name));

-- 4. Extend customer_addresses
ALTER TABLE public.customer_addresses
  ADD COLUMN IF NOT EXISTS landmark VARCHAR(150),
  ADD COLUMN IF NOT EXISTS delivery_instructions TEXT,
  ADD COLUMN IF NOT EXISTS created_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_addresses_default_billing
  ON public.customer_addresses (customer_id)
  WHERE is_default_billing = TRUE AND is_active = TRUE AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_addresses_default_shipping
  ON public.customer_addresses (customer_id)
  WHERE is_default_shipping = TRUE AND is_active = TRUE AND deleted_at IS NULL;

-- 5. Extend customer_credit_profiles
ALTER TABLE public.customer_credit_profiles
  ADD COLUMN IF NOT EXISTS allow_credit_sales BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS payment_terms VARCHAR(100),
  ADD COLUMN IF NOT EXISTS effective_from TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS effective_to TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS approval_status public."CustomerApprovalStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS pending_credit_limit DECIMAL(18, 4),
  ADD COLUMN IF NOT EXISTS approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL;

UPDATE public.customer_credit_profiles ccp
SET allow_credit_sales = c.allow_credit_sales
FROM public.customers c
WHERE c.id = ccp.customer_id;

DO $$ BEGIN
  ALTER TABLE public.customer_credit_profiles
    ADD CONSTRAINT chk_credit_profile_limit_nonneg CHECK (credit_limit >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.customer_credit_profiles
    ADD CONSTRAINT chk_credit_profile_pending_limit_nonneg CHECK (pending_credit_limit IS NULL OR pending_credit_limit >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.customer_credit_profiles
    ADD CONSTRAINT chk_credit_profile_effective_dates CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 6. New Tables

CREATE TABLE IF NOT EXISTS public.customer_individual_details (
  customer_id BIGINT PRIMARY KEY,
  customer_type public."CustomerType" NOT NULL DEFAULT 'INDIVIDUAL',
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  date_of_birth DATE,
  national_id VARCHAR(60),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_customer_individual_type CHECK (customer_type = 'INDIVIDUAL'),
  CONSTRAINT uq_customer_individual_id_type UNIQUE (customer_id, customer_type),
  CONSTRAINT fk_customer_individual_customer FOREIGN KEY (customer_id, customer_type)
    REFERENCES public.customers(id, customer_type) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.customer_business_details (
  customer_id BIGINT PRIMARY KEY,
  customer_type public."CustomerType" NOT NULL DEFAULT 'BUSINESS',
  legal_name VARCHAR(200) NOT NULL,
  trade_name VARCHAR(200),
  commercial_registration_number VARCHAR(100),
  business_type VARCHAR(80),
  website VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_customer_business_type CHECK (customer_type = 'BUSINESS'),
  CONSTRAINT uq_customer_business_id_type UNIQUE (customer_id, customer_type),
  CONSTRAINT fk_customer_business_customer FOREIGN KEY (customer_id, customer_type)
    REFERENCES public.customers(id, customer_type) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_customer_business_cr_number
  ON public.customer_business_details (commercial_registration_number);

-- Backfill subtype rows for all existing customers before enabling deferred completeness trigger
INSERT INTO public.customer_individual_details (customer_id, customer_type, first_name, last_name)
SELECT
  c.id,
  'INDIVIDUAL'::public."CustomerType",
  COALESCE(NULLIF(split_part(trim(c.name), ' ', 1), ''), c.name),
  COALESCE(NULLIF(trim(substring(trim(c.name) FROM position(' ' IN trim(c.name)) + 1)), ''), '-')
FROM public.customers c
WHERE c.customer_type = 'INDIVIDUAL'
  AND NOT EXISTS (
    SELECT 1 FROM public.customer_individual_details cid WHERE cid.customer_id = c.id
  );

CREATE TABLE IF NOT EXISTS public.customer_contacts (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  contact_name VARCHAR(150) NOT NULL,
  job_title VARCHAR(100),
  phone VARCHAR(30),
  email VARCHAR(150),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_contacts_company_cust
  ON public.customer_contacts (company_id, customer_id, is_active);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_contacts_primary
  ON public.customer_contacts (customer_id)
  WHERE is_primary = TRUE AND is_active = TRUE;

CREATE TABLE IF NOT EXISTS public.customer_tags (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  tag_code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  color VARCHAR(20),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_customer_tags_company_code UNIQUE (company_id, tag_code)
);

CREATE INDEX IF NOT EXISTS idx_customer_tags_company_active
  ON public.customer_tags (company_id, is_active);

CREATE TABLE IF NOT EXISTS public.customer_tag_assignments (
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  tag_id BIGINT NOT NULL REFERENCES public.customer_tags(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  assigned_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  PRIMARY KEY (customer_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_tag_assignments_tag
  ON public.customer_tag_assignments (tag_id);

CREATE TABLE IF NOT EXISTS public.customer_group_history (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  previous_group_id BIGINT REFERENCES public.customer_groups(id) ON DELETE SET NULL,
  new_group_id BIGINT REFERENCES public.customer_groups(id) ON DELETE SET NULL,
  changed_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  reason TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_group_history_lookup
  ON public.customer_group_history (company_id, customer_id, changed_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_notes (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  title VARCHAR(150),
  content TEXT NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_notes_lookup
  ON public.customer_notes (company_id, customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_documents (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  document_type VARCHAR(60) NOT NULL,
  document_number VARCHAR(100),
  storage_bucket VARCHAR(80) NOT NULL DEFAULT 'customer-documents',
  file_key VARCHAR(400) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  expires_at DATE,
  notes TEXT,
  uploaded_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_customer_documents_size_positive CHECK (file_size_bytes > 0)
);

CREATE INDEX IF NOT EXISTS idx_customer_documents_lookup
  ON public.customer_documents (company_id, customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_credit_limit_history (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  credit_profile_id BIGINT NOT NULL REFERENCES public.customer_credit_profiles(id) ON DELETE RESTRICT,
  action VARCHAR(40) NOT NULL,
  previous_limit DECIMAL(18, 4) NOT NULL,
  new_limit DECIMAL(18, 4) NOT NULL,
  requested_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  approved_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_credit_limit_hist_nonneg CHECK (previous_limit >= 0 AND new_limit >= 0)
);

CREATE INDEX IF NOT EXISTS idx_customer_credit_limit_hist_lookup
  ON public.customer_credit_limit_history (company_id, customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_merge_history (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  source_customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  master_customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  merged_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  snapshot JSONB NOT NULL,
  merged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_customer_merge_distinct CHECK (source_customer_id <> master_customer_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_merge_master
  ON public.customer_merge_history (company_id, master_customer_id, merged_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_merge_source
  ON public.customer_merge_history (company_id, source_customer_id);

CREATE TABLE IF NOT EXISTS public.customer_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT REFERENCES public.customers(id) ON DELETE SET NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  action VARCHAR(60) NOT NULL,
  actor_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  old_values JSONB,
  new_values JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_audit_lookup
  ON public.customer_audit_logs (company_id, customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_audit_entity
  ON public.customer_audit_logs (company_id, entity_type, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_external_references (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  sales_channel_id UUID NOT NULL REFERENCES public.sales_channels(id) ON DELETE CASCADE,
  external_customer_id VARCHAR(150) NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_customer_external_ref UNIQUE (company_id, sales_channel_id, external_customer_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_external_ref_customer
  ON public.customer_external_references (customer_id);

CREATE TABLE IF NOT EXISTS public.customer_settings (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE RESTRICT,
  approval_required BOOLEAN NOT NULL DEFAULT FALSE,
  phone_required BOOLEAN NOT NULL DEFAULT FALSE,
  email_required BOOLEAN NOT NULL DEFAULT FALSE,
  group_required BOOLEAN NOT NULL DEFAULT FALSE,
  duplicate_phone_check public."DuplicateCheckPolicy" NOT NULL DEFAULT 'WARNING',
  duplicate_email_check public."DuplicateCheckPolicy" NOT NULL DEFAULT 'WARNING',
  duplicate_tax_number_check public."DuplicateCheckPolicy" NOT NULL DEFAULT 'BLOCK',
  allow_duplicate_override BOOLEAN NOT NULL DEFAULT TRUE,
  auto_code_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  credit_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  credit_approval_required BOOLEAN NOT NULL DEFAULT FALSE,
  address_required_for_delivery BOOLEAN NOT NULL DEFAULT TRUE,
  default_group_id BIGINT REFERENCES public.customer_groups(id) ON DELETE SET NULL,
  walkin_customer_id BIGINT REFERENCES public.customers(id) ON DELETE RESTRICT,
  updated_by_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Triggers & Integrity Functions

-- 7a. Deferred subtype completeness trigger on customers
CREATE OR REPLACE FUNCTION public.fn_customers_require_subtype_detail()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.customer_type = 'INDIVIDUAL' THEN
    IF NOT EXISTS (SELECT 1 FROM public.customer_individual_details WHERE customer_id = NEW.id) THEN
      RAISE EXCEPTION 'Customer % of type INDIVIDUAL must have a customer_individual_details row before commit.', NEW.id;
    END IF;
    IF EXISTS (SELECT 1 FROM public.customer_business_details WHERE customer_id = NEW.id) THEN
      RAISE EXCEPTION 'Customer % of type INDIVIDUAL cannot have a customer_business_details row.', NEW.id;
    END IF;
  ELSIF NEW.customer_type = 'BUSINESS' THEN
    IF NOT EXISTS (SELECT 1 FROM public.customer_business_details WHERE customer_id = NEW.id) THEN
      RAISE EXCEPTION 'Customer % of type BUSINESS must have a customer_business_details row before commit.', NEW.id;
    END IF;
    IF EXISTS (SELECT 1 FROM public.customer_individual_details WHERE customer_id = NEW.id) THEN
      RAISE EXCEPTION 'Customer % of type BUSINESS cannot have a customer_individual_details row.', NEW.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_customers_require_subtype_detail ON public.customers;
CREATE CONSTRAINT TRIGGER trg_customers_require_subtype_detail
  AFTER INSERT OR UPDATE OF customer_type ON public.customers
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_customers_require_subtype_detail();

-- 7b. Geography hierarchy & coordinate validation on addresses
CREATE OR REPLACE FUNCTION public.fn_validate_address_geography()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_region_country_id SMALLINT;
BEGIN
  IF NEW.region_id IS NOT NULL THEN
    SELECT r.country_id INTO v_region_country_id
    FROM public.regions r
    WHERE r.id = NEW.region_id;

    IF v_region_country_id IS NULL THEN
      RAISE EXCEPTION 'Region % does not exist.', NEW.region_id;
    END IF;
    IF v_region_country_id <> NEW.country_id THEN
      RAISE EXCEPTION 'Region % belongs to country %, not country %.', NEW.region_id, v_region_country_id, NEW.country_id;
    END IF;
  END IF;

  IF NEW.latitude IS NOT NULL AND (NEW.latitude < -90 OR NEW.latitude > 90) THEN
    RAISE EXCEPTION 'Latitude % is out of valid [-90, 90] bounds.', NEW.latitude;
  END IF;

  IF NEW.longitude IS NOT NULL AND (NEW.longitude < -180 OR NEW.longitude > 180) THEN
    RAISE EXCEPTION 'Longitude % is out of valid [-180, 180] bounds.', NEW.longitude;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_address_geography ON public.addresses;
CREATE TRIGGER trg_validate_address_geography
  BEFORE INSERT OR UPDATE OF country_id, region_id, latitude, longitude ON public.addresses
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_validate_address_geography();

-- 7c. Prevent physical DELETE of customer_addresses (enforce soft-archive)
CREATE OR REPLACE FUNCTION public.fn_prevent_customer_address_physical_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Physical deletion of customer_addresses (%) is prohibited; soft-archive using is_active = false and deleted_at = NOW().', OLD.id;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_customer_address_physical_delete ON public.customer_addresses;
CREATE TRIGGER trg_prevent_customer_address_physical_delete
  BEFORE DELETE ON public.customer_addresses
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_prevent_customer_address_physical_delete();

-- 7d. Prevent physical DELETE of customers (especially Walk-in or historical customers)
CREATE OR REPLACE FUNCTION public.fn_prevent_customer_physical_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Physical deletion of customers (%) is prohibited; use status INACTIVE/BLOCKED/MERGED.', OLD.id;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_customer_physical_delete ON public.customers;
CREATE TRIGGER trg_prevent_customer_physical_delete
  BEFORE DELETE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_prevent_customer_physical_delete();

-- 7e. Append-only immutability trigger for audit, merge, group history, and credit limit history
CREATE OR REPLACE FUNCTION public.fn_customer_append_only_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE operations are prohibited.', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_customer_audit_logs_immutable ON public.customer_audit_logs;
CREATE TRIGGER trg_customer_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.customer_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.fn_customer_append_only_guard();

DROP TRIGGER IF EXISTS trg_customer_merge_history_immutable ON public.customer_merge_history;
CREATE TRIGGER trg_customer_merge_history_immutable
  BEFORE UPDATE OR DELETE ON public.customer_merge_history
  FOR EACH ROW EXECUTE FUNCTION public.fn_customer_append_only_guard();

DROP TRIGGER IF EXISTS trg_customer_group_history_immutable ON public.customer_group_history;
CREATE TRIGGER trg_customer_group_history_immutable
  BEFORE UPDATE OR DELETE ON public.customer_group_history
  FOR EACH ROW EXECUTE FUNCTION public.fn_customer_append_only_guard();

DROP TRIGGER IF EXISTS trg_customer_credit_limit_history_immutable ON public.customer_credit_limit_history;
CREATE TRIGGER trg_customer_credit_limit_history_immutable
  BEFORE UPDATE OR DELETE ON public.customer_credit_limit_history
  FOR EACH ROW EXECUTE FUNCTION public.fn_customer_append_only_guard();

-- 8. SQL Documentation Comments
COMMENT ON TABLE public.customers IS 'Centralized company-wide customer master supporting INDIVIDUAL and BUSINESS subtypes, lifecycle status, approval, duplicate normalization, and Walk-in protection.';
COMMENT ON COLUMN public.customers.customer_type IS 'Discriminating customer subtype (INDIVIDUAL or BUSINESS) enforced via composite FK and deferred completeness trigger.';
COMMENT ON COLUMN public.customers.normalized_phone IS 'Canonical digits-only (optional +) phone number for indexed search and configurable duplicate detection.';
COMMENT ON COLUMN public.customers.normalized_email IS 'Trimmed lowercase email address for indexed search and configurable duplicate detection.';
COMMENT ON COLUMN public.customers.is_walkin IS 'Identifies the single permanent non-deletable Walk-in Customer per company.';
COMMENT ON COLUMN public.customers.merged_into_customer_id IS 'Surviving master customer ID when status = MERGED.';

COMMENT ON TABLE public.customer_individual_details IS 'Subtype detail fields exclusively for INDIVIDUAL customers.';
COMMENT ON TABLE public.customer_business_details IS 'Subtype detail fields exclusively for BUSINESS customers (legal name, trade name, CR number).';
COMMENT ON TABLE public.customer_contacts IS 'Multiple contact persons per customer with at most one active primary contact.';
COMMENT ON TABLE public.customer_tags IS 'Company-wide commercial segmentation tags evaluated by pricing and promotion engines.';
COMMENT ON TABLE public.customer_tag_assignments IS 'Many-to-many assignment of segmentation tags to customers.';
COMMENT ON TABLE public.customer_group_history IS 'Immutable append-only history of customer group assignments and changes.';
COMMENT ON TABLE public.customer_notes IS 'Internal staff notes attached to customer profiles (soft-deletable).';
COMMENT ON TABLE public.customer_documents IS 'Metadata for private customer verification/compliance documents stored in customer-documents Supabase Storage bucket.';
COMMENT ON TABLE public.customer_credit_limit_history IS 'Immutable append-only audit log of credit limit changes, approval requests, and decisions.';
COMMENT ON TABLE public.customer_merge_history IS 'Immutable record of customer merges with source customer snapshot.';
COMMENT ON TABLE public.customer_audit_logs IS 'Immutable audit log of all Customer Management lifecycle, settings, and override actions.';
COMMENT ON TABLE public.customer_external_references IS 'Mapping of online/marketplace external customer IDs per sales channel to prevent duplicate customer creation.';
COMMENT ON TABLE public.customer_settings IS 'Company-level Customer Management configuration (required fields, duplicate policies, approvals, credit, walk-in link).';
