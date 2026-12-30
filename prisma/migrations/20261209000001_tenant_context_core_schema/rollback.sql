-- =============================================================================
-- Rollback for: 20261209000001_tenant_context_core_schema
-- =============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_notify_support_sessions_change ON bluewave_core.tenant_support_sessions;
DROP TRIGGER IF EXISTS trg_notify_tenant_settings_change ON bluewave_core.tenant_settings;
DROP TRIGGER IF EXISTS trg_notify_tenant_users_change ON bluewave_core.tenant_users;
DROP TRIGGER IF EXISTS trg_notify_subscriptions_change ON bluewave_core.subscriptions;
DROP TRIGGER IF EXISTS trg_notify_deployments_change ON bluewave_core.tenant_deployments;
DROP TRIGGER IF EXISTS trg_notify_tenants_change ON bluewave_core.tenants;
DROP TRIGGER IF EXISTS trg_tenants_sync_owner_user ON bluewave_core.tenants;

DROP FUNCTION IF EXISTS bluewave_core.notify_tenant_context_change();
DROP FUNCTION IF EXISTS bluewave_core.sync_tenant_owner_to_tenant_users();
DROP FUNCTION IF EXISTS bluewave_core.resolve_user_tenant_context_raw(uuid, text);
DROP FUNCTION IF EXISTS bluewave_core.validate_tenant_schema_ready(text);

DROP TABLE IF EXISTS bluewave_core.tenant_support_sessions;
DROP TRIGGER IF EXISTS trg_tenant_users_prevent_reparent ON bluewave_core.tenant_users;
DROP TRIGGER IF EXISTS trg_tenant_users_set_updated_at ON bluewave_core.tenant_users;
DROP FUNCTION IF EXISTS bluewave_core.prevent_tenant_user_reparenting();
DROP TABLE IF EXISTS bluewave_core.tenant_users;

DROP INDEX IF EXISTS bluewave_core.uq_bw_notification_events_dedup_key;
ALTER TABLE bluewave_core.notification_events DROP COLUMN IF EXISTS dedup_key;

ALTER TABLE bluewave_core.tenant_settings
  DROP COLUMN IF EXISTS expiry_warning_days,
  DROP COLUMN IF EXISTS notify_staff_operational_alerts;

DROP INDEX IF EXISTS bluewave_core.idx_tenant_deployments_external_company_id;
DROP INDEX IF EXISTS bluewave_core.uq_tenant_deployments_dedicated_schema;

ALTER TABLE bluewave_core.tenants
  DROP CONSTRAINT IF EXISTS tenants_tenant_schema_name_check;

ALTER TABLE bluewave_core.tenant_deployments
  DROP CONSTRAINT IF EXISTS tenant_deployments_schema_name_check;

ALTER TABLE bluewave_core.tenant_deployments
  DROP CONSTRAINT IF EXISTS tenant_deployments_deployment_mode_check;

ALTER TABLE bluewave_core.tenant_deployments
  ADD CONSTRAINT tenant_deployments_deployment_mode_check
  CHECK (deployment_mode = ANY (ARRAY['manual_pending'::text, 'shared_schema'::text, 'dedicated_db'::text]));

ALTER TABLE bluewave_core.tenant_deployments
  DROP COLUMN IF EXISTS schema_name;

COMMIT;
