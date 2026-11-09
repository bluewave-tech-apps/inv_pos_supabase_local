-- Migration: 20261109000000_suppliers_foundation
-- Description: Create suppliers, supplier_contacts, and supplier_product_pricing tables

CREATE TABLE IF NOT EXISTS public.suppliers (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES public.companies(id) ON DELETE RESTRICT,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  legal_name VARCHAR(255),
  tax_number VARCHAR(100),
  commercial_register VARCHAR(100),
  currency_id SMALLINT REFERENCES public.currencies(id) ON DELETE SET NULL,
  payment_terms VARCHAR(100),
  credit_limit DECIMAL(18, 4) NOT NULL DEFAULT 0.0000,
  rating INTEGER DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_suppliers_company_code UNIQUE (company_id, code)
);

CREATE INDEX IF NOT EXISTS idx_suppliers_company_active ON public.suppliers (company_id, is_active);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON public.suppliers (name);

CREATE TABLE IF NOT EXISTS public.supplier_contacts (
  id BIGSERIAL PRIMARY KEY,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  title VARCHAR(100),
  email VARCHAR(150),
  phone VARCHAR(50),
  mobile VARCHAR(50),
  is_primary BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_supplier_contacts_supplier_primary ON public.supplier_contacts (supplier_id, is_primary);

CREATE TABLE IF NOT EXISTS public.supplier_product_pricing (
  id BIGSERIAL PRIMARY KEY,
  supplier_id BIGINT NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE CASCADE,
  uom_id BIGINT NOT NULL REFERENCES public.units_of_measure(id) ON DELETE RESTRICT,
  unit_price DECIMAL(18, 4) NOT NULL,
  currency_id SMALLINT REFERENCES public.currencies(id) ON DELETE SET NULL,
  min_order_quantity DECIMAL(18, 4) NOT NULL DEFAULT 1.0000,
  lead_time_days INTEGER,
  effective_from TIMESTAMPTZ(6) NOT NULL,
  effective_to TIMESTAMPTZ(6),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_supplier_pricing_lookup ON public.supplier_product_pricing (supplier_id, product_id, variant_id, is_active);

-- Foreign key constraints for inventory_batches and inventory_reorder_policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_inventory_batches_supplier'
  ) THEN
    ALTER TABLE public.inventory_batches
      ADD CONSTRAINT fk_inventory_batches_supplier
      FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_inventory_reorder_policies_supplier'
  ) THEN
    ALTER TABLE public.inventory_reorder_policies
      ADD CONSTRAINT fk_inventory_reorder_policies_supplier
      FOREIGN KEY (preferred_supplier_id) REFERENCES public.suppliers(id) ON DELETE SET NULL;
  END IF;
END $$;

