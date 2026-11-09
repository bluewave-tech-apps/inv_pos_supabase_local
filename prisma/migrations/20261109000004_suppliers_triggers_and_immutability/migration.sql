-- Migration: 20261109000004_suppliers_triggers_and_immutability
-- Description: PostgreSQL triggers for supplier_status_history immutability,
-- non-overlapping supplier pricing dates, and single primary contact/default address enforcement.

-- 1. Immutability of Status History
CREATE OR REPLACE FUNCTION public.trg_supplier_status_history_immutability()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'supplier_status_history is append-only. UPDATE and DELETE operations are prohibited.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_supplier_status_history_prevent_tamper ON public.supplier_status_history;
CREATE TRIGGER trg_supplier_status_history_prevent_tamper
BEFORE UPDATE OR DELETE ON public.supplier_status_history
FOR EACH ROW EXECUTE FUNCTION public.trg_supplier_status_history_immutability();

-- 2. Non-Overlapping Price Schedule Range Enforcement
CREATE OR REPLACE FUNCTION public.trg_prevent_overlapping_supplier_prices()
RETURNS TRIGGER AS $$
DECLARE
    v_overlap_count INTEGER;
BEGIN
    -- Only check for APPROVED and active schedules
    IF NEW.is_active = TRUE AND NEW.status = 'APPROVED' THEN
        SELECT COUNT(*)
        INTO v_overlap_count
        FROM public.supplier_product_prices
        WHERE supplier_product_id = NEW.supplier_product_id
          AND currency_id = NEW.currency_id
          AND id != COALESCE(NEW.id, -1)
          AND is_active = TRUE
          AND status = 'APPROVED'
          AND (
              (NEW.effective_to IS NULL AND (effective_to IS NULL OR effective_to >= NEW.effective_from))
              OR (NEW.effective_to IS NOT NULL AND effective_from <= NEW.effective_to AND (effective_to IS NULL OR effective_to >= NEW.effective_from))
          );

        IF v_overlap_count > 0 THEN
            RAISE EXCEPTION 'A conflicting active approved price agreement already exists within this date range for the specified product and currency.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_supplier_product_prices_check_overlap ON public.supplier_product_prices;
CREATE TRIGGER trg_supplier_product_prices_check_overlap
BEFORE INSERT OR UPDATE ON public.supplier_product_prices
FOR EACH ROW EXECUTE FUNCTION public.trg_prevent_overlapping_supplier_prices();

-- 3. Atomic Single Primary Contact Enforcement
CREATE OR REPLACE FUNCTION public.trg_supplier_contacts_single_primary()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_primary = TRUE THEN
    UPDATE public.supplier_contacts
    SET is_primary = FALSE
    WHERE supplier_id = NEW.supplier_id
      AND id != COALESCE(NEW.id, -1)
      AND is_primary = TRUE;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_supplier_contacts_ensure_single_primary ON public.supplier_contacts;
CREATE TRIGGER trg_supplier_contacts_ensure_single_primary
BEFORE INSERT OR UPDATE OF is_primary ON public.supplier_contacts
FOR EACH ROW
WHEN (NEW.is_primary = TRUE)
EXECUTE FUNCTION public.trg_supplier_contacts_single_primary();

-- 4. Atomic Single Default Address per Category Type Enforcement
CREATE OR REPLACE FUNCTION public.trg_supplier_addresses_single_default()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_default = TRUE THEN
    UPDATE public.supplier_addresses
    SET is_default = FALSE
    WHERE supplier_id = NEW.supplier_id
      AND type = NEW.type
      AND id != COALESCE(NEW.id, -1)
      AND is_default = TRUE;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_supplier_addresses_ensure_single_default ON public.supplier_addresses;
CREATE TRIGGER trg_supplier_addresses_ensure_single_default
BEFORE INSERT OR UPDATE OF is_default ON public.supplier_addresses
FOR EACH ROW
WHEN (NEW.is_default = TRUE)
EXECUTE FUNCTION public.trg_supplier_addresses_single_default();

