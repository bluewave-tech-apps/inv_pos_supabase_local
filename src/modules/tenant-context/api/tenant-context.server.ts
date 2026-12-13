/**
 * Tenant Context & Platform Admin Server Functions
 *
 * IMPORTANT: Only export `createServerFn` functions from this file so TanStack
 * Start strips all server/PostgreSQL dependencies from client bundles.
 *
 * @module modules/tenant-context/api/tenant-context.server
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import { resolveAuthenticatedUser } from '@/modules/auth/services/auth-session.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  endSupportSession,
  startSupportSession,
} from '../services/support-session.server'
import {
  resolveTenantContext,
  sanitizeTenantContextForClient,
} from '../services/tenant-context-resolver.server'
import type { TenantContext } from '../types/tenant-context.types'

async function canActorViewBilling(ctx: TenantContext): Promise<boolean> {
  if (
    ctx.userType === 'tenant_owner' ||
    ctx.userType === 'tenant_admin' ||
    ctx.userType === 'system_admin'
  ) {
    return true
  }
  if (!ctx.access.canAccessApplication) {
    return false
  }
  try {
    const res = await authorizeOperation({
      requiredPermission: 'billing.notifications.view',
      authUserId: ctx.userId,
      throwOnDenied: false,
    })
    return res.allowed
  } catch {
    return false
  }
}

export const getTenantContextServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<TenantContext> => {
    const ctx = await resolveTenantContext()
    const canViewBilling = await canActorViewBilling(ctx)
    return sanitizeTenantContextForClient(ctx, { canViewBilling })
  },
)

export interface TenantSubscriptionSummaryResponse {
  authorized: boolean
  tenantName: string | null
  tenantCode: string | null
  accountStatus: string
  subscription: TenantContext['subscription']
  billingPortalUrl: string | null
  recentInvoices: Array<{
    id: string
    invoiceNumber: string | null
    status: string
    totalAmount: string
    amountDue: string
    currencyCode: string
    issuedAt: string | null
    dueAt: string | null
  }>
}

export const getTenantSubscriptionSummaryServerFn = createServerFn({
  method: 'GET',
}).handler(async (): Promise<TenantSubscriptionSummaryResponse> => {
  const ctx = await resolveTenantContext({ bypassCache: true })
  if (!ctx.access.authenticated || !ctx.tenantId) {
    return {
      authorized: false,
      tenantName: null,
      tenantCode: null,
      accountStatus: ctx.accountStatus,
      subscription: null,
      billingPortalUrl: null,
      recentInvoices: [],
    }
  }

  let canView =
    ctx.userType === 'tenant_owner' ||
    ctx.userType === 'tenant_admin' ||
    ctx.userType === 'system_admin'

  if (!canView && ctx.access.canAccessApplication) {
    const [subPerm, billingPerm] = await Promise.all([
      authorizeOperation({
        requiredPermission: 'subscription.view',
        authUserId: ctx.userId,
        throwOnDenied: false,
      }).catch(() => ({ allowed: false })),
      authorizeOperation({
        requiredPermission: 'billing.notifications.view',
        authUserId: ctx.userId,
        throwOnDenied: false,
      }).catch(() => ({ allowed: false })),
    ])
    canView = subPerm.allowed || billingPerm.allowed
  }

  if (!canView) {
    return {
      authorized: false,
      tenantName: ctx.tenantName,
      tenantCode: ctx.tenantCode,
      accountStatus: ctx.accountStatus,
      subscription: null,
      billingPortalUrl: null,
      recentInvoices: [],
    }
  }

  const invoicesRes = await queryBluewaveCore<{
    id: string
    invoice_number: string | null
    status: string
    total_amount: string
    amount_due: string
    currency_code: string
    issued_at: string | null
    due_at: string | null
  }>(
    `SELECT id, invoice_number, status, total_amount::text, amount_due::text,
            trim(currency_code) AS currency_code, issued_at, due_at
     FROM bluewave_core.invoices
     WHERE tenant_id = $1::uuid
     ORDER BY created_at DESC
     LIMIT 10`,
    [ctx.tenantId],
  )

  return {
    authorized: true,
    tenantName: ctx.tenantName,
    tenantCode: ctx.tenantCode,
    accountStatus: ctx.accountStatus,
    subscription: ctx.subscription,
    billingPortalUrl: process.env.BILLING_PORTAL_URL?.trim() || null,
    recentInvoices: invoicesRes.rows.map((r) => ({
      id: r.id,
      invoiceNumber: r.invoice_number,
      status: r.status,
      totalAmount: r.total_amount,
      amountDue: r.amount_due,
      currencyCode: r.currency_code,
      issuedAt: r.issued_at,
      dueAt: r.due_at,
    })),
  }
})

export interface PlatformTenantRow {
  id: string
  tenantCode: string
  slug: string
  companyName: string
  ownerEmail: string | null
  accountStatus: string
  deploymentMode: string
  schemaName: string | null
  provisionStatus: string
  planName: string | null
  subscriptionStatus: string | null
  periodEnd: string | null
  remainingDays: number | null
}

export interface PlatformRegistrationRow {
  id: string
  requestCode: string
  companyName: string
  contactName: string
  email: string
  status: string
  createdAt: string
}

export interface PlatformTenantsOverviewResponse {
  authorized: boolean
  activeSupportSession: TenantContext['supportSession']
  tenants: PlatformTenantRow[]
  pendingRegistrations: PlatformRegistrationRow[]
}

export const getPlatformTenantsOverviewServerFn = createServerFn({
  method: 'GET',
}).handler(async (): Promise<PlatformTenantsOverviewResponse> => {
  const ctx = await resolveTenantContext({ bypassCache: true })
  if (
    !ctx.access.authenticated ||
    ctx.userType !== 'system_admin' ||
    !ctx.platformPermissions.includes('tenants.view')
  ) {
    return {
      authorized: false,
      activeSupportSession: null,
      tenants: [],
      pendingRegistrations: [],
    }
  }

  const [tenantsRes, regsRes] = await Promise.all([
    queryBluewaveCore<{
      id: string
      tenant_code: string
      slug: string
      company_name: string
      owner_email: string | null
      status: string
      deployment_mode: string | null
      schema_name: string | null
      provision_status: string | null
      plan_name: string | null
      subscription_status: string | null
      current_period_end: string | null
    }>(
      `SELECT
         t.id,
         t.tenant_code,
         t.slug,
         t.company_name,
         t.owner_email,
         t.status,
         td.deployment_mode,
         COALESCE(t.tenant_schema_name, td.schema_name, td.database_ref) AS schema_name,
         td.provision_status,
         sub.plan_name,
         sub.status AS subscription_status,
         sub.current_period_end
       FROM bluewave_core.tenants t
       LEFT JOIN bluewave_core.tenant_deployments td ON td.tenant_id = t.id
       LEFT JOIN LATERAL (
         SELECT p.name AS plan_name, s.status, s.current_period_end
         FROM bluewave_core.subscriptions s
         JOIN bluewave_core.plans p ON p.id = s.plan_id
         WHERE s.tenant_id = t.id
         ORDER BY s.is_primary DESC, s.created_at DESC
         LIMIT 1
       ) sub ON true
       WHERE t.deleted_at IS NULL
       ORDER BY t.created_at DESC
       LIMIT 200`,
    ),
    queryBluewaveCore<{
      id: string
      request_code: string
      company_name: string
      contact_name: string
      email: string
      status: string
      created_at: string
    }>(
      `SELECT id, request_code, company_name, contact_name, email, status, created_at
       FROM bluewave_core.tenant_registration_requests
       WHERE status IN ('pending', 'under_review')
       ORDER BY created_at DESC
       LIMIT 100`,
    ),
  ])

  const nowMs = Date.now()
  return {
    authorized: true,
    activeSupportSession: ctx.supportSession,
    tenants: tenantsRes.rows.map((r) => {
      const endMs = r.current_period_end ? new Date(r.current_period_end).getTime() : null
      const remainingDays =
        endMs !== null && Number.isFinite(endMs)
          ? Math.max(0, Math.ceil((endMs - nowMs) / 86_400_000))
          : null
      return {
        id: r.id,
        tenantCode: r.tenant_code,
        slug: r.slug,
        companyName: r.company_name,
        ownerEmail: r.owner_email,
        accountStatus: r.status,
        deploymentMode: r.deployment_mode ?? 'manual_pending',
        schemaName: r.schema_name,
        provisionStatus: r.provision_status ?? 'pending',
        planName: r.plan_name,
        subscriptionStatus: r.subscription_status,
        periodEnd: r.current_period_end,
        remainingDays,
      }
    }),
    pendingRegistrations: regsRes.rows.map((r) => ({
      id: r.id,
      requestCode: r.request_code,
      companyName: r.company_name,
      contactName: r.contact_name,
      email: r.email,
      status: r.status,
      createdAt: r.created_at,
    })),
  }
})

export const startTenantSupportSessionServerFn = createServerFn({ method: 'POST' })
  .validator(
    z.object({
      targetTenantId: z.string().uuid(),
      reason: z.string().trim().min(5).max(300),
      accessLevel: z.enum(['read_only', 'support_write']).default('read_only'),
    }),
  )
  .handler(async ({ data }) => {
    const authUser = await resolveAuthenticatedUser()
    if (!authUser) {
      return { success: false, message: 'Authentication required.' }
    }

    const ctx = await resolveTenantContext({
      authUserId: authUser.id,
      email: authUser.email,
      bypassCache: true,
    })
    if (
      ctx.userType !== 'system_admin' ||
      (!ctx.platformPermissions.includes('support.manage') &&
        !ctx.platformPermissions.includes('tenants.update'))
    ) {
      return { success: false, message: 'Forbidden: support.manage permission required.' }
    }

    const puRes = await queryBluewaveCore<{ id: string }>(
      `SELECT id FROM bluewave_core.platform_users
       WHERE auth_user_id = $1::uuid AND is_active = true AND status = 'active'
       LIMIT 1`,
      [authUser.id],
    )
    const platformUserId = puRes.rows[0]?.id
    if (!platformUserId) {
      return { success: false, message: 'Active platform user record not found.' }
    }

    const created = await startSupportSession({
      platformUserId,
      authUserId: authUser.id,
      targetTenantId: data.targetTenantId,
      reason: data.reason,
      accessLevel: data.accessLevel,
    })

    return {
      success: true,
      sessionId: created.sessionId,
      expiresAt: created.expiresAt,
    }
  })

export const endTenantSupportSessionServerFn = createServerFn({
  method: 'POST',
}).handler(async () => {
  const authUser = await resolveAuthenticatedUser()
  if (!authUser) {
    return { success: false }
  }

  const ctx = await resolveTenantContext({
    authUserId: authUser.id,
    email: authUser.email,
    bypassCache: true,
  })
  const puRes = await queryBluewaveCore<{ id: string }>(
    `SELECT id FROM bluewave_core.platform_users
     WHERE auth_user_id = $1::uuid AND is_active = true
     LIMIT 1`,
    [authUser.id],
  )
  const platformUserId = puRes.rows[0]?.id
  if (platformUserId) {
    await endSupportSession({
      sessionId: ctx.supportSession?.sessionId,
      platformUserId,
      authUserId: authUser.id,
    })
  }

  return { success: true }
})
