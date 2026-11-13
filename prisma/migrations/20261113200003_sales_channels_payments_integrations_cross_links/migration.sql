-- =============================================================================
-- Feature 015: Sales Channels Management Module - Migration 3 (T011)
-- Canonical payment_methods catalog (Q2), external integrations & encrypted secrets,
-- mappings, sync logs, approval requests, immutable audit logs, customer_addresses (Q3),
-- cross-table extensions + triggers, and idempotent data backfills (Q1).
-- =============================================================================

-- 1. payment_methods (Canonical company catalog seeded from PaymentMethod enum)
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  name_ar VARCHAR(100),
  legacy_enum_value "PaymentMethod" NOT NULL DEFAULT 'OTHER',
  is_system BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  supports_refund BOOLEAN NOT NULL DEFAULT TRUE,
  requires_reference BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_payment_methods_company_code UNIQUE (company_id, code),
  CONSTRAINT uq_payment_methods_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_payment_methods_company_active
  ON public.payment_methods (company_id, is_active);

DROP TRIGGER IF EXISTS trg_payment_methods_updated_at ON public.payment_methods;
CREATE TRIGGER trg_payment_methods_updated_at
  BEFORE UPDATE ON public.payment_methods
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

INSERT INTO public.payment_methods (company_id, code, name, name_ar, legacy_enum_value, is_system, is_active, supports_refund, requires_reference)
SELECT
  c.id,
  m.code,
  m.name,
  m.name_ar,
  m.code::"PaymentMethod",
  TRUE,
  TRUE,
  m.supports_refund,
  m.requires_reference
FROM public.companies c
CROSS JOIN (
  VALUES
    ('CASH', 'Cash', 'نقداً', TRUE, FALSE),
    ('CARD', 'Card / Credit / Debit', 'بطاقة بنكية', TRUE, TRUE),
    ('BANK_TRANSFER', 'Bank Transfer', 'تحويل بنكي', TRUE, TRUE),
    ('MOBILE_WALLET', 'Mobile Wallet', 'محفظة إلكترونية', TRUE, TRUE),
    ('STORE_CREDIT', 'Store Credit', 'رصيد المتجر', TRUE, TRUE),
    ('GIFT_CARD', 'Gift Card', 'بطاقة هدايا', TRUE, TRUE),
    ('OTHER', 'Other Payment Method', 'وسيلة دفع أخرى', TRUE, FALSE)
) AS m(code, name, name_ar, supports_refund, requires_reference)
ON CONFLICT (company_id, code) DO NOTHING;

-- 2. sales_channel_payment_methods
CREATE TABLE IF NOT EXISTS public.sales_channel_payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  payment_method_id UUID NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  priority SMALLINT NOT NULL DEFAULT 100 CHECK (priority >= 1),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sc_payment_methods_channel_pm UNIQUE (sales_channel_id, payment_method_id),
  CONSTRAINT fk_sc_pm_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_sc_pm_method FOREIGN KEY (payment_method_id, company_id)
    REFERENCES public.payment_methods(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_sc_payment_methods_lookup
  ON public.sales_channel_payment_methods (company_id, sales_channel_id, is_active);

DROP TRIGGER IF EXISTS trg_sc_payment_methods_updated_at ON public.sales_channel_payment_methods;
CREATE TRIGGER trg_sc_payment_methods_updated_at
  BEFORE UPDATE ON public.sales_channel_payment_methods
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

-- 3. sales_channel_integrations & isolated sales_channel_integration_secrets
CREATE TABLE IF NOT EXISTS public.sales_channel_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  provider VARCHAR(60) NOT NULL,
  external_account_id VARCHAR(150) NOT NULL,
  external_store_id VARCHAR(150),
  connection_status "SalesChannelConnectionStatus" NOT NULL DEFAULT 'DISCONNECTED',
  last_sync_at TIMESTAMPTZ(6),
  last_sync_status "SalesChannelSyncStatus" NOT NULL DEFAULT 'IDLE',
  sync_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sc_integrations_channel_provider_acct UNIQUE (sales_channel_id, provider, external_account_id),
  CONSTRAINT uq_sc_integrations_id_company UNIQUE (id, company_id),
  CONSTRAINT fk_sc_integrations_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_sc_integrations_lookup
  ON public.sales_channel_integrations (company_id, sales_channel_id, connection_status);

DROP TRIGGER IF EXISTS trg_sc_integrations_updated_at ON public.sales_channel_integrations;
CREATE TRIGGER trg_sc_integrations_updated_at
  BEFORE UPDATE ON public.sales_channel_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

CREATE TABLE IF NOT EXISTS public.sales_channel_integration_secrets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id UUID NOT NULL UNIQUE,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  encrypted_payload TEXT NOT NULL,
  encryption_key_version SMALLINT NOT NULL DEFAULT 1 CHECK (encryption_key_version >= 1),
  key_hint VARCHAR(16),
  rotated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  rotated_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  CONSTRAINT uq_sc_integration_secrets_int_company UNIQUE (integration_id, company_id),
  CONSTRAINT fk_sc_secrets_integration FOREIGN KEY (integration_id, company_id)
    REFERENCES public.sales_channel_integrations(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sc_integration_secrets_company
  ON public.sales_channel_integration_secrets (company_id);

-- 4. sales_channel_external_mappings
CREATE TABLE IF NOT EXISTS public.sales_channel_external_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  entity_type "SalesChannelMappingEntityType" NOT NULL,
  internal_entity_id BIGINT NOT NULL,
  external_entity_id VARCHAR(150) NOT NULL,
  external_reference VARCHAR(200),
  last_synced_at TIMESTAMPTZ(6),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sc_ext_map_external UNIQUE (sales_channel_id, entity_type, external_entity_id),
  CONSTRAINT uq_sc_ext_map_internal UNIQUE (sales_channel_id, entity_type, internal_entity_id),
  CONSTRAINT fk_sc_ext_map_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_sc_ext_map_lookup
  ON public.sales_channel_external_mappings (company_id, sales_channel_id, entity_type);

DROP TRIGGER IF EXISTS trg_sc_ext_map_updated_at ON public.sales_channel_external_mappings;
CREATE TRIGGER trg_sc_ext_map_updated_at
  BEFORE UPDATE ON public.sales_channel_external_mappings
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

CREATE OR REPLACE FUNCTION public.sc_validate_external_mapping_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_entity_company BIGINT;
BEGIN
  IF NEW.entity_type = 'PRODUCT' THEN
    SELECT company_id INTO v_entity_company FROM public.products WHERE id = NEW.internal_entity_id;
  ELSIF NEW.entity_type = 'VARIANT' THEN
    SELECT company_id INTO v_entity_company FROM public.product_variants WHERE id = NEW.internal_entity_id;
  ELSIF NEW.entity_type = 'ORDER' THEN
    SELECT company_id INTO v_entity_company FROM public.sales_orders WHERE id = NEW.internal_entity_id;
  END IF;

  IF v_entity_company IS NULL OR v_entity_company <> NEW.company_id THEN
    RAISE EXCEPTION 'TENANT_MISMATCH: Mapped % entity % does not belong to company %',
      NEW.entity_type, NEW.internal_entity_id, NEW.company_id;
  END IF;

  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_sc_external_mapping ON public.sales_channel_external_mappings;
CREATE TRIGGER trg_validate_sc_external_mapping
  BEFORE INSERT OR UPDATE ON public.sales_channel_external_mappings
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_validate_external_mapping_owner();

-- 5. sales_channel_integration_logs
CREATE TABLE IF NOT EXISTS public.sales_channel_integration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  integration_id UUID NOT NULL,
  job_type "SalesChannelSyncJobType" NOT NULL,
  direction "SalesChannelSyncDirection" NOT NULL DEFAULT 'OUTBOUND',
  status "SalesChannelSyncStatus" NOT NULL DEFAULT 'RUNNING',
  external_entity_id VARCHAR(150),
  items_total INTEGER NOT NULL DEFAULT 0 CHECK (items_total >= 0),
  items_succeeded INTEGER NOT NULL DEFAULT 0 CHECK (items_succeeded >= 0),
  items_failed INTEGER NOT NULL DEFAULT 0 CHECK (items_failed >= 0),
  retry_count SMALLINT NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  error_code VARCHAR(80),
  error_message TEXT,
  error_details JSONB,
  triggered_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMPTZ(6),
  CONSTRAINT fk_sc_int_logs_integration FOREIGN KEY (integration_id, company_id)
    REFERENCES public.sales_channel_integrations(id, company_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sc_int_logs_channel_started
  ON public.sales_channel_integration_logs (company_id, sales_channel_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_sc_int_logs_integration_started
  ON public.sales_channel_integration_logs (integration_id, started_at DESC);

-- 6. sales_channel_approval_requests
CREATE TABLE IF NOT EXISTS public.sales_channel_approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  branch_id BIGINT,
  warehouse_id BIGINT,
  approval_policy_id UUID REFERENCES public.approval_policies(id) ON DELETE SET NULL,
  operation_type "SalesChannelApprovalOperationType" NOT NULL,
  reference_entity_type VARCHAR(60) NOT NULL,
  reference_entity_id VARCHAR(100) NOT NULL,
  requested_payload JSONB NOT NULL,
  requested_by_employee_id BIGINT NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  approver_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  status "SalesChannelApprovalStatus" NOT NULL DEFAULT 'PENDING',
  reason TEXT NOT NULL,
  decision_notes TEXT,
  requested_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at TIMESTAMPTZ(6),
  expires_at TIMESTAMPTZ(6),
  applied_at TIMESTAMPTZ(6),
  CONSTRAINT fk_sc_approval_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT chk_sc_approval_no_self CHECK (
    approver_employee_id IS NULL OR approver_employee_id <> requested_by_employee_id
  )
);

CREATE INDEX IF NOT EXISTS idx_sc_approvals_company_status_requested
  ON public.sales_channel_approval_requests (company_id, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_sc_approvals_channel_status
  ON public.sales_channel_approval_requests (sales_channel_id, status);

-- 7. sales_channel_audit_logs (immutable append-only log)
CREATE TABLE IF NOT EXISTS public.sales_channel_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID REFERENCES public.sales_channels(id) ON DELETE RESTRICT,
  branch_id BIGINT,
  warehouse_id BIGINT,
  actor_employee_id BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  action VARCHAR(60) NOT NULL,
  previous_values JSONB,
  new_values JSONB,
  metadata JSONB,
  ip_address VARCHAR(64),
  user_agent VARCHAR(255),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sc_audit_logs_channel_created
  ON public.sales_channel_audit_logs (company_id, sales_channel_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sc_audit_logs_entity_action
  ON public.sales_channel_audit_logs (company_id, entity_type, action, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_sales_channel_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_LOG_IMMUTABLE: sales_channel_audit_logs is strictly append-only and cannot be %d', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_sc_audit_logs_immutable ON public.sales_channel_audit_logs;
CREATE TRIGGER trg_sc_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.sales_channel_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_sales_channel_audit_log_mutation();

-- 8. customer_addresses (Q3 Option A)
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  customer_id BIGINT NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  address_id BIGINT NOT NULL REFERENCES public.addresses(id) ON DELETE RESTRICT,
  address_type_id SMALLINT NOT NULL REFERENCES public.address_types(id) ON DELETE RESTRICT,
  label VARCHAR(80),
  recipient_name VARCHAR(120),
  recipient_phone VARCHAR(30),
  is_default_shipping BOOLEAN NOT NULL DEFAULT FALSE,
  is_default_billing BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_customer_addresses_cust_addr UNIQUE (customer_id, address_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_default_shipping_addr
  ON public.customer_addresses (customer_id)
  WHERE is_default_shipping = TRUE AND is_active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_default_billing_addr
  ON public.customer_addresses (customer_id)
  WHERE is_default_billing = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_customer_addresses_company_customer
  ON public.customer_addresses (company_id, customer_id, is_active);

CREATE OR REPLACE FUNCTION public.sc_validate_customer_address_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_cust_company BIGINT;
BEGIN
  SELECT company_id INTO v_cust_company FROM public.customers WHERE id = NEW.customer_id;
  IF v_cust_company IS NULL OR v_cust_company <> NEW.company_id THEN
    RAISE EXCEPTION 'TENANT_MISMATCH: Customer % does not belong to company %', NEW.customer_id, NEW.company_id;
  END IF;
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_customer_address ON public.customer_addresses;
CREATE TRIGGER trg_validate_customer_address
  BEFORE INSERT OR UPDATE ON public.customer_addresses
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_validate_customer_address_owner();

-- 9. Channel historical deletion guard trigger on sales_channels
CREATE OR REPLACE FUNCTION public.sc_prevent_channel_delete_with_history()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.sales_orders WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_invoices WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_returns WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.payment_transactions WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.pos_terminals WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.price_list_assignments WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_channel_external_mappings WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_channel_integration_logs WHERE sales_channel_id = OLD.id LIMIT 1)
    OR EXISTS (SELECT 1 FROM public.sales_channel_audit_logs WHERE sales_channel_id = OLD.id LIMIT 1) THEN
    RAISE EXCEPTION 'CHANNEL_HAS_HISTORICAL_TRANSACTIONS: Sales channel % has linked history and cannot be deleted', OLD.code;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_sales_channel_delete ON public.sales_channels;
CREATE TRIGGER trg_prevent_sales_channel_delete
  BEFORE DELETE ON public.sales_channels
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_prevent_channel_delete_with_history();

-- 10. Additive non-breaking columns & FKs on 6 existing tables
ALTER TABLE public.price_list_assignments
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES public.sales_channels(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_pla_company_channel_active_prio
  ON public.price_list_assignments (company_id, sales_channel_id, is_active, priority);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_pla_channel_active_default_period') THEN
    ALTER TABLE public.price_list_assignments
      ADD CONSTRAINT uq_pla_channel_active_default_period
      EXCLUDE USING gist (
        sales_channel_id WITH =,
        tstzrange(valid_from, COALESCE(valid_to, 'infinity'::timestamptz), '[)') WITH &&
      )
      WHERE (sales_channel_id IS NOT NULL AND is_default = TRUE AND is_active = TRUE);
  END IF;
END $$;

ALTER TABLE public.pos_terminals
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES public.sales_channels(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_pos_terminals_sales_channel_id
  ON public.pos_terminals (sales_channel_id);

ALTER TABLE public.sales_orders
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES public.sales_channels(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS external_order_id VARCHAR(150),
  ADD COLUMN IF NOT EXISTS order_source VARCHAR(40),
  ADD COLUMN IF NOT EXISTS fulfillment_location_id UUID,
  ADD COLUMN IF NOT EXISTS shipping_address_id BIGINT REFERENCES public.addresses(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS delivery_method_code VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_sales_orders_channel
  ON public.sales_orders (company_id, sales_channel_id, order_date);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_orders_channel_external_id
  ON public.sales_orders (sales_channel_id, external_order_id)
  WHERE external_order_id IS NOT NULL;

ALTER TABLE public.sales_invoices
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES public.sales_channels(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_sales_invoices_channel
  ON public.sales_invoices (company_id, sales_channel_id, invoice_date);

ALTER TABLE public.sales_returns
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES public.sales_channels(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_sales_returns_channel
  ON public.sales_returns (company_id, sales_channel_id, return_date);

ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS sales_channel_id UUID REFERENCES public.sales_channels(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_payment_transactions_channel
  ON public.payment_transactions (company_id, sales_channel_id, created_at);

-- 11. Cross-table company ownership trigger for nullable sales_channel_id on existing tables
CREATE OR REPLACE FUNCTION public.sc_enforce_sales_channel_company_match()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_sc_company BIGINT;
BEGIN
  IF NEW.sales_channel_id IS NOT NULL THEN
    SELECT company_id INTO v_sc_company FROM public.sales_channels WHERE id = NEW.sales_channel_id;
    IF v_sc_company IS NULL OR v_sc_company <> NEW.company_id THEN
      RAISE EXCEPTION 'TENANT_MISMATCH: Sales channel % does not belong to company %', NEW.sales_channel_id, NEW.company_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pla_sc_company_match ON public.price_list_assignments;
CREATE TRIGGER trg_pla_sc_company_match
  BEFORE INSERT OR UPDATE OF sales_channel_id, company_id ON public.price_list_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sc_enforce_sales_channel_company_match();

DROP TRIGGER IF EXISTS trg_pos_term_sc_company_match ON public.pos_terminals;
CREATE TRIGGER trg_pos_term_sc_company_match
  BEFORE INSERT OR UPDATE OF sales_channel_id, company_id ON public.pos_terminals
  FOR EACH ROW EXECUTE FUNCTION public.sc_enforce_sales_channel_company_match();

DROP TRIGGER IF EXISTS trg_sales_orders_sc_company_match ON public.sales_orders;
CREATE TRIGGER trg_sales_orders_sc_company_match
  BEFORE INSERT OR UPDATE OF sales_channel_id, company_id ON public.sales_orders
  FOR EACH ROW EXECUTE FUNCTION public.sc_enforce_sales_channel_company_match();

DROP TRIGGER IF EXISTS trg_sales_invoices_sc_company_match ON public.sales_invoices;
CREATE TRIGGER trg_sales_invoices_sc_company_match
  BEFORE INSERT OR UPDATE OF sales_channel_id, company_id ON public.sales_invoices
  FOR EACH ROW EXECUTE FUNCTION public.sc_enforce_sales_channel_company_match();

DROP TRIGGER IF EXISTS trg_sales_returns_sc_company_match ON public.sales_returns;
CREATE TRIGGER trg_sales_returns_sc_company_match
  BEFORE INSERT OR UPDATE OF sales_channel_id, company_id ON public.sales_returns
  FOR EACH ROW EXECUTE FUNCTION public.sc_enforce_sales_channel_company_match();

DROP TRIGGER IF EXISTS trg_payments_sc_company_match ON public.payment_transactions;
CREATE TRIGGER trg_payments_sc_company_match
  BEFORE INSERT OR UPDATE OF sales_channel_id, company_id ON public.payment_transactions
  FOR EACH ROW EXECUTE FUNCTION public.sc_enforce_sales_channel_company_match();

-- 12. Idempotent Backfill: ensure existing POS / Direct Sales / SalesChannel assignments link to canonical channels
DO $$
DECLARE
  v_rec RECORD;
  v_channel_id UUID;
BEGIN
  -- Ensure an active POS and DIRECT_SALES internal channel exists for companies that already have POS terminals, sales orders, or invoices
  FOR v_rec IN
    SELECT DISTINCT company_id, UPPER(TRIM(COALESCE(sales_channel, 'POS'))) AS channel_code
    FROM (
      SELECT company_id, sales_channel FROM public.pos_terminals
      UNION
      SELECT company_id, sales_channel FROM public.sales_orders
      UNION
      SELECT company_id, sales_channel FROM public.sales_invoices
      UNION
      SELECT company_id, target_id AS sales_channel
      FROM public.price_list_assignments
      WHERE scope_type = 'SALES_CHANNEL' AND target_id IS NOT NULL
        AND target_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ) src
  LOOP
    SELECT id INTO v_channel_id
    FROM public.sales_channels
    WHERE company_id = v_rec.company_id AND code = v_rec.channel_code;

    IF v_channel_id IS NULL THEN
      INSERT INTO public.sales_channels (company_id, channel_type_id, code, name, name_ar, status, is_internal, default_currency_id, activated_at)
      SELECT
        c.id,
        COALESCE(
          (SELECT sct.id FROM public.sales_channel_types sct WHERE sct.company_id = c.id AND sct.code = v_rec.channel_code LIMIT 1),
          (SELECT sct.id FROM public.sales_channel_types sct WHERE sct.company_id = c.id AND sct.code = 'DIRECT_SALES' LIMIT 1)
        ),
        v_rec.channel_code,
        CASE v_rec.channel_code
          WHEN 'POS' THEN 'Retail Point of Sale'
          WHEN 'ONLINE_STORE' THEN 'E-Commerce Storefront'
          WHEN 'MOBILE_APP' THEN 'Mobile App'
          ELSE 'Direct Sales'
        END,
        CASE v_rec.channel_code
          WHEN 'POS' THEN 'نقاط البيع'
          WHEN 'ONLINE_STORE' THEN 'المتجر الإلكتروني'
          WHEN 'MOBILE_APP' THEN 'تطبيق الجوال'
          ELSE 'المبيعات المباشرة'
        END,
        'ACTIVE',
        TRUE,
        c.default_currency_id,
        CURRENT_TIMESTAMP
      FROM public.companies c
      WHERE c.id = v_rec.company_id
      ON CONFLICT (company_id, code) DO NOTHING
      RETURNING id INTO v_channel_id;

      IF v_channel_id IS NULL THEN
        SELECT id INTO v_channel_id FROM public.sales_channels WHERE company_id = v_rec.company_id AND code = v_rec.channel_code;
      END IF;

      IF v_channel_id IS NOT NULL THEN
        INSERT INTO public.sales_channel_settings (company_id, sales_channel_id, allow_guest_checkout, require_customer)
        VALUES (v_rec.company_id, v_channel_id, v_rec.channel_code = 'POS', v_rec.channel_code <> 'POS')
        ON CONFLICT (sales_channel_id) DO NOTHING;

        INSERT INTO public.sales_channel_order_settings (company_id, sales_channel_id)
        VALUES (v_rec.company_id, v_channel_id)
        ON CONFLICT (sales_channel_id) DO NOTHING;

        INSERT INTO public.sales_channel_inventory_policies (company_id, sales_channel_id)
        VALUES (v_rec.company_id, v_channel_id)
        ON CONFLICT (sales_channel_id) DO NOTHING;
      END IF;
    END IF;
  END LOOP;

  -- Backfill pos_terminals.sales_channel_id
  UPDATE public.pos_terminals pt
  SET sales_channel_id = sc.id
  FROM public.sales_channels sc
  WHERE pt.sales_channel_id IS NULL
    AND sc.company_id = pt.company_id
    AND sc.code = UPPER(TRIM(COALESCE(pt.sales_channel, 'POS')));

  -- Backfill sales_orders.sales_channel_id
  UPDATE public.sales_orders so
  SET sales_channel_id = sc.id
  FROM public.sales_channels sc
  WHERE so.sales_channel_id IS NULL
    AND sc.company_id = so.company_id
    AND sc.code = UPPER(TRIM(COALESCE(so.sales_channel, 'DIRECT_SALES')));

  -- Backfill sales_invoices.sales_channel_id
  UPDATE public.sales_invoices si
  SET sales_channel_id = sc.id
  FROM public.sales_channels sc
  WHERE si.sales_channel_id IS NULL
    AND sc.company_id = si.company_id
    AND sc.code = UPPER(TRIM(COALESCE(si.sales_channel, 'POS')));

  -- Q1 Dual-Column Backfill on price_list_assignments: set BOTH sales_channel_id AND target_id = sales_channel_id::text
  UPDATE public.price_list_assignments pla
  SET
    sales_channel_id = sc.id,
    target_id = sc.id::text
  FROM public.sales_channels sc
  WHERE pla.scope_type = 'SALES_CHANNEL'
    AND pla.sales_channel_id IS NULL
    AND sc.company_id = pla.company_id
    AND (
      sc.code = UPPER(TRIM(COALESCE(pla.target_id, '')))
      OR sc.id::text = pla.target_id
    );
END $$;

