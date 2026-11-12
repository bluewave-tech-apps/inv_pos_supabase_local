-- =============================================================================
-- Migration: 20261112000002_price_list_immutability_trigger
-- Description: PostgreSQL triggers preventing modifications or deletions on
--              price list items and quantity tiers belonging to PUBLISHED or
--              RETIRED versions (Feature 012 - Invariant SC-003)
-- =============================================================================

CREATE OR REPLACE FUNCTION trg_enforce_published_version_immutability()
RETURNS TRIGGER AS $$
DECLARE
  v_status VARCHAR(30);
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT status INTO v_status FROM price_list_versions WHERE id = OLD.price_list_version_id;
  ELSE
    SELECT status INTO v_status FROM price_list_versions WHERE id = NEW.price_list_version_id;
  END IF;

  IF v_status IN ('PUBLISHED', 'RETIRED') THEN
    RAISE EXCEPTION 'CANNOT_MODIFY_PUBLISHED_VERSION: Modifications or deletions to price items in a % version are strictly prohibited.', v_status;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_price_list_items_immutability ON price_list_items;
CREATE TRIGGER trg_price_list_items_immutability
BEFORE INSERT OR UPDATE OR DELETE ON price_list_items
FOR EACH ROW EXECUTE FUNCTION trg_enforce_published_version_immutability();

-- Quantity tier immutability protection
CREATE OR REPLACE FUNCTION trg_enforce_published_version_tier_immutability()
RETURNS TRIGGER AS $$
DECLARE
  v_status VARCHAR(30);
  v_item_id BIGINT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_item_id := OLD.price_list_item_id;
  ELSE
    v_item_id := NEW.price_list_item_id;
  END IF;

  SELECT v.status INTO v_status
  FROM price_list_items i
  JOIN price_list_versions v ON v.id = i.price_list_version_id
  WHERE i.id = v_item_id;

  IF v_status IN ('PUBLISHED', 'RETIRED') THEN
    RAISE EXCEPTION 'CANNOT_MODIFY_PUBLISHED_VERSION: Modifications or deletions to quantity tiers in a % version are strictly prohibited.', v_status;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_price_list_tiers_immutability ON price_list_quantity_tiers;
CREATE TRIGGER trg_price_list_tiers_immutability
BEFORE INSERT OR UPDATE OR DELETE ON price_list_quantity_tiers
FOR EACH ROW EXECUTE FUNCTION trg_enforce_published_version_tier_immutability();
