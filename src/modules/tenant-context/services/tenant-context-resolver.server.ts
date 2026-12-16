/**
 * Centralized Tenant Context Resolver (Server-Only)
 *
 * Resolves the authenticated Supabase user, classifies actor type
 * (`system_admin`, `tenant_owner`, `tenant_admin`, `tenant_user`),
 * enforces parent-tenant inheritance, and validates Account Status,
 * Schema Provisioning, and Subscription Access as independent dimensions.
 *
 * @module modules/tenant-context/services/tenant-context-resolver.server
 */

import {
  formatPgErrorDiagnostics,
  isTransientPgConnectionError,
} from '@/lib/db/pg-config.server'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import {
  bindTenantContextToCurrentRequest,
  getRequestMemoizedTenantContext,
  setRequestMemoizedTenantContext,
} from '@/lib/db/tenant-request-store.server'
import { resolveAuthenticatedUser } from '@/modules/auth/services/auth-session.server'
import {
  TENANT_STATUS_REDIRECT_MAP,
  type TenantAccessCode,
  type TenantContext,
  type TenantDeploymentMode,
  type TenantSupportSessionInfo,
  type TenantUserType,
} from '../types/tenant-context.types'
import {
  resolveAuthoritativeSchemaName,
  validateTenantSchema,
} from './schema-validator.server'
import {
  validateTenantSubscription,
  type RawInvoiceRecord,
  type RawPaymentRecord,
  type RawSubscriptionRecord,
} from './subscription-validator.server'
import {
  findActiveSupportSession,
  readVerifiedSupportSessionId,
} from './support-session.server'
import {
  ensureTenantContextListenerStarted,
  getCachedTenantContext,
  setCachedTenantContext,
} from './tenant-context-cache.server'
import { evaluateAndDispatchContextNotifications } from './tenant-notification.server'

interface RawResolvedPayload {
  authenticated: boolean
  platform_user?: {
    id: string
    auth_user_id: string
    email: string
    full_name: string
    status: string
    is_active: boolean
    roles: string[]
    permissions: string[]
  } | null
  tenant_user?: {
    id: string
    auth_user_id: string
    parent_tenant_id: string
    user_type: 'tenant_owner' | 'tenant_admin' | 'tenant_user'
    external_employee_id: number | string | null
    email: string
    status: string
  } | null
  tenant?: {
    id: string
    tenant_code: string
    slug: string
    company_name: string
    owner_auth_user_id: string | null
    tenant_schema_name: string | null
    status: string
    deleted_at: string | null
  } | null
  deployment?: {
    deployment_mode: string
    schema_name: string | null
    database_ref: string | null
    external_company_id: number | string | null
    provision_status: string
    last_error: string | null
  } | null
  settings?: {
    notify_staff_operational_alerts?: boolean
    expiry_warning_days?: number[]
  } | null
  latest_status_history?: {
    from_status: string | null
    to_status: string
    reason: string | null
  } | null
  subscription?: RawSubscriptionRecord | null
  latest_payment?: RawPaymentRecord | null
  latest_open_invoice?: RawInvoiceRecord | null
  registration_request?: {
    id: string
    request_code: string
    company_name: string
    status: string
    rejection_reason: string | null
    approved_tenant_id: string | null
  } | null
}

const CONTROL_PLANE_RETRY_DELAY_MS = 150

function buildUnauthenticatedContext(): TenantContext {
  return {
    userId: '',
    userType: 'tenant_user',
    tenantId: null,
    parentTenantId: null,
    tenantOwnerId: null,
    tenantCode: null,
    tenantName: null,
    companyId: null,
    schemaName: null,
    deploymentMode: 'unknown',
    accountStatus: 'unauthenticated',
    accountStatusReason: null,
    provisioningStatus: 'unknown',
    provisioningError: null,
    notifyStaffOperationalAlerts: false,
    expiryWarningDays: [7, 3, 0],
    subscription: null,
    supportSession: null,
    platformRoles: [],
    platformPermissions: [],
    access: {
      authenticated: false,
      tenantValidated: false,
      schemaValidated: false,
      subscriptionValidated: false,
      canAccessApplication: false,
      decisionCode: 'UNAUTHENTICATED',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.UNAUTHENTICATED,
      userMessage: 'Authentication is required.',
    },
    resolvedAt: new Date().toISOString(),
  }
}

function buildSystemErrorContext(authUserId: string): TenantContext {
  return {
    ...buildUnauthenticatedContext(),
    userId: authUserId,
    accountStatus: 'error',
    access: {
      authenticated: true,
      tenantValidated: false,
      schemaValidated: false,
      subscriptionValidated: false,
      canAccessApplication: false,
      decisionCode: 'SYSTEM_ERROR',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SYSTEM_ERROR,
      userMessage:
        'Unable to verify workspace status due to a temporary service error. Please retry.',
    },
  }
}

async function executeControlPlaneWithRetry<T>(
  fn: () => Promise<T>,
  options: { disableRetry?: boolean; retryDelayMs?: number } = {},
): Promise<
  | { ok: true; value: T }
  | { ok: false; error: unknown; attempts: number }
> {
  try {
    return { ok: true, value: await fn() }
  } catch (err) {
    if (options.disableRetry || !isTransientPgConnectionError(err)) {
      return { ok: false, error: err, attempts: 1 }
    }
    const delayMs = options.retryDelayMs ?? CONTROL_PLANE_RETRY_DELAY_MS
    await new Promise<void>((resolve) => {
      setTimeout(resolve, delayMs)
    })
    try {
      return { ok: true, value: await fn() }
    } catch (retryErr) {
      return { ok: false, error: retryErr, attempts: 2 }
    }
  }
}

function normalizeDeploymentMode(mode: string | null | undefined): TenantDeploymentMode {
  if (
    mode === 'manual_pending' ||
    mode === 'shared_schema' ||
    mode === 'dedicated_schema' ||
    mode === 'dedicated_db'
  ) {
    return mode
  }
  return 'unknown'
}

function validateTenantAccountStatus(tenant: NonNullable<RawResolvedPayload['tenant']>): {
  tenantValidated: boolean
  decisionCode: TenantAccessCode
  redirectPath: string | null
  userMessage: string
} {
  const status = (tenant.status || 'pending').trim().toLowerCase()

  if (tenant.deleted_at || status === 'cancelled' || status === 'archived') {
    return {
      tenantValidated: false,
      decisionCode: 'TENANT_INACTIVE',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.TENANT_INACTIVE,
      userMessage: 'This workspace account is inactive or archived.',
    }
  }

  if (status === 'suspended') {
    return {
      tenantValidated: false,
      decisionCode: 'TENANT_SUSPENDED',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.TENANT_SUSPENDED,
      userMessage: 'This workspace account has been suspended.',
    }
  }

  if (status === 'pending' || status === 'onboarding') {
    return {
      tenantValidated: false,
      decisionCode: 'TENANT_PENDING_APPROVAL',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.TENANT_PENDING_APPROVAL,
      userMessage: 'Your workspace registration is pending final approval and onboarding.',
    }
  }

  if (status === 'active' || status === 'trial' || status === 'past_due') {
    return {
      tenantValidated: true,
      decisionCode: 'ALLOWED',
      redirectPath: null,
      userMessage: 'Tenant account validated.',
    }
  }

  return {
    tenantValidated: false,
    decisionCode: 'TENANT_INACTIVE',
    redirectPath: TENANT_STATUS_REDIRECT_MAP.TENANT_INACTIVE,
    userMessage: 'Workspace account is not active.',
  }
}

async function resolveSupportTargetContext(params: {
  platformUser: NonNullable<RawResolvedPayload['platform_user']>
  supportSession: TenantSupportSessionInfo
  targetTenantId: string
}): Promise<TenantContext> {
  const res = await queryBluewaveCore<{
    tenant: RawResolvedPayload['tenant']
    deployment: RawResolvedPayload['deployment']
    settings: RawResolvedPayload['settings']
    latest_status_history: RawResolvedPayload['latest_status_history']
    subscription: RawResolvedPayload['subscription']
    latest_payment: RawResolvedPayload['latest_payment']
    latest_open_invoice: RawResolvedPayload['latest_open_invoice']
  }>(
    `SELECT
       to_jsonb(t.*) AS tenant,
       (SELECT to_jsonb(td.*) FROM bluewave_core.tenant_deployments td WHERE td.tenant_id = t.id LIMIT 1) AS deployment,
       (SELECT to_jsonb(ts.*) FROM bluewave_core.tenant_settings ts WHERE ts.tenant_id = t.id LIMIT 1) AS settings,
       (SELECT jsonb_build_object('from_status', h.from_status, 'to_status', h.to_status, 'reason', h.reason)
        FROM bluewave_core.tenant_status_history h WHERE h.tenant_id = t.id ORDER BY h.created_at DESC LIMIT 1) AS latest_status_history,
       (SELECT jsonb_build_object(
          'id', s.id, 'tenant_id', s.tenant_id, 'plan_id', s.plan_id,
          'plan_code', p.code, 'plan_name', p.name, 'pricing_model', p.pricing_model, 'trial_days', p.trial_days,
          'billing_interval_code', s.billing_interval_code, 'interval_months', bi.months_count,
          'status', s.status, 'current_period_start', s.current_period_start, 'current_period_end', s.current_period_end,
          'trial_start_at', s.trial_start_at, 'trial_end_at', s.trial_end_at, 'grace_until', s.grace_until,
          'cancel_at_period_end', s.cancel_at_period_end, 'cancelled_at', s.cancelled_at, 'ended_at', s.ended_at,
          'created_at', s.created_at
        )
        FROM bluewave_core.subscriptions s
        JOIN bluewave_core.plans p ON p.id = s.plan_id
        LEFT JOIN bluewave_core.billing_intervals bi ON bi.code = s.billing_interval_code
        WHERE s.tenant_id = t.id
        ORDER BY s.is_primary DESC, s.created_at DESC LIMIT 1) AS subscription,
       (SELECT jsonb_build_object('id', pay.id, 'status', pay.status)
        FROM bluewave_core.payments pay WHERE pay.tenant_id = t.id ORDER BY pay.created_at DESC LIMIT 1) AS latest_payment,
       (SELECT jsonb_build_object('id', inv.id, 'status', inv.status)
        FROM bluewave_core.invoices inv WHERE inv.tenant_id = t.id ORDER BY inv.created_at DESC LIMIT 1) AS latest_open_invoice
     FROM bluewave_core.tenants t
     WHERE t.id = $1::uuid
     LIMIT 1`,
    [params.targetTenantId],
  )

  const row = res.rows[0]
  if (!row?.tenant) {
    return {
      userId: params.platformUser.auth_user_id,
      userType: 'system_admin',
      tenantId: null,
      parentTenantId: null,
      tenantOwnerId: null,
      tenantCode: null,
      tenantName: null,
      companyId: null,
      schemaName: null,
      deploymentMode: 'unknown',
      accountStatus: 'not_found',
      accountStatusReason: null,
      provisioningStatus: 'unknown',
      provisioningError: null,
      notifyStaffOperationalAlerts: false,
      expiryWarningDays: [7, 3, 0],
      subscription: null,
      supportSession: null,
      platformRoles: params.platformUser.roles ?? [],
      platformPermissions: params.platformUser.permissions ?? [],
      access: {
        authenticated: true,
        tenantValidated: false,
        schemaValidated: false,
        subscriptionValidated: false,
        canAccessApplication: false,
        decisionCode: 'TENANT_NOT_FOUND',
        redirectPath: '/platform/tenants',
        userMessage: 'Target support tenant no longer exists.',
      },
      resolvedAt: new Date().toISOString(),
    }
  }

  const deploymentMode = normalizeDeploymentMode(row.deployment?.deployment_mode)
  const rawSchemaName = resolveAuthoritativeSchemaName({
    tenantSchemaName: row.tenant.tenant_schema_name,
    deploymentSchemaName: row.deployment?.schema_name,
    databaseRef: row.deployment?.database_ref,
    deploymentMode: row.deployment?.deployment_mode,
  })
  const schemaResult = await validateTenantSchema({
    schemaName: rawSchemaName,
    deploymentMode,
    provisionStatus: row.deployment?.provision_status,
    lastError: row.deployment?.last_error,
  })
  const subResult = validateTenantSubscription(row.subscription, {
    warningDays: row.settings?.expiry_warning_days,
    latestPayment: row.latest_payment,
    latestOpenInvoice: row.latest_open_invoice,
  })

  return {
    userId: params.platformUser.auth_user_id,
    userType: 'system_admin',
    tenantId: row.tenant.id,
    parentTenantId: row.tenant.id,
    tenantOwnerId: row.tenant.owner_auth_user_id,
    tenantCode: row.tenant.tenant_code,
    tenantName: row.tenant.company_name,
    companyId:
      row.deployment?.external_company_id != null
        ? String(row.deployment.external_company_id)
        : null,
    schemaName: schemaResult.schemaName,
    deploymentMode,
    accountStatus: row.tenant.status,
    accountStatusReason: row.latest_status_history?.reason ?? null,
    provisioningStatus: row.deployment?.provision_status ?? 'pending',
    provisioningError: row.deployment?.last_error ?? null,
    notifyStaffOperationalAlerts: row.settings?.notify_staff_operational_alerts ?? false,
    expiryWarningDays: row.settings?.expiry_warning_days ?? [7, 3, 0],
    subscription: subResult.subscription,
    supportSession: params.supportSession,
    platformRoles: params.platformUser.roles ?? [],
    platformPermissions: params.platformUser.permissions ?? [],
    access: {
      authenticated: true,
      tenantValidated: true,
      schemaValidated: schemaResult.schemaValidated,
      subscriptionValidated: true,
      canAccessApplication: schemaResult.schemaValidated,
      decisionCode: schemaResult.schemaValidated ? 'ALLOWED' : schemaResult.decisionCode,
      redirectPath: schemaResult.schemaValidated ? null : '/platform/tenants',
      userMessage: schemaResult.schemaValidated
        ? `Audited support session active for ${row.tenant.company_name}.`
        : schemaResult.userMessage,
    },
    resolvedAt: new Date().toISOString(),
  }
}

export interface ResolveTenantContextOptions {
  authUserId?: string
  email?: string | null
  emailConfirmed?: boolean
  bypassCache?: boolean
  disableRetry?: boolean
  request?: Request
  now?: Date
  skipNotifications?: boolean
}

/**
 * Resolves and validates the complete TenantContext for the authenticated user.
 * Memoized per HTTP request (`AsyncLocalStorage`) and backed by a short-TTL cache
 * with PG LISTEN/NOTIFY invalidation. Never trusts client-supplied tenant/schema IDs.
 */
export async function resolveTenantContext(
  options: ResolveTenantContextOptions = {},
): Promise<TenantContext> {
  void ensureTenantContextListenerStarted()

  let authUserId = options.authUserId
  let email = options.email ?? null

  if (!authUserId) {
    const authUser = await resolveAuthenticatedUser()
    if (!authUser) {
      return buildUnauthenticatedContext()
    }
    authUserId = authUser.id
    email = authUser.email ?? null
    if (options.emailConfirmed === undefined) {
      options = { ...options, emailConfirmed: Boolean(authUser.email_confirmed_at) }
    }
  }

  const bypassCache = Boolean(options.bypassCache)

  if (!bypassCache) {
    const requestMemoized = getRequestMemoizedTenantContext(authUserId)
    if (requestMemoized) {
      bindTenantContextToCurrentRequest(requestMemoized)
      return requestMemoized
    }

    const ttlCached = getCachedTenantContext(authUserId)
    if (ttlCached) {
      bindTenantContextToCurrentRequest(ttlCached)
      setRequestMemoizedTenantContext(authUserId, ttlCached)
      return ttlCached
    }
  }

  const controlPlaneStartedAt = Date.now()
  const controlPlaneOutcome = await executeControlPlaneWithRetry(
    async () => {
      const dbRes = await queryBluewaveCore<{ ctx: RawResolvedPayload }>(
        `SELECT bluewave_core.resolve_user_tenant_context_raw($1::uuid, $2::text) AS ctx`,
        [authUserId, email],
      )
      return dbRes.rows[0]?.ctx
    },
    { disableRetry: options.disableRetry },
  )

  if (!controlPlaneOutcome.ok) {
    console.error(
      '[tenant-context-resolver] Control-plane resolution failed:',
      formatPgErrorDiagnostics(controlPlaneOutcome.error, {
        elapsedMs: Date.now() - controlPlaneStartedAt,
        attempt: controlPlaneOutcome.attempts,
      }),
    )
    return buildSystemErrorContext(authUserId)
  }

  const raw = controlPlaneOutcome.value

  if (!raw?.authenticated) {
    return buildUnauthenticatedContext()
  }

  // 1. System Administrator Policy (bluewave_core.platform_users)
  if (raw.platform_user) {
    const supportSessionId = readVerifiedSupportSessionId(options.request)
    if (supportSessionId) {
      const activeSession = await findActiveSupportSession({
        sessionId: supportSessionId,
        platformUserId: raw.platform_user.id,
      })
      if (activeSession) {
        const supportCtx = await resolveSupportTargetContext({
          platformUser: raw.platform_user,
          supportSession: {
            sessionId: activeSession.id,
            platformUserId: activeSession.platform_user_id,
            platformUserEmail: raw.platform_user.email,
            accessLevel: activeSession.access_level,
            reason: activeSession.reason,
            expiresAt: activeSession.expires_at,
          },
          targetTenantId: activeSession.target_tenant_id,
        })
        bindTenantContextToCurrentRequest(supportCtx)
        setRequestMemoizedTenantContext(authUserId, supportCtx)
        return supportCtx
      }
    }

    const sysAdminCtx: TenantContext = {
      userId: authUserId,
      userType: 'system_admin',
      tenantId: null,
      parentTenantId: null,
      tenantOwnerId: null,
      tenantCode: null,
      tenantName: null,
      companyId: null,
      schemaName: null,
      deploymentMode: 'unknown',
      accountStatus: 'platform_admin',
      accountStatusReason: null,
      provisioningStatus: 'not_applicable',
      provisioningError: null,
      notifyStaffOperationalAlerts: false,
      expiryWarningDays: [7, 3, 0],
      subscription: null,
      supportSession: null,
      platformRoles: raw.platform_user.roles ?? [],
      platformPermissions: raw.platform_user.permissions ?? [],
      access: {
        authenticated: true,
        tenantValidated: false,
        schemaValidated: false,
        subscriptionValidated: false,
        canAccessApplication: false,
        decisionCode: 'SYSTEM_ADMIN_NO_TENANT',
        redirectPath: TENANT_STATUS_REDIRECT_MAP.SYSTEM_ADMIN_NO_TENANT,
        userMessage: 'Signed in as platform administrator. Select a workspace or manage tenants from the platform console.',
      },
      resolvedAt: new Date().toISOString(),
    }

    bindTenantContextToCurrentRequest(sysAdminCtx)
    if (!bypassCache) {
      setCachedTenantContext(authUserId, sysAdminCtx)
    }
    setRequestMemoizedTenantContext(authUserId, sysAdminCtx)
    return sysAdminCtx
  }

  // 2. Tenant Owner / Admin / Dependent User Resolution
  const tenant = raw.tenant
  if (!tenant) {
    const reg = raw.registration_request
    const isPendingReg =
      reg && (reg.status === 'pending' || reg.status === 'under_review')

    const missingTenantCtx: TenantContext = {
      ...buildUnauthenticatedContext(),
      userId: authUserId,
      userType: 'tenant_user',
      accountStatus: isPendingReg ? 'pending_approval' : 'unassigned',
      accountStatusReason: reg?.rejection_reason ?? null,
      access: {
        authenticated: true,
        tenantValidated: false,
        schemaValidated: false,
        subscriptionValidated: false,
        canAccessApplication: false,
        decisionCode: isPendingReg ? 'TENANT_PENDING_APPROVAL' : 'TENANT_NOT_FOUND',
        redirectPath: isPendingReg
          ? TENANT_STATUS_REDIRECT_MAP.TENANT_PENDING_APPROVAL
          : TENANT_STATUS_REDIRECT_MAP.TENANT_NOT_FOUND,
        userMessage: isPendingReg
          ? `Your registration request (${reg.request_code}) for ${reg.company_name} is awaiting administrator approval.`
          : 'Your account is not associated with any active organization workspace.',
      },
    }

    bindTenantContextToCurrentRequest(missingTenantCtx)
    if (!bypassCache) {
      setCachedTenantContext(authUserId, missingTenantCtx)
    }
    setRequestMemoizedTenantContext(authUserId, missingTenantCtx)
    return missingTenantCtx
  }

  // Auto-link unlinked tenant owner when matched via confirmed email fallback
  if (
    !tenant.owner_auth_user_id &&
    !raw.tenant_user &&
    options.emailConfirmed === true &&
    email
  ) {
    await queryBluewaveCore(
      `UPDATE bluewave_core.tenants
       SET owner_auth_user_id = $1::uuid, updated_at = now()
       WHERE id = $2::uuid AND owner_auth_user_id IS NULL`,
      [authUserId, tenant.id],
    ).catch(() => {})
    tenant.owner_auth_user_id = authUserId
  }

  // Determine exact userType without assuming ownership
  let userType: TenantUserType = 'tenant_user'
  if (raw.tenant_user) {
    userType = raw.tenant_user.user_type
  } else if (tenant.owner_auth_user_id === authUserId) {
    userType = 'tenant_owner'
  }

  const deploymentMode = normalizeDeploymentMode(raw.deployment?.deployment_mode)
  const rawSchemaName = resolveAuthoritativeSchemaName({
    tenantSchemaName: tenant.tenant_schema_name,
    deploymentSchemaName: raw.deployment?.schema_name,
    databaseRef: raw.deployment?.database_ref,
    deploymentMode: raw.deployment?.deployment_mode,
  })
  const companyId =
    raw.deployment?.external_company_id != null
      ? String(raw.deployment.external_company_id)
      : null
  const warningDays = raw.settings?.expiry_warning_days ?? [7, 3, 0]
  const notifyStaff = raw.settings?.notify_staff_operational_alerts ?? true

  // Dimension A: Tenant Account Status Validation
  const accountResult = validateTenantAccountStatus(tenant)

  // Dimension B: Deployment & PostgreSQL Schema Validation
  let schemaResult: Awaited<ReturnType<typeof validateTenantSchema>>
  if (accountResult.tenantValidated) {
    const schemaStartedAt = Date.now()
    const schemaOutcome = await executeControlPlaneWithRetry(
      () =>
        validateTenantSchema({
          schemaName: rawSchemaName,
          deploymentMode,
          provisionStatus: raw.deployment?.provision_status,
          lastError: raw.deployment?.last_error,
        }),
      { disableRetry: options.disableRetry },
    )
    if (!schemaOutcome.ok) {
      console.error(
        '[tenant-context-resolver] Schema readiness validation failed:',
        formatPgErrorDiagnostics(schemaOutcome.error, {
          elapsedMs: Date.now() - schemaStartedAt,
          attempt: schemaOutcome.attempts,
        }),
      )
      return buildSystemErrorContext(authUserId)
    }
    schemaResult = schemaOutcome.value
  } else {
    schemaResult = {
      schemaValidated: false,
      schemaName: rawSchemaName,
      decisionCode: accountResult.decisionCode,
      redirectPath: accountResult.redirectPath,
      userMessage: accountResult.userMessage,
      missingTables: [],
    }
  }

  // Dimension C: Subscription Validation (always evaluate so status pages can display plan/expiry metadata)
  const subResult = validateTenantSubscription(raw.subscription, {
    now: options.now,
    warningDays,
    latestPayment: raw.latest_payment,
    latestOpenInvoice: raw.latest_open_invoice,
  })

  // Check tenant_user level block if present
  const tenantUserBlocked =
    raw.tenant_user &&
    ['suspended', 'deactivated', 'blocked'].includes(raw.tenant_user.status.toLowerCase())

  let decisionCode: TenantAccessCode = 'ALLOWED'
  let redirectPath: string | null = null
  let userMessage = 'Workspace access granted.'

  if (tenantUserBlocked) {
    decisionCode = 'TENANT_SUSPENDED'
    redirectPath = TENANT_STATUS_REDIRECT_MAP.TENANT_SUSPENDED
    userMessage = `Your workspace membership is ${raw.tenant_user?.status.toLowerCase()}. Please contact your tenant administrator.`
  } else if (!accountResult.tenantValidated) {
    decisionCode = accountResult.decisionCode
    redirectPath = accountResult.redirectPath
    userMessage = accountResult.userMessage
  } else if (!schemaResult.schemaValidated) {
    decisionCode = schemaResult.decisionCode
    redirectPath = schemaResult.redirectPath
    userMessage = schemaResult.userMessage
  } else if (!subResult.subscriptionValidated) {
    decisionCode = subResult.decisionCode
    redirectPath = subResult.redirectPath
    userMessage = subResult.userMessage
  } else {
    userMessage = subResult.userMessage
  }

  const canAccessApplication =
    !tenantUserBlocked &&
    accountResult.tenantValidated &&
    schemaResult.schemaValidated &&
    subResult.subscriptionValidated

  const ctx: TenantContext = {
    userId: authUserId,
    userType,
    tenantId: tenant.id,
    parentTenantId: tenant.id,
    tenantOwnerId: tenant.owner_auth_user_id,
    tenantCode: tenant.tenant_code,
    tenantName: tenant.company_name,
    companyId,
    schemaName: schemaResult.schemaName,
    deploymentMode,
    accountStatus: tenant.status,
    accountStatusReason: raw.latest_status_history?.reason ?? null,
    provisioningStatus: raw.deployment?.provision_status ?? 'pending',
    provisioningError: raw.deployment?.last_error ?? null,
    notifyStaffOperationalAlerts: notifyStaff,
    expiryWarningDays: warningDays,
    subscription: subResult.subscription,
    supportSession: null,
    platformRoles: [],
    platformPermissions: [],
    access: {
      authenticated: true,
      tenantValidated: accountResult.tenantValidated && !tenantUserBlocked,
      schemaValidated: schemaResult.schemaValidated,
      subscriptionValidated: subResult.subscriptionValidated,
      canAccessApplication,
      decisionCode,
      redirectPath,
      userMessage,
    },
    resolvedAt: new Date().toISOString(),
  }

  bindTenantContextToCurrentRequest(ctx)

  if (!bypassCache) {
    setCachedTenantContext(authUserId, ctx)
  }
  setRequestMemoizedTenantContext(authUserId, ctx)

  if (!options.skipNotifications) {
    void evaluateAndDispatchContextNotifications(ctx).catch((err) => {
      console.warn('[tenant-context-resolver] Non-blocking notification error:', err)
    })
  }

  return ctx
}

/**
 * Sanitizes TenantContext before returning to browser clients:
 * - Never exposes internal schema names or provisioning errors to unprivileged users
 * - Strips detailed billing/payment state for regular `tenant_user` accounts without billing permission
 */
export function sanitizeTenantContextForClient(
  ctx: TenantContext,
  options: { canViewBilling?: boolean } = {},
): TenantContext {
  const canViewBilling =
    Boolean(options.canViewBilling) ||
    ctx.userType === 'tenant_owner' ||
    ctx.userType === 'tenant_admin' ||
    ctx.userType === 'system_admin'

  return {
    ...ctx,
    provisioningError: null,
    subscription: ctx.subscription
      ? {
          ...ctx.subscription,
          paymentStatus: canViewBilling ? ctx.subscription.paymentStatus : null,
          renewalDate: canViewBilling ? ctx.subscription.renewalDate : null,
        }
      : null,
  }
}
