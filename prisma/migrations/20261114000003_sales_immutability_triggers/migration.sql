-- =============================================================================
-- Migration: 20261114000003_sales_immutability_triggers
-- Description: Database triggers enforcing posted invoice immutability,
--              over-invoicing rejection, and audit log append-only integrity.
-- =============================================================================

-- 1. Prevent mutation or deletion of posted Sales Invoices
CREATE OR REPLACE FUNCTION public.fn_prevent_posted_invoice_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.status = 'POSTED'::"SalesInvoiceStatus" THEN
            RAISE EXCEPTION 'Cannot delete posted Sales Invoice % (ID: %). An issued invoice is an immutable legal record.',
                OLD.invoice_number, OLD.id USING ERRCODE = 'check_violation';
        END IF;
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.status = 'POSTED'::"SalesInvoiceStatus" THEN
            IF (OLD.subtotal <> NEW.subtotal OR
                OLD.grand_total <> NEW.grand_total OR
                OLD.customer_id IS DISTINCT FROM NEW.customer_id OR
                OLD.invoice_date <> NEW.invoice_date) THEN
                RAISE EXCEPTION 'Cannot modify financial or commercial figures on posted Sales Invoice %. Corrections require Credit Notes or Void reversal.',
                    OLD.invoice_number USING ERRCODE = 'check_violation';
            END IF;
        END IF;
        RETURN NEW;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_posted_invoice_mutation ON public.sales_invoices;
CREATE TRIGGER trg_prevent_posted_invoice_mutation
    BEFORE UPDATE OR DELETE ON public.sales_invoices
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_prevent_posted_invoice_mutation();

-- 2. Prevent over-invoicing across SalesInvoiceAllocation
CREATE OR REPLACE FUNCTION public.fn_validate_order_line_invoiced_quantity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_ordered_qty NUMERIC(18, 4);
    v_total_invoiced_qty NUMERIC(18, 4);
BEGIN
    SELECT ordered_quantity INTO v_ordered_qty
    FROM public.sales_order_lines
    WHERE id = NEW.sales_order_line_id
    FOR UPDATE;

    SELECT COALESCE(SUM(allocated_quantity), 0.0000) INTO v_total_invoiced_qty
    FROM public.sales_invoice_allocations
    WHERE sales_order_line_id = NEW.sales_order_line_id
      AND id <> COALESCE(NEW.id, -1);

    IF (v_total_invoiced_qty + NEW.allocated_quantity) > v_ordered_qty THEN
        RAISE EXCEPTION 'Over-invoicing rejected on Order Line %: Ordered %, already billed %, requested allocation %.',
            NEW.sales_order_line_id, v_ordered_qty, v_total_invoiced_qty, NEW.allocated_quantity
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_order_line_invoiced_quantity ON public.sales_invoice_allocations;
CREATE TRIGGER trg_validate_order_line_invoiced_quantity
    BEFORE INSERT OR UPDATE ON public.sales_invoice_allocations
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_validate_order_line_invoiced_quantity();

-- 3. Prevent update or delete on sales_audit_logs (append-only compliance)
CREATE OR REPLACE FUNCTION public.fn_prevent_sales_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    RAISE EXCEPTION 'Sales audit logs are strictly append-only and immutable.' USING ERRCODE = 'check_violation';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_sales_audit_log_mutation ON public.sales_audit_logs;
CREATE TRIGGER trg_prevent_sales_audit_log_mutation
    BEFORE UPDATE OR DELETE ON public.sales_audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_prevent_sales_audit_log_mutation();
