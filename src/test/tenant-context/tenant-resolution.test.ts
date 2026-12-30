import crypto from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import { prisma } from '@/lib/db/prisma'
import {
  bindTenantContextToCurrentRequest,
  getActiveTenantRequestStore,
  runWithTenantRequestScope,
  TenantSchemaError,
} from '@/lib/db/tenant-request-store.server'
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

  it('resolves dedicated tenant_schema_name from bluewave_core.tenants, supports unlinked email fallback without hijacking, and prioritizes active subscriptions', async () => {
    const dedicatedSchema = 'tenant_vitest_res_01'
    const unlinkedOwnerAuthId = crypto.randomUUID()
    const otherUserAuthId = crypto.randomUUID()
    const conflictEmail = `conflict.${Date.now()}@example.test`
    const planRes = await queryBluewaveCore<{ plan_id: string; plan_version_id: string }>(
      `SELECT p.id AS plan_id, pv.id AS plan_version_id
       FROM bluewave_core.plans p
       JOIN bluewave_core.plan_versions pv ON pv.plan_id = p.id AND pv.is_active = true
       WHERE p.status = 'published'
       LIMIT 1`,
    )
    const plan = planRes.rows[0]
    expect(plan).toBeDefined()

    let cancelledTenantId = ''
    let activeTenantId = ''

    try {
      await queryBluewaveCore(`CREATE SCHEMA IF NOT EXISTS ${dedicatedSchema}`)
      for (const tbl of ['companies', 'branches', 'employees', 'roles', 'app_notifications']) {
        await queryBluewaveCore(`CREATE TABLE IF NOT EXISTS ${dedicatedSchema}.${tbl} (id bigserial PRIMARY KEY)`)
      }

      // Create an older cancelled tenant with same owner_email (unlinked)
      const t1 = await queryBluewaveCore<{ id: string }>(
        `INSERT INTO bluewave_core.tenants (
           tenant_code, slug, company_name, legal_name, email, owner_email, status
         )
         VALUES ($1, $2, 'Old Cancelled Co', 'Old Cancelled Co', $3, $3, 'cancelled')
         RETURNING id`,
        [`BW-T-OLD-${Date.now().toString().slice(-5)}`, `old-co-${Date.now()}`, conflictEmail],
      )
      cancelledTenantId = t1.rows[0].id
      await queryBluewaveCore(
        `INSERT INTO bluewave_core.subscriptions (
           tenant_id, plan_id, plan_version_id, billing_interval_code, currency_code,
           is_primary, status, current_period_start, current_period_end
         ) VALUES ($1::uuid, $2::uuid, $3::uuid, 'monthly', 'USD', true, 'expired', now() - interval '60 days', now() - interval '30 days')`,
        [cancelledTenantId, plan.plan_id, plan.plan_version_id],
      )

      // Create active dedicated-schema tenant with NULL deployment schema_name (relying on tenants.tenant_schema_name)
      const t2 = await queryBluewaveCore<{ id: string }>(
        `INSERT INTO bluewave_core.tenants (
           tenant_code, slug, company_name, legal_name, email, owner_email, tenant_schema_name, status
         )
         VALUES ($1, $2, 'Dedicated Co', 'Dedicated Co', $3, $3, $4, 'active')
         RETURNING id`,
        [
          `BW-T-DED-${Date.now().toString().slice(-5)}`,
          `ded-co-${Date.now()}`,
          conflictEmail,
          dedicatedSchema,
        ],
      )
      activeTenantId = t2.rows[0].id
      await queryBluewaveCore(
        `INSERT INTO bluewave_core.tenant_settings (tenant_id) VALUES ($1::uuid)`,
        [activeTenantId],
      )
      await queryBluewaveCore(
        `INSERT INTO bluewave_core.tenant_deployments (
           tenant_id, deployment_mode, schema_name, provision_status, provisioned_at
         ) VALUES ($1::uuid, 'dedicated_schema', NULL, 'active', now())`,
        [activeTenantId],
      )
      await queryBluewaveCore(
        `INSERT INTO bluewave_core.subscriptions (
           tenant_id, plan_id, plan_version_id, billing_interval_code, currency_code,
           is_primary, status, current_period_start, current_period_end
         ) VALUES ($1::uuid, $2::uuid, $3::uuid, 'monthly', 'USD', true, 'active', now(), now() + interval '30 days')`,
        [activeTenantId, plan.plan_id, plan.plan_version_id],
      )

      // 1. Unlinked email fallback resolves active dedicated tenant + auto-links confirmed owner
      const resolved = await resolveTenantContext({
        authUserId: unlinkedOwnerAuthId,
        email: conflictEmail,
        emailConfirmed: true,
        bypassCache: true,
        skipNotifications: true,
      })
      expect(resolved.tenantId).toBe(activeTenantId)
      expect(resolved.schemaName).toBe(dedicatedSchema)
      expect(resolved.userType).toBe('tenant_owner')
      expect(resolved.access.canAccessApplication).toBe(true)

      // 2. Different authUserId with same email cannot hijack the now-owned active tenant
      const hijackAttempt = await resolveTenantContext({
        authUserId: otherUserAuthId,
        email: conflictEmail,
        emailConfirmed: true,
        bypassCache: true,
        skipNotifications: true,
      })
      expect(hijackAttempt.tenantId).not.toBe(activeTenantId)
    } finally {
      clearTenantContextCache()
      for (const tid of [activeTenantId, cancelledTenantId].filter(Boolean)) {
        await queryBluewaveCore(`DELETE FROM bluewave_core.notification_events WHERE entity_id = $1::uuid`, [tid]).catch(() => {})
        await queryBluewaveCore(`DELETE FROM bluewave_core.subscriptions WHERE tenant_id = $1::uuid`, [tid]).catch(() => {})
        await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_status_history WHERE tenant_id = $1::uuid`, [tid]).catch(() => {})
        await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_users WHERE parent_tenant_id = $1::uuid`, [tid]).catch(() => {})
        await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_deployments WHERE tenant_id = $1::uuid`, [tid]).catch(() => {})
        await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_settings WHERE tenant_id = $1::uuid`, [tid]).catch(() => {})
        await queryBluewaveCore(`DELETE FROM bluewave_core.tenants WHERE id = $1::uuid`, [tid]).catch(() => {})
      }
      await queryBluewaveCore(`DROP SCHEMA IF EXISTS ${dedicatedSchema} CASCADE`).catch(() => {})
    }
  })

  it('binds AsyncLocalStorage schemaName on TTL cache hits and fails closed in Prisma when authenticated user has no active schema', async () => {
    clearTenantContextCache()

    // Warm TTL cache outside request scope
    await resolveTenantContext({
      authUserId: ownerAuthId,
      skipNotifications: true,
    })

    // Cache hit inside a fresh request scope must bind store.schemaName
    await runWithTenantRequestScope(async () => {
      const hitCtx = await resolveTenantContext({
        authUserId: ownerAuthId,
        skipNotifications: true,
      })
      expect(hitCtx.access.canAccessApplication).toBe(true)
      expect(getActiveTenantRequestStore()?.schemaName).toBe('public')
    })

    // Expired subscription inside request scope must fail closed in Prisma instead of falling back to public
    await queryBluewaveCore(
      `UPDATE bluewave_core.subscriptions
       SET status = 'expired',
           current_period_start = now() - interval '31 days',
           current_period_end = now() - interval '1 day'
       WHERE id = $1::uuid`,
      [createdSubscriptionId],
    )
    clearTenantContextCache()

    await runWithTenantRequestScope(async () => {
      const expiredCtx = await resolveTenantContext({
        authUserId: ownerAuthId,
        bypassCache: true,
        skipNotifications: true,
      })
      bindTenantContextToCurrentRequest(expiredCtx)
      expect(expiredCtx.access.canAccessApplication).toBe(false)
      expect(getActiveTenantRequestStore()?.schemaName).toBeNull()
      await expect(async () => prisma.employee.findFirst()).rejects.toThrow(TenantSchemaError)
    })
  })
})
