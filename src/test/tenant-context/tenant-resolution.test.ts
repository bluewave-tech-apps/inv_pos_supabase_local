import crypto from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import { clearTenantContextCache } from '@/modules/tenant-context/services/tenant-context-cache.server'
import { resolveTenantContext } from '@/modules/tenant-context/services/tenant-context-resolver.server'
import { validateTenantSchema } from '@/modules/tenant-context/services/schema-validator.server'

describe('Tenant Context Resolution & Schema Validation (Integration)', () => {
  const ownerAuthId = crypto.randomUUID()
  const dependentAuthId = crypto.randomUUID()
  const unassignedAuthId = crypto.randomUUID()
  const pendingRegAuthId = crypto.randomUUID()
  const pendingRegEmail = `pending.${Date.now()}@example.test`
  let createdTenantId = ''
  let createdSubscriptionId = ''
  let createdRegId = ''

  beforeAll(async () => {
    const planRes = await queryBluewaveCore<{ plan_id: string; plan_version_id: string }>(
      `SELECT p.id AS plan_id, pv.id AS plan_version_id
       FROM bluewave_core.plans p
       JOIN bluewave_core.plan_versions pv ON pv.plan_id = p.id AND pv.is_active = true
       WHERE p.status = 'published'
       LIMIT 1`,
    )
    const plan = planRes.rows[0]
    expect(plan).toBeDefined()

    const code = `BW-T-TEST-${Date.now().toString().slice(-6)}`
    const tenantRes = await queryBluewaveCore<{ id: string }>(
      `INSERT INTO bluewave_core.tenants (
         tenant_code, slug, company_name, legal_name, email,
         owner_auth_user_id, owner_name, owner_email, status
       )
       VALUES ($1, $2, 'Test Tenant Co', 'Test Tenant Co', $3, $4::uuid, 'Owner User', $3, 'active')
       RETURNING id`,
      [code, code.toLowerCase(), `owner.${Date.now()}@example.test`, ownerAuthId],
    )
    createdTenantId = tenantRes.rows[0].id

    await queryBluewaveCore(
      `INSERT INTO bluewave_core.tenant_settings (tenant_id) VALUES ($1::uuid)`,
      [createdTenantId],
    )

    await queryBluewaveCore(
      `INSERT INTO bluewave_core.tenant_deployments (
         tenant_id, deployment_mode, schema_name, external_company_id, provision_status, provisioned_at
       )
       VALUES ($1::uuid, 'shared_schema', 'public', 336, 'active', now())`,
      [createdTenantId],
    )

    // Dependent staff user under parent tenant (must inherit parent tenant)
    await queryBluewaveCore(
      `INSERT INTO bluewave_core.tenant_users (
         auth_user_id, parent_tenant_id, user_type, email, status
       )
       VALUES ($1::uuid, $2::uuid, 'tenant_user', $3, 'active')`,
      [dependentAuthId, createdTenantId, `staff.${Date.now()}@example.test`],
    )

    const subRes = await queryBluewaveCore<{ id: string }>(
      `INSERT INTO bluewave_core.subscriptions (
         tenant_id, plan_id, plan_version_id, billing_interval_code, currency_code,
         is_primary, status, current_period_start, current_period_end
       )
       VALUES (
         $1::uuid, $2::uuid, $3::uuid, 'monthly', 'USD',
         true, 'active', now(), now() + interval '30 days'
       )
       RETURNING id`,
      [createdTenantId, plan.plan_id, plan.plan_version_id],
    )
    createdSubscriptionId = subRes.rows[0].id

    const regRes = await queryBluewaveCore<{ id: string }>(
      `INSERT INTO bluewave_core.tenant_registration_requests (
         request_code, company_name, contact_name, email, phone, status
       )
       VALUES ($1, 'Pending Workspace LLC', 'Pending Contact', $2, '+1000000000', 'pending')
       RETURNING id`,
      [`REG-TEST-${Date.now().toString().slice(-6)}`, pendingRegEmail],
    )
    createdRegId = regRes.rows[0].id
  })

  afterAll(async () => {
    clearTenantContextCache()
    if (createdRegId) {
      await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_registration_requests WHERE id = $1::uuid`, [createdRegId])
    }
    if (createdSubscriptionId) {
      await queryBluewaveCore(`DELETE FROM bluewave_core.subscriptions WHERE id = $1::uuid`, [createdSubscriptionId])
    }
    if (createdTenantId) {
      await queryBluewaveCore(`DELETE FROM bluewave_core.notification_events WHERE entity_id = $1::uuid`, [createdTenantId])
      await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_status_history WHERE tenant_id = $1::uuid`, [createdTenantId])
      await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_users WHERE parent_tenant_id = $1::uuid`, [createdTenantId])
      await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_deployments WHERE tenant_id = $1::uuid`, [createdTenantId])
      await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_settings WHERE tenant_id = $1::uuid`, [createdTenantId])
      await queryBluewaveCore(`DELETE FROM bluewave_core.tenants WHERE id = $1::uuid`, [createdTenantId])
    }
  })

  beforeEach(async () => {
    clearTenantContextCache()
    await queryBluewaveCore(
      `UPDATE bluewave_core.tenants SET status = 'active', deleted_at = NULL WHERE id = $1::uuid`,
      [createdTenantId],
    )
    await queryBluewaveCore(
      `UPDATE bluewave_core.tenant_deployments SET schema_name = 'public', provision_status = 'active' WHERE tenant_id = $1::uuid`,
      [createdTenantId],
    )
    await queryBluewaveCore(
      `UPDATE bluewave_core.subscriptions SET status = 'active', current_period_end = now() + interval '30 days' WHERE id = $1::uuid`,
      [createdSubscriptionId],
    )
  })

  it('returns unauthenticated context when no authUserId exists', async () => {
    const ctx = await resolveTenantContext({ skipNotifications: true })
    expect(ctx.access.authenticated).toBe(false)
    expect(ctx.access.decisionCode).toBe('UNAUTHENTICATED')
    expect(ctx.access.canAccessApplication).toBe(false)
  })

  it('resolves valid tenant owner and dependent user inheriting parent tenant', async () => {
    const ownerCtx = await resolveTenantContext({
      authUserId: ownerAuthId,
      bypassCache: true,
      skipNotifications: true,
    })
    expect(ownerCtx.userType).toBe('tenant_owner')
    expect(ownerCtx.tenantId).toBe(createdTenantId)
    expect(ownerCtx.access.canAccessApplication).toBe(true)
    expect(ownerCtx.schemaName).toBe('public')

    const staffCtx = await resolveTenantContext({
      authUserId: dependentAuthId,
      bypassCache: true,
      skipNotifications: true,
    })
    expect(staffCtx.userType).toBe('tenant_user')
    expect(staffCtx.parentTenantId).toBe(createdTenantId)
    expect(staffCtx.tenantOwnerId).toBe(ownerAuthId)
    expect(staffCtx.access.canAccessApplication).toBe(true)
  })

  it('resolves active system administrator without inheriting a tenant schema', async () => {
    const adminRes = await queryBluewaveCore<{ auth_user_id: string; email: string }>(
      `SELECT auth_user_id, email FROM bluewave_core.platform_users WHERE is_active = true AND status = 'active' LIMIT 1`,
    )
    const admin = adminRes.rows[0]
    expect(admin).toBeDefined()

    const ctx = await resolveTenantContext({
      authUserId: admin.auth_user_id,
      email: admin.email,
      bypassCache: true,
      skipNotifications: true,
    })
    expect(ctx.userType).toBe('system_admin')
    expect(ctx.schemaName).toBeNull()
    expect(ctx.access.decisionCode).toBe('SYSTEM_ADMIN_NO_TENANT')
    expect(ctx.access.redirectPath).toBe('/platform/tenants')
  })

  it('blocks user without tenant relationship and redirects pending registrations', async () => {
    const noTenant = await resolveTenantContext({
      authUserId: unassignedAuthId,
      email: 'nobody@example.test',
      bypassCache: true,
      skipNotifications: true,
    })
    expect(noTenant.access.canAccessApplication).toBe(false)
    expect(noTenant.access.decisionCode).toBe('TENANT_NOT_FOUND')

    const pending = await resolveTenantContext({
      authUserId: pendingRegAuthId,
      email: pendingRegEmail,
      bypassCache: true,
      skipNotifications: true,
    })
    expect(pending.access.canAccessApplication).toBe(false)
    expect(pending.access.decisionCode).toBe('TENANT_PENDING_APPROVAL')
    expect(pending.access.redirectPath).toBe('/tenant/pending-approval')
  })

  it('blocks suspended and inactive parent tenants for dependent users', async () => {
    await queryBluewaveCore(
      `UPDATE bluewave_core.tenants SET status = 'suspended' WHERE id = $1::uuid`,
      [createdTenantId],
    )
    const susp = await resolveTenantContext({
      authUserId: dependentAuthId,
      bypassCache: true,
      skipNotifications: true,
    })
    expect(susp.access.canAccessApplication).toBe(false)
    expect(susp.access.decisionCode).toBe('TENANT_SUSPENDED')
    expect(susp.access.redirectPath).toBe('/tenant/suspended')

    await queryBluewaveCore(
      `UPDATE bluewave_core.tenants SET status = 'archived' WHERE id = $1::uuid`,
      [createdTenantId],
    )
    const inactive = await resolveTenantContext({
      authUserId: dependentAuthId,
      bypassCache: true,
      skipNotifications: true,
    })
    expect(inactive.access.canAccessApplication).toBe(false)
    expect(inactive.access.decisionCode).toBe('TENANT_INACTIVE')
    expect(inactive.access.redirectPath).toBe('/tenant/inactive')
  })

  it('validates schema syntax, missing schema, non-existent PG schema, and incomplete provisioning', async () => {
    const missing = await validateTenantSchema({
      schemaName: null,
      deploymentMode: 'dedicated_schema',
      provisionStatus: 'active',
    })
    expect(missing.schemaValidated).toBe(false)
    expect(missing.decisionCode).toBe('SCHEMA_NAME_MISSING')

    const invalid = await validateTenantSchema({
      schemaName: 'tenant_bad;DROP TABLE companies;--',
      deploymentMode: 'dedicated_schema',
      provisionStatus: 'active',
    })
    expect(invalid.schemaValidated).toBe(false)
    expect(invalid.decisionCode).toBe('SCHEMA_INVALID_NAME')

    const missingPg = await validateTenantSchema({
      schemaName: 'tenant_nonexistent_999',
      deploymentMode: 'dedicated_schema',
      provisionStatus: 'active',
    })
    expect(missingPg.schemaValidated).toBe(false)
    expect(missingPg.decisionCode).toBe('SCHEMA_NOT_FOUND')

    const provisioning = await validateTenantSchema({
      schemaName: 'public',
      deploymentMode: 'shared_schema',
      provisionStatus: 'provisioning',
    })
    expect(provisioning.schemaValidated).toBe(false)
    expect(provisioning.decisionCode).toBe('SCHEMA_PROVISIONING')
  })
})
