-- =============================================================================
-- Feature 015: Sales Channels Management Module - Migration 1 (T009)
-- Core enums, sales_channel_types, sales_channels, settings, order_settings,
-- immutable is_system type guard, and historical channel deletion guard.
-- =============================================================================

-- 1. Create 12 PostgreSQL Enums (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelStatus') THEN
    CREATE TYPE "SalesChannelStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelListingStatus') THEN
    CREATE TYPE "SalesChannelListingStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'SUSPENDED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelInventoryPolicyType') THEN
    CREATE TYPE "SalesChannelInventoryPolicyType" AS ENUM ('SHARED', 'ALLOCATED', 'PRIORITY_BASED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelReservationPolicy') THEN
    CREATE TYPE "SalesChannelReservationPolicy" AS ENUM ('RESERVE_ON_CHECKOUT', 'RESERVE_ON_CONFIRMATION', 'MANUAL_RESERVATION', 'NONE');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelShipmentTriggerStage') THEN
    CREATE TYPE "SalesChannelShipmentTriggerStage" AS ENUM ('MANUAL', 'ON_ORDER_CONFIRMATION', 'ON_PAYMENT_CAPTURED', 'ON_PACKING_COMPLETED', 'ON_INVOICE_POSTED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelConnectionStatus') THEN
    CREATE TYPE "SalesChannelConnectionStatus" AS ENUM ('DISCONNECTED', 'CONNECTED', 'ERROR', 'EXPIRED', 'DISABLED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelSyncStatus') THEN
    CREATE TYPE "SalesChannelSyncStatus" AS ENUM ('IDLE', 'RUNNING', 'SUCCESS', 'PARTIAL_FAILURE', 'FAILED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelSyncDirection') THEN
    CREATE TYPE "SalesChannelSyncDirection" AS ENUM ('INBOUND', 'OUTBOUND', 'BIDIRECTIONAL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelSyncJobType') THEN
    CREATE TYPE "SalesChannelSyncJobType" AS ENUM ('CATALOG_PUSH', 'PRICE_PUSH', 'INVENTORY_PUSH', 'ORDER_IMPORT', 'WEBHOOK_ORDER', 'CONNECTION_TEST');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelMappingEntityType') THEN
    CREATE TYPE "SalesChannelMappingEntityType" AS ENUM ('PRODUCT', 'VARIANT', 'ORDER');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelApprovalOperationType') THEN
    CREATE TYPE "SalesChannelApprovalOperationType" AS ENUM ('ACTIVATE_CHANNEL', 'SUSPEND_CHANNEL', 'BULK_PUBLISH_LISTINGS', 'ALLOCATION_OVERRIDE');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SalesChannelApprovalStatus') THEN
    CREATE TYPE "SalesChannelApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED');
  END IF;
END $$;

-- 2. Timestamp maintenance trigger helper
CREATE OR REPLACE FUNCTION public.sc_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

-- 3. sales_channel_types
CREATE TABLE IF NOT EXISTS public.sales_channel_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(100) NOT NULL,
  name_ar VARCHAR(100),
  description TEXT,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  default_is_internal BOOLEAN NOT NULL DEFAULT TRUE,
  promotion_channel_map "PromotionChannelType",
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sales_channel_types_company_code UNIQUE (company_id, code),
  CONSTRAINT uq_sales_channel_types_id_company UNIQUE (id, company_id)
);

CREATE INDEX IF NOT EXISTS idx_sales_channel_types_company_active
  ON public.sales_channel_types (company_id, is_active);

DROP TRIGGER IF EXISTS trg_sales_channel_types_updated_at ON public.sales_channel_types;
CREATE TRIGGER trg_sales_channel_types_updated_at
  BEFORE UPDATE ON public.sales_channel_types
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

CREATE OR REPLACE FUNCTION public.sc_guard_system_channel_type()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_system THEN
      RAISE EXCEPTION 'SYSTEM_CHANNEL_TYPE_IMMUTABLE: Cannot delete system channel type %', OLD.code;
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.is_system THEN
    IF NEW.code <> OLD.code
      OR NEW.company_id <> OLD.company_id
      OR NEW.is_system <> OLD.is_system
      OR NEW.default_is_internal <> OLD.default_is_internal
      OR COALESCE(NEW.promotion_channel_map::text, '') <> COALESCE(OLD.promotion_channel_map::text, '')
      OR NEW.is_active <> OLD.is_active
      OR NEW.name <> OLD.name THEN
      RAISE EXCEPTION 'SYSTEM_CHANNEL_TYPE_IMMUTABLE: System channel type % cannot be modified', OLD.code;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_system_channel_type ON public.sales_channel_types;
CREATE TRIGGER trg_guard_system_channel_type
  BEFORE UPDATE OR DELETE ON public.sales_channel_types
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_guard_system_channel_type();

-- 4. sales_channels
CREATE TABLE IF NOT EXISTS public.sales_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  channel_type_id UUID NOT NULL,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(150) NOT NULL,
  name_ar VARCHAR(150),
  description TEXT,
  status "SalesChannelStatus" NOT NULL DEFAULT 'DRAFT',
  is_internal BOOLEAN NOT NULL DEFAULT TRUE,
  default_currency_id SMALLINT NOT NULL REFERENCES public.currencies(id) ON DELETE RESTRICT,
  activated_at TIMESTAMPTZ(6),
  deactivated_at TIMESTAMPTZ(6),
  created_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  updated_by BIGINT REFERENCES public.employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sales_channels_company_code UNIQUE (company_id, code),
  CONSTRAINT uq_sales_channels_id_company UNIQUE (id, company_id),
  CONSTRAINT fk_sales_channels_type_company FOREIGN KEY (channel_type_id, company_id)
    REFERENCES public.sales_channel_types(id, company_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_sales_channels_company_status_type
  ON public.sales_channels (company_id, status, channel_type_id);

DROP TRIGGER IF EXISTS trg_sales_channels_updated_at ON public.sales_channels;
CREATE TRIGGER trg_sales_channels_updated_at
  BEFORE UPDATE ON public.sales_channels
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

-- 5. sales_channel_settings
CREATE TABLE IF NOT EXISTS public.sales_channel_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  allow_guest_checkout BOOLEAN NOT NULL DEFAULT FALSE,
  require_customer BOOLEAN NOT NULL DEFAULT TRUE,
  allow_discount BOOLEAN NOT NULL DEFAULT TRUE,
  allow_returns BOOLEAN NOT NULL DEFAULT TRUE,
  allow_backorders BOOLEAN NOT NULL DEFAULT FALSE,
  minimum_order_amount DECIMAL(18, 4),
  maximum_order_amount DECIMAL(18, 4),
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sales_channel_settings_channel UNIQUE (sales_channel_id),
  CONSTRAINT uq_sales_channel_settings_channel_company UNIQUE (sales_channel_id, company_id),
  CONSTRAINT fk_sales_channel_settings_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT chk_sc_settings_guest_customer CHECK (NOT (allow_guest_checkout AND require_customer)),
  CONSTRAINT chk_sc_settings_min_nonneg CHECK (minimum_order_amount IS NULL OR minimum_order_amount >= 0),
  CONSTRAINT chk_sc_settings_max_nonneg CHECK (maximum_order_amount IS NULL OR maximum_order_amount >= 0),
  CONSTRAINT chk_sc_settings_min_le_max CHECK (
    minimum_order_amount IS NULL OR maximum_order_amount IS NULL OR minimum_order_amount <= maximum_order_amount
  )
);

CREATE INDEX IF NOT EXISTS idx_sales_channel_settings_company
  ON public.sales_channel_settings (company_id);

DROP TRIGGER IF EXISTS trg_sales_channel_settings_updated_at ON public.sales_channel_settings;
CREATE TRIGGER trg_sales_channel_settings_updated_at
  BEFORE UPDATE ON public.sales_channel_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

-- 6. sales_channel_order_settings
CREATE TABLE IF NOT EXISTS public.sales_channel_order_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  sales_channel_id UUID NOT NULL,
  require_payment_before_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
  reservation_policy "SalesChannelReservationPolicy" NOT NULL DEFAULT 'RESERVE_ON_CONFIRMATION',
  reservation_expiry_minutes INTEGER NOT NULL DEFAULT 30,
  allow_partial_fulfillment BOOLEAN NOT NULL DEFAULT TRUE,
  allow_order_cancellation BOOLEAN NOT NULL DEFAULT TRUE,
  auto_confirm_orders BOOLEAN NOT NULL DEFAULT FALSE,
  shipment_trigger_stage "SalesChannelShipmentTriggerStage" NOT NULL DEFAULT 'ON_ORDER_CONFIRMATION',
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sales_channel_order_settings_channel UNIQUE (sales_channel_id),
  CONSTRAINT uq_sales_channel_order_settings_channel_company UNIQUE (sales_channel_id, company_id),
  CONSTRAINT fk_sales_channel_order_settings_channel FOREIGN KEY (sales_channel_id, company_id)
    REFERENCES public.sales_channels(id, company_id) ON DELETE RESTRICT,
  CONSTRAINT chk_sc_order_settings_expiry_range CHECK (
    reservation_expiry_minutes >= 1 AND reservation_expiry_minutes <= 43200
  )
);

CREATE INDEX IF NOT EXISTS idx_sales_channel_order_settings_company
  ON public.sales_channel_order_settings (company_id);

DROP TRIGGER IF EXISTS trg_sales_channel_order_settings_updated_at ON public.sales_channel_order_settings;
CREATE TRIGGER trg_sales_channel_order_settings_updated_at
  BEFORE UPDATE ON public.sales_channel_order_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.sc_set_updated_at();

-- 7. Seed the 8 default system channel types per existing company
INSERT INTO public.sales_channel_types (company_id, code, name, name_ar, description, is_system, default_is_internal, promotion_channel_map, is_active)
SELECT
  c.id,
  t.code,
  t.name,
  t.name_ar,
  t.description,
  TRUE,
  t.default_is_internal,
  t.promo_map::"PromotionChannelType",
  TRUE
FROM public.companies c
CROSS JOIN (
  VALUES
    ('POS', 'Point of Sale', 'نقاط البيع', 'In-store cashier terminals and registers', TRUE, 'POS'),
    ('E_COMMERCE', 'E-Commerce Storefront', 'المتجر الإلكتروني', 'First-party web storefront and online checkout', FALSE, 'ONLINE_STORE'),
    ('MOBILE_APP', 'Mobile Application', 'تطبيق الجوال', 'iOS / Android native shopping application', FALSE, 'MOBILE_APP'),
    ('MARKETPLACE', 'External Marketplace', 'سوق خارجي', 'Third-party marketplace integration channel (Amazon, Noon, Shopify, etc.)', FALSE, 'ALL'),
    ('B2B', 'B2B / Wholesale', 'مبيعات الجملة والشركات', 'Corporate, wholesale, and credit-terms ordering channel', TRUE, 'B2B_WHOLESALE'),
    ('SOCIAL_COMMERCE', 'Social Commerce', 'التجارة الاجتماعية', 'Instagram, WhatsApp, TikTok, and social commerce orders', FALSE, 'ONLINE_STORE'),
    ('CALL_CENTER', 'Call Center / Telesales', 'مركز الاتصال والمبيعات الهاتفية', 'Phone and assisted concierge sales orders', TRUE, 'DIRECT_SALES'),
    ('DIRECT_SALES', 'Direct Sales', 'المبيعات المباشرة', 'Field representatives and back-office direct sales orders', TRUE, 'DIRECT_SALES')
) AS t(code, name, name_ar, description, default_is_internal, promo_map)
ON CONFLICT (company_id, code) DO NOTHING;

