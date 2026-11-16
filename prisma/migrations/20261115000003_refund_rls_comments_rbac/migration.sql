-- ============================================================================
-- Migration: 20261115000003_refund_rls_comments_rbac
-- Description: Adds mandatory PostgreSQL table/column comments, immutability
--              triggers, Supabase RLS policies, and RBAC module/screen/permission/role seed.
-- ============================================================================

-- ============================================================================
-- 1. TABLE & COLUMN COMMENTS
-- ============================================================================

COMMENT ON TABLE public.refund_reasons IS 'Bilingual refund/return reason codes controlling approval, physical return, and inspection triggers.';
COMMENT ON COLUMN public.refund_reasons.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_reasons.company_id IS 'Tenant company identifier.';
COMMENT ON COLUMN public.refund_reasons.code IS 'Unique reason code within the company (e.g., DAMAGED, WRONG_ITEM).';
COMMENT ON COLUMN public.refund_reasons.name_en IS 'English display name for the refund reason.';
COMMENT ON COLUMN public.refund_reasons.name_ar IS 'Arabic display name for the refund reason.';
COMMENT ON COLUMN public.refund_reasons.description IS 'Optional operational guidance for staff selecting this reason.';
COMMENT ON COLUMN public.refund_reasons.requires_approval IS 'Whether selecting this reason mandates supervisor approval.';
COMMENT ON COLUMN public.refund_reasons.requires_physical_return IS 'Whether goods must physically return to stock.';
COMMENT ON COLUMN public.refund_reasons.requires_inspection IS 'Whether returned items require warehouse/QC inspection.';
COMMENT ON COLUMN public.refund_reasons.is_active IS 'Soft-activation toggle for new refund requests.';
COMMENT ON COLUMN public.refund_reasons.sort_order IS 'Display order in POS and management dropdowns.';
COMMENT ON COLUMN public.refund_reasons.created_at IS 'Record creation timestamp.';
COMMENT ON COLUMN public.refund_reasons.updated_at IS 'Last modification timestamp.';

COMMENT ON TABLE public.refund_policies IS 'Company-level refund policy definitions with effective date windows.';
COMMENT ON COLUMN public.refund_policies.id IS 'UUID primary key.';
COMMENT ON COLUMN public.refund_policies.company_id IS 'Tenant company identifier.';
COMMENT ON COLUMN public.refund_policies.policy_code IS 'Unique policy code within the company.';
COMMENT ON COLUMN public.refund_policies.name_en IS 'English policy title.';
COMMENT ON COLUMN public.refund_policies.name_ar IS 'Arabic policy title.';
COMMENT ON COLUMN public.refund_policies.description IS 'Detailed description of policy scope and rules.';
COMMENT ON COLUMN public.refund_policies.is_default IS 'Indicates fallback policy when no scoped rule matches.';
COMMENT ON COLUMN public.refund_policies.is_active IS 'Whether the policy is active for evaluation.';
COMMENT ON COLUMN public.refund_policies.effective_from IS 'Start timestamp when policy becomes effective.';
COMMENT ON COLUMN public.refund_policies.effective_to IS 'Optional expiration timestamp.';
COMMENT ON COLUMN public.refund_policies.created_by IS 'Employee ID of policy author.';
COMMENT ON COLUMN public.refund_policies.created_at IS 'Creation timestamp.';
COMMENT ON COLUMN public.refund_policies.updated_at IS 'Last update timestamp.';

COMMENT ON TABLE public.refund_policy_rules IS 'Scoped refund policy evaluation rules ordered by specificity and priority.';
COMMENT ON COLUMN public.refund_policy_rules.id IS 'UUID primary key.';
COMMENT ON COLUMN public.refund_policy_rules.policy_id IS 'Parent refund policy reference.';
COMMENT ON COLUMN public.refund_policy_rules.company_id IS 'Tenant company identifier.';
COMMENT ON COLUMN public.refund_policy_rules.branch_id IS 'Optional branch filter (NULL = all branches).';
COMMENT ON COLUMN public.refund_policy_rules.sales_channel_id IS 'Optional sales channel filter (NULL = all channels).';
COMMENT ON COLUMN public.refund_policy_rules.product_category_id IS 'Optional product category filter (NULL = all categories).';
COMMENT ON COLUMN public.refund_policy_rules.refund_type IS 'Optional refund type filter (NULL = all refund types).';
COMMENT ON COLUMN public.refund_policy_rules.max_return_days IS 'Maximum allowed days since sale before override is required.';
COMMENT ON COLUMN public.refund_policy_rules.max_amount_without_approval IS 'Maximum refund total eligible for auto-approval (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_policy_rules.approval_levels_required IS 'Number of distinct supervisor approval levels required when approval triggers.';
COMMENT ON COLUMN public.refund_policy_rules.allow_self_approval IS 'Legacy compatibility flag; service always forbids self-approval unless explicitly allowed by policy & security.';
COMMENT ON COLUMN public.refund_policy_rules.allow_refund_without_invoice IS 'Permits unlinked refund-without-receipt requests when true.';
COMMENT ON COLUMN public.refund_policy_rules.allow_refund_without_return IS 'Permits REFUND_WITHOUT_RETURN financial adjustments when true.';
COMMENT ON COLUMN public.refund_policy_rules.require_return_inspection IS 'Mandates warehouse inspection before inventory disposition.';
COMMENT ON COLUMN public.refund_policy_rules.allow_split_refund_payments IS 'Permits splitting refund tender across multiple payment methods.';
COMMENT ON COLUMN public.refund_policy_rules.allowed_payment_methods IS 'JSON array of allowed refund payout methods.';
COMMENT ON COLUMN public.refund_policy_rules.promotion_clawback_mode IS 'Discount/promotion clawback strategy code.';
COMMENT ON COLUMN public.refund_policy_rules.priority IS 'Lower numeric value wins when tie-breaking equally specific rules.';
COMMENT ON COLUMN public.refund_policy_rules.is_active IS 'Rule activation toggle.';
COMMENT ON COLUMN public.refund_policy_rules.created_at IS 'Creation timestamp.';
COMMENT ON COLUMN public.refund_policy_rules.updated_at IS 'Last update timestamp.';

COMMENT ON TABLE public.refund_requests IS 'Authoritative omnichannel refund request lifecycle header with separated workflow, payment, and inventory tracks.';
COMMENT ON COLUMN public.refund_requests.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_requests.company_id IS 'Tenant company identifier.';
COMMENT ON COLUMN public.refund_requests.refund_number IS 'Sequential human-readable document number (e.g. RFD-B1-2026-000001).';
COMMENT ON COLUMN public.refund_requests.sales_invoice_id IS 'Original sales invoice ID (NULL only for authorized without-invoice refunds).';
COMMENT ON COLUMN public.refund_requests.sales_order_id IS 'Original sales order ID for pre-invoice cancellations or linked orders.';
COMMENT ON COLUMN public.refund_requests.customer_id IS 'Customer receiving refund or store credit.';
COMMENT ON COLUMN public.refund_requests.branch_id IS 'Operational branch owning the refund.';
COMMENT ON COLUMN public.refund_requests.store_id IS 'Optional store identifier linked to POS.';
COMMENT ON COLUMN public.refund_requests.pos_terminal_id IS 'POS terminal where refund was initiated.';
COMMENT ON COLUMN public.refund_requests.cash_session_id IS 'Active POS cash session ID for drawer reconciliation.';
COMMENT ON COLUMN public.refund_requests.register_session_id IS 'POS register session reference.';
COMMENT ON COLUMN public.refund_requests.sales_channel_id IS 'Originating sales channel reference.';
COMMENT ON COLUMN public.refund_requests.sales_return_id IS 'Optional 1:1 bridge link to legacy/shared sales_returns record.';
COMMENT ON COLUMN public.refund_requests.exchange_id IS 'Optional 1:1 link to sales_exchanges record for EXCHANGE refunds.';
COMMENT ON COLUMN public.refund_requests.replacement_invoice_id IS 'Replacement invoice created during an EXCHANGE workflow.';
COMMENT ON COLUMN public.refund_requests.refund_source IS 'Channel/surface originating the refund (POS, MANAGEMENT, ONLINE_CHANNEL, etc.).';
COMMENT ON COLUMN public.refund_requests.refund_type IS 'Business classification of the refund.';
COMMENT ON COLUMN public.refund_requests.status IS 'Overall refund workflow status.';
COMMENT ON COLUMN public.refund_requests.payment_status IS 'Separated financial payout lifecycle track.';
COMMENT ON COLUMN public.refund_requests.inventory_status IS 'Separated physical receiving, inspection, and stock disposition track.';
COMMENT ON COLUMN public.refund_requests.requires_physical_return IS 'Whether returned items must be physically received into warehouse stock.';
COMMENT ON COLUMN public.refund_requests.requires_inspection IS 'Whether received items must pass warehouse QC inspection.';
COMMENT ON COLUMN public.refund_requests.is_without_invoice IS 'True when refund has no source sales invoice.';
COMMENT ON COLUMN public.refund_requests.policy_override_applied IS 'True if an authorized supervisor bypassed window/limit/exception policy checks.';
COMMENT ON COLUMN public.refund_requests.policy_override_reason IS 'Mandatory justification when policy_override_applied is true.';
COMMENT ON COLUMN public.refund_requests.currency_id IS 'ISO currency identifier matching the transaction currency.';
COMMENT ON COLUMN public.refund_requests.exchange_rate IS 'Currency exchange rate against base company currency (NUMERIC(18,6)).';
COMMENT ON COLUMN public.refund_requests.subtotal IS 'Gross historical item subtotal before discount and tax (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_requests.discount_amount IS 'Pro-rated line & order discount deducted (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_requests.promotion_clawback_amount IS 'Promotional benefit/bundle/gift clawback deducted (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_requests.tax_amount IS 'Pro-rated refundable tax amount (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_requests.total_amount IS 'Authoritative net refundable grand total (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_requests.approved_amount IS 'Monetary amount authorized during approval (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_requests.refunded_amount IS 'Cumulative settled payout amount across all succeeded refund_payments (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_requests.reason_id IS 'Primary header refund reason ID.';
COMMENT ON COLUMN public.refund_requests.notes IS 'Internal operator notes.';
COMMENT ON COLUMN public.refund_requests.idempotency_key IS 'Client request idempotency token preventing duplicate creation.';
COMMENT ON COLUMN public.refund_requests.created_by IS 'Employee who created the refund request.';
COMMENT ON COLUMN public.refund_requests.submitted_at IS 'Timestamp when request left DRAFT.';
COMMENT ON COLUMN public.refund_requests.approved_by IS 'Final approver employee ID.';
COMMENT ON COLUMN public.refund_requests.approved_at IS 'Final approval timestamp.';
COMMENT ON COLUMN public.refund_requests.completed_at IS 'Completion timestamp when payment and inventory tracks finish.';
COMMENT ON COLUMN public.refund_requests.cancelled_at IS 'Cancellation timestamp.';
COMMENT ON COLUMN public.refund_requests.closed_at IS 'Archive/closed timestamp.';
COMMENT ON COLUMN public.refund_requests.created_at IS 'Creation timestamp.';
COMMENT ON COLUMN public.refund_requests.updated_at IS 'Last modification timestamp.';

COMMENT ON TABLE public.refund_items IS 'Line-level refund items preserving historical invoice pricing, tax, pro-rated discounts, and received/disposed quantities.';
COMMENT ON COLUMN public.refund_items.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_items.refund_id IS 'Parent refund request ID.';
COMMENT ON COLUMN public.refund_items.sales_item_id IS 'Source sales_invoice_lines ID.';
COMMENT ON COLUMN public.refund_items.sales_order_line_id IS 'Source sales_order_lines ID for cancellations.';
COMMENT ON COLUMN public.refund_items.product_id IS 'Product ID.';
COMMENT ON COLUMN public.refund_items.variant_id IS 'Optional product variant ID.';
COMMENT ON COLUMN public.refund_items.inventory_item_id IS 'Tracked inventory_items ID.';
COMMENT ON COLUMN public.refund_items.unit_id IS 'Unit of measure ID.';
COMMENT ON COLUMN public.refund_items.quantity IS 'Requested refund quantity (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_items.received_quantity IS 'Quantity physically received at warehouse (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_items.disposed_quantity IS 'Total quantity already assigned to stock/damage dispositions (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_items.unit_price IS 'Historical unit selling price from invoice (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_items.discount_amount IS 'Pro-rated line & order discount deducted (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_items.promotion_clawback_amount IS 'Proportional promo clawback allocated to this line (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_items.tax_amount IS 'Pro-rated refundable tax on this line (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_items.refund_amount IS 'Net refundable amount for this line (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_items.reason_id IS 'Line-specific refund reason override.';
COMMENT ON COLUMN public.refund_items.condition IS 'Expected or reported condition of the returned item.';
COMMENT ON COLUMN public.refund_items.batch_id IS 'Optional inventory batch ID.';
COMMENT ON COLUMN public.refund_items.serial_numbers IS 'Optional JSON array of serial numbers being returned.';
COMMENT ON COLUMN public.refund_items.notes IS 'Line-level remarks.';
COMMENT ON COLUMN public.refund_items.created_at IS 'Creation timestamp.';

COMMENT ON TABLE public.refund_approvals IS 'Multi-level supervisor approval records enforcing segregation of duties (requester != approver).';
COMMENT ON COLUMN public.refund_approvals.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_approvals.refund_id IS 'Parent refund request ID.';
COMMENT ON COLUMN public.refund_approvals.approval_level IS 'Approval tier (1..N).';
COMMENT ON COLUMN public.refund_approvals.policy_rule_id IS 'Policy rule that triggered this approval requirement.';
COMMENT ON COLUMN public.refund_approvals.requested_by IS 'Employee who submitted the refund request.';
COMMENT ON COLUMN public.refund_approvals.approved_by IS 'Supervisor who rendered the decision.';
COMMENT ON COLUMN public.refund_approvals.decision IS 'Approval state (PENDING, APPROVED, REJECTED).';
COMMENT ON COLUMN public.refund_approvals.comments IS 'Approver justification or rejection reason.';
COMMENT ON COLUMN public.refund_approvals.decided_at IS 'Decision timestamp.';
COMMENT ON COLUMN public.refund_approvals.created_at IS 'Creation timestamp.';

COMMENT ON TABLE public.refund_attachments IS 'Receipt, product condition photo, damage proof, and approval document metadata.';
COMMENT ON COLUMN public.refund_attachments.id IS 'UUID primary key.';
COMMENT ON COLUMN public.refund_attachments.company_id IS 'Tenant company identifier.';
COMMENT ON COLUMN public.refund_attachments.refund_id IS 'Parent refund request ID.';
COMMENT ON COLUMN public.refund_attachments.refund_item_id IS 'Optional line item ID.';
COMMENT ON COLUMN public.refund_attachments.attachment_type IS 'Evidence classification.';
COMMENT ON COLUMN public.refund_attachments.file_name IS 'Original filename.';
COMMENT ON COLUMN public.refund_attachments.storage_path IS 'Object storage path or URI.';
COMMENT ON COLUMN public.refund_attachments.mime_type IS 'Validated MIME type.';
COMMENT ON COLUMN public.refund_attachments.file_size_bytes IS 'File size in bytes.';
COMMENT ON COLUMN public.refund_attachments.uploaded_by IS 'Uploading employee ID.';
COMMENT ON COLUMN public.refund_attachments.created_at IS 'Upload timestamp.';

COMMENT ON TABLE public.refund_status_history IS 'Immutable append-only audit log of every refund workflow status change.';
COMMENT ON COLUMN public.refund_status_history.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_status_history.refund_id IS 'Parent refund request ID.';
COMMENT ON COLUMN public.refund_status_history.previous_status IS 'Status prior to transition (NULL on initial creation).';
COMMENT ON COLUMN public.refund_status_history.new_status IS 'New workflow status.';
COMMENT ON COLUMN public.refund_status_history.changed_by IS 'Employee ID triggering the transition.';
COMMENT ON COLUMN public.refund_status_history.change_reason IS 'Optional reason or note for transition.';
COMMENT ON COLUMN public.refund_status_history.metadata IS 'Structured JSON context for the transition.';
COMMENT ON COLUMN public.refund_status_history.created_at IS 'Event timestamp.';

COMMENT ON TABLE public.refund_inspections IS 'Warehouse quality inspection records verifying condition, batch, and serial numbers before stock disposition.';
COMMENT ON COLUMN public.refund_inspections.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_inspections.refund_id IS 'Parent refund request ID.';
COMMENT ON COLUMN public.refund_inspections.refund_item_id IS 'Inspected refund item ID.';
COMMENT ON COLUMN public.refund_inspections.warehouse_id IS 'Warehouse performing inspection.';
COMMENT ON COLUMN public.refund_inspections.inspected_by IS 'Inspector employee ID.';
COMMENT ON COLUMN public.refund_inspections.inspection_status IS 'Inspection outcome status.';
COMMENT ON COLUMN public.refund_inspections.product_condition IS 'Verified physical condition of goods.';
COMMENT ON COLUMN public.refund_inspections.inspected_quantity IS 'Quantity inspected (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_inspections.verified_serial_numbers IS 'Verified serial numbers JSON array.';
COMMENT ON COLUMN public.refund_inspections.verified_batch_id IS 'Verified inventory batch ID.';
COMMENT ON COLUMN public.refund_inspections.inspection_notes IS 'Inspector observations.';
COMMENT ON COLUMN public.refund_inspections.inspected_at IS 'Inspection timestamp.';

COMMENT ON TABLE public.refund_item_dispositions IS 'Inventory disposition allocations routing inspected items to restock, quarantine, scrap, or supplier return without duplicate posting.';
COMMENT ON COLUMN public.refund_item_dispositions.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_item_dispositions.refund_id IS 'Parent refund request ID.';
COMMENT ON COLUMN public.refund_item_dispositions.refund_item_id IS 'Parent refund item ID.';
COMMENT ON COLUMN public.refund_item_dispositions.warehouse_id IS 'Destination warehouse ID.';
COMMENT ON COLUMN public.refund_item_dispositions.warehouse_location_id IS 'Optional bin/location within warehouse.';
COMMENT ON COLUMN public.refund_item_dispositions.disposition_type IS 'Target inventory disposition classification.';
COMMENT ON COLUMN public.refund_item_dispositions.quantity IS 'Quantity allocated to this disposition (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_item_dispositions.batch_id IS 'Inventory batch ID.';
COMMENT ON COLUMN public.refund_item_dispositions.serial_numbers IS 'Serial numbers allocated to this disposition.';
COMMENT ON COLUMN public.refund_item_dispositions.inventory_movement_id IS 'Unique FK to posted InventoryTransaction preventing double stock posting.';
COMMENT ON COLUMN public.refund_item_dispositions.purchase_return_id IS 'Optional linked PurchaseReturn when RETURN_TO_SUPPLIER.';
COMMENT ON COLUMN public.refund_item_dispositions.processed_by IS 'Warehouse/inventory officer employee ID.';
COMMENT ON COLUMN public.refund_item_dispositions.processed_at IS 'Processing timestamp.';
COMMENT ON COLUMN public.refund_item_dispositions.notes IS 'Disposition notes.';

COMMENT ON TABLE public.refund_payments IS 'Idempotent payout records supporting split tender methods, POS drawer cash movements, and gateway reconciliation.';
COMMENT ON COLUMN public.refund_payments.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_payments.company_id IS 'Tenant company identifier.';
COMMENT ON COLUMN public.refund_payments.refund_id IS 'Parent refund request ID.';
COMMENT ON COLUMN public.refund_payments.original_payment_id IS 'Original PaymentTransaction ID being refunded when applicable.';
COMMENT ON COLUMN public.refund_payments.payment_transaction_id IS 'Linked payment transaction record.';
COMMENT ON COLUMN public.refund_payments.refund_transaction_id IS 'Linked legacy refund_transactions record.';
COMMENT ON COLUMN public.refund_payments.cash_movement_id IS 'Linked POS cash drawer refund disbursement movement.';
COMMENT ON COLUMN public.refund_payments.payment_method_id IS 'Configured payment method catalog UUID.';
COMMENT ON COLUMN public.refund_payments.payment_method IS 'Canonical payment method enum.';
COMMENT ON COLUMN public.refund_payments.amount IS 'Payout amount (NUMERIC(18,4)).';
COMMENT ON COLUMN public.refund_payments.currency_id IS 'Payout currency identifier.';
COMMENT ON COLUMN public.refund_payments.status IS 'Payout lifecycle state.';
COMMENT ON COLUMN public.refund_payments.external_reference IS 'Gateway/bank settlement reference.';
COMMENT ON COLUMN public.refund_payments.idempotency_key IS 'Unique idempotency key preventing double refunds.';
COMMENT ON COLUMN public.refund_payments.is_reconciled IS 'Whether finance has reconciled this payout.';
COMMENT ON COLUMN public.refund_payments.reconciled_by IS 'Accountant employee ID.';
COMMENT ON COLUMN public.refund_payments.reconciled_at IS 'Reconciliation timestamp.';
COMMENT ON COLUMN public.refund_payments.processed_by IS 'Employee initiating payout.';
COMMENT ON COLUMN public.refund_payments.processed_at IS 'Settlement timestamp.';
COMMENT ON COLUMN public.refund_payments.created_at IS 'Creation timestamp.';
COMMENT ON COLUMN public.refund_payments.updated_at IS 'Last modification timestamp.';

COMMENT ON TABLE public.refund_payment_attempts IS 'Immutable append-only attempt log for gateway/POS payout executions and retries.';
COMMENT ON COLUMN public.refund_payment_attempts.id IS 'Surrogate primary key.';
COMMENT ON COLUMN public.refund_payment_attempts.refund_payment_id IS 'Parent refund_payments ID.';
COMMENT ON COLUMN public.refund_payment_attempts.attempt_number IS '1-based attempt sequence per refund payment.';
COMMENT ON COLUMN public.refund_payment_attempts.status IS 'Attempt outcome (PROCESSING, SUCCEEDED, FAILED).';
COMMENT ON COLUMN public.refund_payment_attempts.provider_name IS 'Adapter name (CASH_DRAWER, CARD_GATEWAY, STORE_CREDIT, etc.).';
COMMENT ON COLUMN public.refund_payment_attempts.provider_reference IS 'External gateway trace/reference ID.';
COMMENT ON COLUMN public.refund_payment_attempts.error_code IS 'Machine-readable failure code.';
COMMENT ON COLUMN public.refund_payment_attempts.error_message IS 'Human-readable failure diagnostics.';
COMMENT ON COLUMN public.refund_payment_attempts.request_metadata IS 'Sanitized request payload sent to provider.';
COMMENT ON COLUMN public.refund_payment_attempts.response_metadata IS 'Sanitized response payload returned by provider.';
COMMENT ON COLUMN public.refund_payment_attempts.attempted_by IS 'Employee triggering the attempt (NULL for worker retries).';
COMMENT ON COLUMN public.refund_payment_attempts.attempted_at IS 'Attempt execution timestamp.';

COMMENT ON TABLE public.app_notifications IS 'Scoped bilingual in-app notification feed persisted by outbox workers.';
COMMENT ON COLUMN public.app_notifications.id IS 'UUID primary key.';
COMMENT ON COLUMN public.app_notifications.company_id IS 'Tenant company identifier.';
COMMENT ON COLUMN public.app_notifications.branch_id IS 'Optional target branch filter.';
COMMENT ON COLUMN public.app_notifications.recipient_employee_id IS 'Direct recipient employee ID (NULL = role/permission broadcast within scope).';
COMMENT ON COLUMN public.app_notifications.target_permission_key IS 'Permission key gating visibility for broadcast notifications.';
COMMENT ON COLUMN public.app_notifications.event_type IS 'Originating domain event type.';
COMMENT ON COLUMN public.app_notifications.entity_type IS 'Referenced domain entity (REFUND_REQUEST, REFUND_PAYMENT, etc.).';
COMMENT ON COLUMN public.app_notifications.entity_id IS 'String identifier of referenced entity.';
COMMENT ON COLUMN public.app_notifications.title_en IS 'English notification title.';
COMMENT ON COLUMN public.app_notifications.title_ar IS 'Arabic notification title.';
COMMENT ON COLUMN public.app_notifications.body_en IS 'English notification body.';
COMMENT ON COLUMN public.app_notifications.body_ar IS 'Arabic notification body.';
COMMENT ON COLUMN public.app_notifications.action_url IS 'In-app route navigated on click.';
COMMENT ON COLUMN public.app_notifications.is_read IS 'Whether recipient has acknowledged the notification.';
COMMENT ON COLUMN public.app_notifications.read_at IS 'Timestamp when marked read.';
COMMENT ON COLUMN public.app_notifications.created_at IS 'Notification creation timestamp.';

-- ============================================================================
-- 2. IMMUTABILITY & INTEGRITY TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.prevent_refund_record_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Refund records in table % are financially immutable and cannot be deleted', TG_TABLE_NAME
    USING ERRCODE = 'check_violation';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_refund_requests_delete ON public.refund_requests;
CREATE TRIGGER trg_prevent_refund_requests_delete
  BEFORE DELETE ON public.refund_requests
  FOR EACH ROW EXECUTE FUNCTION public.prevent_refund_record_delete();

DROP TRIGGER IF EXISTS trg_prevent_refund_items_delete ON public.refund_items;
CREATE TRIGGER trg_prevent_refund_items_delete
  BEFORE DELETE ON public.refund_items
  FOR EACH ROW EXECUTE FUNCTION public.prevent_refund_record_delete();

DROP TRIGGER IF EXISTS trg_prevent_refund_approvals_delete ON public.refund_approvals;
CREATE TRIGGER trg_prevent_refund_approvals_delete
  BEFORE DELETE ON public.refund_approvals
  FOR EACH ROW EXECUTE FUNCTION public.prevent_refund_record_delete();

DROP TRIGGER IF EXISTS trg_prevent_refund_inspections_delete ON public.refund_inspections;
CREATE TRIGGER trg_prevent_refund_inspections_delete
  BEFORE DELETE ON public.refund_inspections
  FOR EACH ROW EXECUTE FUNCTION public.prevent_refund_record_delete();

DROP TRIGGER IF EXISTS trg_prevent_refund_item_dispositions_delete ON public.refund_item_dispositions;
CREATE TRIGGER trg_prevent_refund_item_dispositions_delete
  BEFORE DELETE ON public.refund_item_dispositions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_refund_record_delete();

DROP TRIGGER IF EXISTS trg_prevent_refund_payments_delete ON public.refund_payments;
CREATE TRIGGER trg_prevent_refund_payments_delete
  BEFORE DELETE ON public.refund_payments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_refund_record_delete();

CREATE OR REPLACE FUNCTION public.prevent_refund_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Append-only audit table % cannot be updated or deleted', TG_TABLE_NAME
    USING ERRCODE = 'check_violation';
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_refund_status_history ON public.refund_status_history;
CREATE TRIGGER trg_immutable_refund_status_history
  BEFORE UPDATE OR DELETE ON public.refund_status_history
  FOR EACH ROW EXECUTE FUNCTION public.prevent_refund_log_mutation();

DROP TRIGGER IF EXISTS trg_immutable_refund_payment_attempts ON public.refund_payment_attempts;
CREATE TRIGGER trg_immutable_refund_payment_attempts
  BEFORE UPDATE OR DELETE ON public.refund_payment_attempts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_refund_log_mutation();

CREATE OR REPLACE FUNCTION public.prevent_completed_refund_financial_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status IN ('COMPLETED', 'CLOSED') THEN
    IF NEW.company_id IS DISTINCT FROM OLD.company_id
       OR NEW.refund_number IS DISTINCT FROM OLD.refund_number
       OR NEW.sales_invoice_id IS DISTINCT FROM OLD.sales_invoice_id
       OR NEW.branch_id IS DISTINCT FROM OLD.branch_id
       OR NEW.refund_type IS DISTINCT FROM OLD.refund_type
       OR NEW.currency_id IS DISTINCT FROM OLD.currency_id
       OR NEW.exchange_rate IS DISTINCT FROM OLD.exchange_rate
       OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
       OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
       OR NEW.promotion_clawback_amount IS DISTINCT FROM OLD.promotion_clawback_amount
       OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
       OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
       OR NEW.approved_amount IS DISTINCT FROM OLD.approved_amount
       OR NEW.refunded_amount IS DISTINCT FROM OLD.refunded_amount THEN
      RAISE EXCEPTION 'Completed or closed refund % financial fields are immutable; use reversal workflow', OLD.refund_number
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_completed_refund_financial_mutation ON public.refund_requests;
CREATE TRIGGER trg_prevent_completed_refund_financial_mutation
  BEFORE UPDATE ON public.refund_requests
  FOR EACH ROW EXECUTE FUNCTION public.prevent_completed_refund_financial_mutation();

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================================

DO $$
DECLARE
  v_tbl TEXT;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY[
    'refund_reasons',
    'refund_policies',
    'refund_policy_rules',
    'refund_requests',
    'refund_items',
    'refund_approvals',
    'refund_inspections',
    'refund_item_dispositions',
    'refund_payments',
    'refund_payment_attempts',
    'refund_attachments',
    'refund_status_history',
    'app_notifications'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', v_tbl);
    EXECUTE format('DROP POLICY IF EXISTS p_service_role_all ON public.%I', v_tbl);
    EXECUTE format('CREATE POLICY p_service_role_all ON public.%I FOR ALL TO service_role USING (TRUE) WITH CHECK (TRUE)', v_tbl);
  END LOOP;
END $$;

-- Company-scoped config tables
DROP POLICY IF EXISTS p_refund_reasons_select ON public.refund_reasons;
CREATE POLICY p_refund_reasons_select ON public.refund_reasons
  FOR SELECT TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS p_refund_reasons_manage ON public.refund_reasons;
CREATE POLICY p_refund_reasons_manage ON public.refund_reasons
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('refunds.config.manage_reasons', NULL, NULL)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('refunds.config.manage_reasons', NULL, NULL)
  );

DROP POLICY IF EXISTS p_refund_policies_select ON public.refund_policies;
CREATE POLICY p_refund_policies_select ON public.refund_policies
  FOR SELECT TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS p_refund_policies_manage ON public.refund_policies;
CREATE POLICY p_refund_policies_manage ON public.refund_policies
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('refunds.config.manage_policies', NULL, NULL)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('refunds.config.manage_policies', NULL, NULL)
  );

DROP POLICY IF EXISTS p_refund_policy_rules_select ON public.refund_policy_rules;
CREATE POLICY p_refund_policy_rules_select ON public.refund_policy_rules
  FOR SELECT TO authenticated
  USING (company_id = public.current_company_id());

DROP POLICY IF EXISTS p_refund_policy_rules_manage ON public.refund_policy_rules;
CREATE POLICY p_refund_policy_rules_manage ON public.refund_policy_rules
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('refunds.config.manage_policies', NULL, NULL)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('refunds.config.manage_policies', NULL, NULL)
  );

-- refund_requests: branch-scoped + own creator fallback
DROP POLICY IF EXISTS p_refund_requests_select ON public.refund_requests;
CREATE POLICY p_refund_requests_select ON public.refund_requests
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      public.has_permission('refunds.request.view_all', NULL, NULL)
      OR (public.has_permission('refunds.request.view', branch_id, NULL) AND public.has_branch_scope(branch_id))
      OR (public.has_permission('refunds.request.view_own', branch_id, NULL) AND created_by = public.current_employee_id())
    )
  );

DROP POLICY IF EXISTS p_refund_requests_insert ON public.refund_requests;
CREATE POLICY p_refund_requests_insert ON public.refund_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND public.has_permission('refunds.request.create', branch_id, NULL)
  );

DROP POLICY IF EXISTS p_refund_requests_update ON public.refund_requests;
CREATE POLICY p_refund_requests_update ON public.refund_requests
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
    AND (
      public.has_permission('refunds.request.edit_draft', branch_id, NULL)
      OR public.has_permission('refunds.approval.approve', branch_id, NULL)
      OR public.has_permission('refunds.payment.process', branch_id, NULL)
      OR public.has_permission('refunds.inventory.process', branch_id, NULL)
    )
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_branch_scope(branch_id)
  );

-- Child tables inheriting access from refund_requests
DROP POLICY IF EXISTS p_refund_items_select ON public.refund_items;
CREATE POLICY p_refund_items_select ON public.refund_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id));

DROP POLICY IF EXISTS p_refund_items_insert ON public.refund_items;
CREATE POLICY p_refund_items_insert ON public.refund_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.refund_requests rr
      WHERE rr.id = refund_id
        AND rr.company_id = public.current_company_id()
        AND public.has_branch_scope(rr.branch_id)
    )
  );

DROP POLICY IF EXISTS p_refund_items_update ON public.refund_items;
CREATE POLICY p_refund_items_update ON public.refund_items
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id));

DROP POLICY IF EXISTS p_refund_approvals_select ON public.refund_approvals;
CREATE POLICY p_refund_approvals_select ON public.refund_approvals
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id));

DROP POLICY IF EXISTS p_refund_approvals_write ON public.refund_approvals;
CREATE POLICY p_refund_approvals_write ON public.refund_approvals
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.refund_requests rr
      WHERE rr.id = refund_id
        AND rr.company_id = public.current_company_id()
        AND public.has_branch_scope(rr.branch_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.refund_requests rr
      WHERE rr.id = refund_id
        AND rr.company_id = public.current_company_id()
        AND public.has_branch_scope(rr.branch_id)
    )
  );

DROP POLICY IF EXISTS p_refund_inspections_select ON public.refund_inspections;
CREATE POLICY p_refund_inspections_select ON public.refund_inspections
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id)
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS p_refund_inspections_write ON public.refund_inspections;
CREATE POLICY p_refund_inspections_write ON public.refund_inspections
  FOR ALL TO authenticated
  USING (
    public.has_warehouse_scope(warehouse_id)
    AND public.has_permission('refunds.inspection.inspect_items', NULL, warehouse_id)
  )
  WITH CHECK (
    public.has_warehouse_scope(warehouse_id)
    AND public.has_permission('refunds.inspection.inspect_items', NULL, warehouse_id)
  );

DROP POLICY IF EXISTS p_refund_item_dispositions_select ON public.refund_item_dispositions;
CREATE POLICY p_refund_item_dispositions_select ON public.refund_item_dispositions
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id)
    AND public.has_warehouse_scope(warehouse_id)
  );

DROP POLICY IF EXISTS p_refund_item_dispositions_write ON public.refund_item_dispositions;
CREATE POLICY p_refund_item_dispositions_write ON public.refund_item_dispositions
  FOR ALL TO authenticated
  USING (
    public.has_warehouse_scope(warehouse_id)
    AND public.has_permission('refunds.inventory.process', NULL, warehouse_id)
  )
  WITH CHECK (
    public.has_warehouse_scope(warehouse_id)
    AND public.has_permission('refunds.inventory.process', NULL, warehouse_id)
  );

DROP POLICY IF EXISTS p_refund_payments_select ON public.refund_payments;
CREATE POLICY p_refund_payments_select ON public.refund_payments
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id)
  );

DROP POLICY IF EXISTS p_refund_payments_write ON public.refund_payments;
CREATE POLICY p_refund_payments_write ON public.refund_payments
  FOR ALL TO authenticated
  USING (
    company_id = public.current_company_id()
    AND public.has_permission('refunds.payment.process', NULL, NULL)
  )
  WITH CHECK (
    company_id = public.current_company_id()
    AND public.has_permission('refunds.payment.process', NULL, NULL)
  );

DROP POLICY IF EXISTS p_refund_payment_attempts_select ON public.refund_payment_attempts;
CREATE POLICY p_refund_payment_attempts_select ON public.refund_payment_attempts
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.refund_payments rp WHERE rp.id = refund_payment_id));

DROP POLICY IF EXISTS p_refund_payment_attempts_insert ON public.refund_payment_attempts;
CREATE POLICY p_refund_payment_attempts_insert ON public.refund_payment_attempts
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.refund_payments rp WHERE rp.id = refund_payment_id));

DROP POLICY IF EXISTS p_refund_attachments_select ON public.refund_attachments;
CREATE POLICY p_refund_attachments_select ON public.refund_attachments
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id)
  );

DROP POLICY IF EXISTS p_refund_attachments_write ON public.refund_attachments;
CREATE POLICY p_refund_attachments_write ON public.refund_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_company_id()
    AND EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id)
  );

DROP POLICY IF EXISTS p_refund_status_history_select ON public.refund_status_history;
CREATE POLICY p_refund_status_history_select ON public.refund_status_history
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id));

DROP POLICY IF EXISTS p_refund_status_history_insert ON public.refund_status_history;
CREATE POLICY p_refund_status_history_insert ON public.refund_status_history
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.refund_requests rr WHERE rr.id = refund_id));

DROP POLICY IF EXISTS p_app_notifications_select ON public.app_notifications;
CREATE POLICY p_app_notifications_select ON public.app_notifications
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      recipient_employee_id = public.current_employee_id()
      OR (
        recipient_employee_id IS NULL
        AND (branch_id IS NULL OR public.has_branch_scope(branch_id))
        AND (target_permission_key IS NULL OR public.has_permission(target_permission_key, branch_id, NULL))
      )
    )
  );

DROP POLICY IF EXISTS p_app_notifications_update ON public.app_notifications;
CREATE POLICY p_app_notifications_update ON public.app_notifications
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_company_id()
    AND (
      recipient_employee_id = public.current_employee_id()
      OR recipient_employee_id IS NULL
    )
  );

-- ============================================================================
-- 4. RBAC MODULE, SCREENS, PERMISSIONS & ROLE GRANTS SEED
-- ============================================================================

DO $$
DECLARE
  v_mod_id SMALLINT;
BEGIN
  -- Sync identity sequences before inserting module/screens
  PERFORM setval(pg_get_serial_sequence('public.modules', 'id'), COALESCE((SELECT MAX(id) FROM public.modules), 1));
  PERFORM setval(pg_get_serial_sequence('public.screens', 'id'), COALESCE((SELECT MAX(id) FROM public.screens), 1));

  INSERT INTO public.modules (key, name, description, icon, route_prefix, display_order, is_active, is_nav_visible)
  VALUES (
    'refunds',
    'Refund Management',
    'Unified enterprise omnichannel refund, return inspection, inventory disposition, approval, and payout governance',
    'RotateCcw',
    '/refunds',
    48,
    TRUE,
    TRUE
  )
  ON CONFLICT (key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    icon = EXCLUDED.icon,
    route_prefix = EXCLUDED.route_prefix,
    is_active = TRUE
  RETURNING id INTO v_mod_id;

  -- Register canonical 3-segment module.resource.action permissions (44 permissions)
  INSERT INTO public.permissions (id, key, module_id, resource, action, display_name, description, sensitivity, is_active)
  VALUES
    (gen_random_uuid(), 'refunds.request.view', v_mod_id, 'request', 'view', 'View Refunds Overview', 'Access refund workspace within authorized scope', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.view_all', v_mod_id, 'request', 'view_all', 'View All Refunds', 'View refunds across all branches company-wide', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.request.view_branch', v_mod_id, 'request', 'view_branch', 'View Branch Refunds', 'View refunds belonging to assigned branches', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.view_own', v_mod_id, 'request', 'view_own', 'View Own Refunds', 'View refunds initiated by the signed-in employee', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.view_details', v_mod_id, 'request', 'view_details', 'View Refund Details', 'Inspect line items, pricing math, approvals, and settlements', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.view_history', v_mod_id, 'request', 'view_history', 'View Refund History', 'Read refund status transition timeline', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.view_audit', v_mod_id, 'request', 'view_audit', 'View Refund Audit Trail', 'Read sensitive policy override and audit trail logs', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.request.create', v_mod_id, 'request', 'create', 'Create Refund Request', 'Initiate standard refund requests', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.create_pos', v_mod_id, 'request', 'create_pos', 'Create POS Refund', 'Process returns and exchanges directly from POS terminal', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.create_management', v_mod_id, 'request', 'create_management', 'Create Management Refund', 'Create back-office refund requests across channels', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.edit_draft', v_mod_id, 'request', 'edit_draft', 'Edit Draft Refund', 'Modify DRAFT refund requests prior to submission', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.submit', v_mod_id, 'request', 'submit', 'Submit Refund Request', 'Submit draft refunds for auto-approval or review', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.request.cancel', v_mod_id, 'request', 'cancel', 'Cancel Refund Request', 'Cancel non-completed refund requests and release invoice quantities', 'MEDIUM', TRUE),
    (gen_random_uuid(), 'refunds.approval.approve', v_mod_id, 'approval', 'approve', 'Approve Refund Request', 'Approve pending refund requests within authority limits', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.approval.reject', v_mod_id, 'approval', 'reject', 'Reject Refund Request', 'Reject pending refund requests with reason', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.approval.approve_high_value', v_mod_id, 'approval', 'approve_high_value', 'Approve High-Value Refund', 'Approve escalated multi-level high-value refunds', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.approval.override_policy', v_mod_id, 'approval', 'override_policy', 'Override Refund Policy', 'Approve policy exceptions outside normal rules', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.approval.approve_without_receipt', v_mod_id, 'approval', 'approve_without_receipt', 'Approve Without Receipt', 'Approve refunds lacking an original sales invoice', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.approval.approve_without_return', v_mod_id, 'approval', 'approve_without_return', 'Approve Without Return', 'Approve financial refunds without physical return of goods', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.inspection.receive_items', v_mod_id, 'inspection', 'receive_items', 'Receive Returned Items', 'Mark physically returned goods as received in warehouse', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.inspection.inspect_items', v_mod_id, 'inspection', 'inspect_items', 'Inspect Returned Items', 'Record warehouse quality inspection outcomes', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.inspection.record_disposition', v_mod_id, 'inspection', 'record_disposition', 'Record Item Disposition', 'Assign split dispositions across restock, quarantine, scrap, or supplier return', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.inventory.process', v_mod_id, 'inventory', 'process', 'Process Refund Inventory', 'Execute stock posting from inspected dispositions', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.inventory.process_damaged', v_mod_id, 'inventory', 'process_damaged', 'Process Damaged Inventory', 'Post damaged/scrap/quarantine stock movements', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.inventory.process_supplier_return', v_mod_id, 'inventory', 'process_supplier_return', 'Process Supplier Return', 'Link defective dispositions to supplier purchase returns', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.payment.process', v_mod_id, 'payment', 'process', 'Process Refund Payment', 'Execute refund payouts across configured tender channels', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.payment.process_cash', v_mod_id, 'payment', 'process_cash', 'Process Cash Refund', 'Disburse cash refund payouts and record drawer cash movements', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.payment.process_card', v_mod_id, 'payment', 'process_card', 'Process Card Refund', 'Trigger gateway card reversal/refund transactions', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.payment.process_wallet', v_mod_id, 'payment', 'process_wallet', 'Process Digital Wallet Refund', 'Process refund payouts to digital wallets', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.payment.process_store_credit', v_mod_id, 'payment', 'process_store_credit', 'Issue Store Credit Refund', 'Credit customer store credit wallet upon refund', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.payment.retry', v_mod_id, 'payment', 'retry', 'Retry Failed Refund Payment', 'Re-enqueue or retry failed payment attempts idempotently', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.payment.reconcile', v_mod_id, 'payment', 'reconcile', 'Reconcile Refund Payment', 'Mark settled refund payouts as financially reconciled', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.exception.without_invoice', v_mod_id, 'exception', 'without_invoice', 'Create Without-Invoice Refund', 'Initiate manual refund requests without an invoice', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.exception.without_return', v_mod_id, 'exception', 'without_return', 'Create Without-Return Refund', 'Initiate goodwill/service refunds without returning items', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.exception.override_return_period', v_mod_id, 'exception', 'override_return_period', 'Override Return Window', 'Bypass max return days policy restriction', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.exception.override_limit', v_mod_id, 'exception', 'override_limit', 'Override Refund Amount Limit', 'Bypass role or policy monetary limits with audit justification', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.exception.perform_reversal', v_mod_id, 'exception', 'perform_reversal', 'Reverse Completed Refund', 'Execute compensating reversal on a completed refund', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.reports.view', v_mod_id, 'reports', 'view', 'View Refund Reports', 'Access 15 scoped refund analytical reports', 'STANDARD', TRUE),
    (gen_random_uuid(), 'refunds.reports.export', v_mod_id, 'reports', 'export', 'Export Refund Reports', 'Export refund datasets to CSV/JSON with audit log', 'MEDIUM', TRUE),
    (gen_random_uuid(), 'refunds.config.manage_reasons', v_mod_id, 'config', 'manage_reasons', 'Manage Refund Reasons', 'Create and edit bilingual refund reason codes', 'HIGH', TRUE),
    (gen_random_uuid(), 'refunds.config.manage_policies', v_mod_id, 'config', 'manage_policies', 'Manage Refund Policies', 'Create and modify refund policies and scoped rules', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.config.manage_approval_rules', v_mod_id, 'config', 'manage_approval_rules', 'Manage Refund Approval Rules', 'Configure multi-level approval thresholds and escalation', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.config.manage_settings', v_mod_id, 'config', 'manage_settings', 'Manage Refund Module Settings', 'Configure refund operational defaults', 'CRITICAL', TRUE),
    (gen_random_uuid(), 'refunds.exchange.process', v_mod_id, 'exchange', 'process', 'Process Return & Exchange', 'Execute atomic return plus replacement sale exchange transactions', 'HIGH', TRUE)
  ON CONFLICT (key) DO UPDATE SET
    module_id = EXCLUDED.module_id,
    resource = EXCLUDED.resource,
    action = EXCLUDED.action,
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    sensitivity = EXCLUDED.sensitivity,
    is_active = TRUE;

  -- Register Refund UI screens
  INSERT INTO public.screens (module_id, key, name, description, route_path, required_permission_key, display_order, is_active, is_nav_visible)
  VALUES
    (v_mod_id, 'refunds.dashboard', 'Refunds Overview', 'Refund operational command dashboard & KPIs', '/refunds', 'refunds.request.view', 660, TRUE, TRUE),
    (v_mod_id, 'refunds.list', 'Refund Requests Queue', 'Searchable queue of refund requests filtered by branch and status tracks', '/refunds/list', 'refunds.request.view', 662, TRUE, TRUE),
    (v_mod_id, 'refunds.create', 'New Refund Request', 'Initiate management refund, exchange, cancellation, or without-invoice exception', '/refunds/new', 'refunds.request.create', 664, TRUE, TRUE),
    (v_mod_id, 'refunds.detail', 'Refund Request Detail', 'Full lifecycle view across calculation, approvals, inspection, and payments', '/refunds/$refundId', 'refunds.request.view_details', 666, TRUE, FALSE),
    (v_mod_id, 'refunds.approve', 'Refund Approval Desk', 'Supervisor approval and rejection review workspace', '/refunds/$refundId/approve', 'refunds.approval.approve', 668, TRUE, FALSE),
    (v_mod_id, 'refunds.inspect', 'Warehouse Inspection & Disposition', 'Receiving, QC inspection, and split stock disposition execution', '/refunds/$refundId/inspect', 'refunds.inspection.inspect_items', 670, TRUE, FALSE),
    (v_mod_id, 'refunds.payment', 'Refund Payout & Reconciliation', 'Split tender payout execution, retries, and finance reconciliation', '/refunds/$refundId/payment', 'refunds.payment.process', 672, TRUE, FALSE),
    (v_mod_id, 'refunds.reports', 'Refund Analytics & Reports', '15 scoped operational, financial, inspection, and risk reports', '/refunds/reports', 'refunds.reports.view', 674, TRUE, TRUE),
    (v_mod_id, 'refunds.config', 'Refund Policies & Reasons', 'Configure refund reasons, scoped policies, and approval thresholds', '/refunds/config', 'refunds.config.manage_policies', 676, TRUE, TRUE)
  ON CONFLICT (key) DO UPDATE SET
    module_id = EXCLUDED.module_id,
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    route_path = EXCLUDED.route_path,
    required_permission_key = EXCLUDED.required_permission_key,
    display_order = EXCLUDED.display_order,
    is_active = TRUE,
    is_nav_visible = EXCLUDED.is_nav_visible;

  -- Upsert new refund-specific roles (plus guarantee standard roles exist)
  INSERT INTO public.roles (id, key, name, description, role_type, is_system_protected, is_active)
  VALUES
    (gen_random_uuid(), 'refund_officer', 'Refund Officer', 'Dedicated multi-branch refund specialist handling high-value approvals, payouts, and exceptions', 'BUSINESS', FALSE, TRUE),
    (gen_random_uuid(), 'inventory_officer', 'Inventory Officer', 'Warehouse specialist performing physical receiving, quality inspection, and split stock dispositions', 'BUSINESS', FALSE, TRUE)
  ON CONFLICT (key) DO NOTHING;

  -- Grant all refund permissions to full-authority admin roles
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.module_id = v_mod_id
  WHERE r.key IN ('super_admin', 'system_owner', 'company_admin')
  ON CONFLICT DO NOTHING;

  -- Cashier & POS Cashier
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'refunds.request.view',
    'refunds.request.view_own',
    'refunds.request.view_details',
    'refunds.request.view_history',
    'refunds.request.create',
    'refunds.request.create_pos',
    'refunds.request.edit_draft',
    'refunds.request.submit',
    'refunds.request.cancel',
    'refunds.payment.process_cash',
    'refunds.payment.process_store_credit',
    'refunds.exchange.process'
  ])
  WHERE r.key IN ('cashier', 'pos_cashier')
  ON CONFLICT DO NOTHING;

  -- Senior Cashier
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'refunds.request.view',
    'refunds.request.view_branch',
    'refunds.request.view_own',
    'refunds.request.view_details',
    'refunds.request.view_history',
    'refunds.request.create',
    'refunds.request.create_pos',
    'refunds.request.edit_draft',
    'refunds.request.submit',
    'refunds.request.cancel',
    'refunds.approval.approve',
    'refunds.approval.reject',
    'refunds.payment.process',
    'refunds.payment.process_cash',
    'refunds.payment.process_card',
    'refunds.payment.process_wallet',
    'refunds.payment.process_store_credit',
    'refunds.exchange.process'
  ])
  WHERE r.key = 'senior_cashier'
  ON CONFLICT DO NOTHING;

  -- Branch Manager / Store Manager / POS Manager
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'refunds.request.view',
    'refunds.request.view_branch',
    'refunds.request.view_details',
    'refunds.request.view_history',
    'refunds.request.view_audit',
    'refunds.request.create',
    'refunds.request.create_pos',
    'refunds.request.create_management',
    'refunds.request.edit_draft',
    'refunds.request.submit',
    'refunds.request.cancel',
    'refunds.approval.approve',
    'refunds.approval.reject',
    'refunds.approval.override_policy',
    'refunds.exception.override_return_period',
    'refunds.payment.process',
    'refunds.payment.process_cash',
    'refunds.payment.process_card',
    'refunds.payment.process_wallet',
    'refunds.payment.process_store_credit',
    'refunds.payment.retry',
    'refunds.exchange.process',
    'refunds.reports.view',
    'refunds.reports.export'
  ])
  WHERE r.key IN ('branch_manager', 'store_manager', 'pos_manager')
  ON CONFLICT DO NOTHING;

  -- Refund Officer (excludes config/policy setup unless also granted, covers high-value approvals & exceptions)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'refunds.request.view',
    'refunds.request.view_all',
    'refunds.request.view_branch',
    'refunds.request.view_details',
    'refunds.request.view_history',
    'refunds.request.view_audit',
    'refunds.request.create',
    'refunds.request.create_management',
    'refunds.request.edit_draft',
    'refunds.request.submit',
    'refunds.request.cancel',
    'refunds.approval.approve',
    'refunds.approval.reject',
    'refunds.approval.approve_high_value',
    'refunds.approval.override_policy',
    'refunds.approval.approve_without_receipt',
    'refunds.approval.approve_without_return',
    'refunds.exception.without_invoice',
    'refunds.exception.without_return',
    'refunds.exception.override_return_period',
    'refunds.exception.override_limit',
    'refunds.payment.process',
    'refunds.payment.process_cash',
    'refunds.payment.process_card',
    'refunds.payment.process_wallet',
    'refunds.payment.process_store_credit',
    'refunds.payment.retry',
    'refunds.exchange.process',
    'refunds.reports.view',
    'refunds.reports.export'
  ])
  WHERE r.key = 'refund_officer'
  ON CONFLICT DO NOTHING;

  -- Warehouse & Inventory Managers/Officers
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'refunds.request.view',
    'refunds.request.view_branch',
    'refunds.request.view_details',
    'refunds.request.view_history',
    'refunds.inspection.receive_items',
    'refunds.inspection.inspect_items',
    'refunds.inspection.record_disposition',
    'refunds.inventory.process',
    'refunds.inventory.process_damaged',
    'refunds.inventory.process_supplier_return',
    'refunds.reports.view'
  ])
  WHERE r.key IN ('inventory_manager', 'warehouse_manager', 'inventory_officer')
  ON CONFLICT DO NOTHING;

  -- Accountant (financial payout, retry, reconcile, reversal, reporting & audit)
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id
  FROM public.roles r
  JOIN public.permissions p ON p.key = ANY(ARRAY[
    'refunds.request.view',
    'refunds.request.view_all',
    'refunds.request.view_details',
    'refunds.request.view_history',
    'refunds.request.view_audit',
    'refunds.payment.process',
    'refunds.payment.process_cash',
    'refunds.payment.process_card',
    'refunds.payment.process_wallet',
    'refunds.payment.process_store_credit',
    'refunds.payment.retry',
    'refunds.payment.reconcile',
    'refunds.exception.perform_reversal',
    'refunds.reports.view',
    'refunds.reports.export'
  ])
  WHERE r.key = 'accountant'
  ON CONFLICT DO NOTHING;
END $$;
