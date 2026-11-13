-- Feature 013: Promotion Version Immutability & Append-Only Financial/Audit Guards

-- 1. Block structural mutations or deletes on locked promotion versions
CREATE OR REPLACE FUNCTION prevent_locked_promotion_version_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_locked THEN
      RAISE EXCEPTION 'Cannot delete locked promotion_version id=%', OLD.id
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.is_locked THEN
    IF NEW.is_locked IS DISTINCT FROM OLD.is_locked
       OR NEW.version_number IS DISTINCT FROM OLD.version_number
       OR NEW.allocation_type IS DISTINCT FROM OLD.allocation_type
       OR NEW.discount_cap_amount IS DISTINCT FROM OLD.discount_cap_amount
       OR NEW.min_cart_subtotal IS DISTINCT FROM OLD.min_cart_subtotal
       OR NEW.min_cart_quantity IS DISTINCT FROM OLD.min_cart_quantity
       OR NEW.apply_once_per_order IS DISTINCT FROM OLD.apply_once_per_order
       OR NEW.snapshot_json IS DISTINCT FROM OLD.snapshot_json
       OR NEW.approved_by_employee_id IS DISTINCT FROM OLD.approved_by_employee_id
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.published_by_employee_id IS DISTINCT FROM OLD.published_by_employee_id
       OR NEW.published_at IS DISTINCT FROM OLD.published_at THEN
      RAISE EXCEPTION 'Cannot mutate locked promotion_version id=% (create a new version instead)', OLD.id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_promotion_versions_immutability ON promotion_versions;
CREATE TRIGGER trg_promotion_versions_immutability
BEFORE UPDATE OR DELETE ON promotion_versions
FOR EACH ROW EXECUTE FUNCTION prevent_locked_promotion_version_mutation();

-- 2. Block child rule mutations when parent promotion_version is locked
CREATE OR REPLACE FUNCTION prevent_locked_version_child_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_version_id BIGINT;
  v_locked BOOLEAN := FALSE;
BEGIN
  IF TG_TABLE_NAME = 'promotion_conditions' THEN
    SELECT cg.promotion_version_id INTO v_version_id
    FROM promotion_condition_groups cg
    WHERE cg.id = COALESCE(NEW.condition_group_id, OLD.condition_group_id);
  ELSE
    v_version_id := COALESCE(NEW.promotion_version_id, OLD.promotion_version_id);
  END IF;

  IF v_version_id IS NOT NULL THEN
    SELECT is_locked INTO v_locked FROM promotion_versions WHERE id = v_version_id;
    IF COALESCE(v_locked, FALSE) THEN
      RAISE EXCEPTION 'Cannot modify % for locked promotion_version id=%', TG_TABLE_NAME, v_version_id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lock_cond_groups ON promotion_condition_groups;
CREATE TRIGGER trg_lock_cond_groups BEFORE INSERT OR UPDATE OR DELETE ON promotion_condition_groups
FOR EACH ROW EXECUTE FUNCTION prevent_locked_version_child_mutation();

DROP TRIGGER IF EXISTS trg_lock_conditions ON promotion_conditions;
CREATE TRIGGER trg_lock_conditions BEFORE INSERT OR UPDATE OR DELETE ON promotion_conditions
FOR EACH ROW EXECUTE FUNCTION prevent_locked_version_child_mutation();

DROP TRIGGER IF EXISTS trg_lock_rewards ON promotion_rewards;
CREATE TRIGGER trg_lock_rewards BEFORE INSERT OR UPDATE OR DELETE ON promotion_rewards
FOR EACH ROW EXECUTE FUNCTION prevent_locked_version_child_mutation();

DROP TRIGGER IF EXISTS trg_lock_scopes ON promotion_scopes;
CREATE TRIGGER trg_lock_scopes BEFORE INSERT OR UPDATE OR DELETE ON promotion_scopes
FOR EACH ROW EXECUTE FUNCTION prevent_locked_version_child_mutation();

DROP TRIGGER IF EXISTS trg_lock_channels ON promotion_channels;
CREATE TRIGGER trg_lock_channels BEFORE INSERT OR UPDATE OR DELETE ON promotion_channels
FOR EACH ROW EXECUTE FUNCTION prevent_locked_version_child_mutation();

DROP TRIGGER IF EXISTS trg_lock_schedules ON promotion_schedules;
CREATE TRIGGER trg_lock_schedules BEFORE INSERT OR UPDATE OR DELETE ON promotion_schedules
FOR EACH ROW EXECUTE FUNCTION prevent_locked_version_child_mutation();

-- 3. Enforce append-only on audit logs, financial applications, application lines, and redemptions
CREATE OR REPLACE FUNCTION prevent_append_only_promotion_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is strictly append-only and cannot be %d', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_append_only_promo_audit ON promotion_audit_logs;
CREATE TRIGGER trg_append_only_promo_audit BEFORE UPDATE OR DELETE ON promotion_audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_append_only_promotion_mutation();

DROP TRIGGER IF EXISTS trg_append_only_promo_apps ON promotion_applications;
CREATE TRIGGER trg_append_only_promo_apps BEFORE UPDATE OR DELETE ON promotion_applications
FOR EACH ROW EXECUTE FUNCTION prevent_append_only_promotion_mutation();

DROP TRIGGER IF EXISTS trg_append_only_promo_app_lines ON promotion_application_lines;
CREATE TRIGGER trg_append_only_promo_app_lines BEFORE UPDATE OR DELETE ON promotion_application_lines
FOR EACH ROW EXECUTE FUNCTION prevent_append_only_promotion_mutation();

DROP TRIGGER IF EXISTS trg_append_only_coupon_redemptions ON coupon_redemptions;
CREATE TRIGGER trg_append_only_coupon_redemptions BEFORE UPDATE OR DELETE ON coupon_redemptions
FOR EACH ROW EXECUTE FUNCTION prevent_append_only_promotion_mutation();

-- 4. Revoke UPDATE/DELETE privileges at database role level
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE UPDATE, DELETE ON promotion_audit_logs FROM PUBLIC, authenticated;
    REVOKE UPDATE, DELETE ON promotion_applications FROM PUBLIC, authenticated;
    REVOKE UPDATE, DELETE ON promotion_application_lines FROM PUBLIC, authenticated;
    REVOKE UPDATE, DELETE ON coupon_redemptions FROM PUBLIC, authenticated;
  ELSE
    REVOKE UPDATE, DELETE ON promotion_audit_logs FROM PUBLIC;
    REVOKE UPDATE, DELETE ON promotion_applications FROM PUBLIC;
    REVOKE UPDATE, DELETE ON promotion_application_lines FROM PUBLIC;
    REVOKE UPDATE, DELETE ON coupon_redemptions FROM PUBLIC;
  END IF;
END $$;

