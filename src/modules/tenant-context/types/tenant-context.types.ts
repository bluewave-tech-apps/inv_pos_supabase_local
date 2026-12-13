/**
 * Centralized Tenant Context & Subscription Validation Types
 * @module modules/tenant-context/types/tenant-context.types
 */

export type TenantUserType =
  | 'system_admin'
  | 'tenant_owner'
  | 'tenant_admin'
  | 'tenant_user'

export type TenantAccessCode =
  | 'ALLOWED'
  | 'UNAUTHENTICATED'
  | 'TENANT_NOT_FOUND'
  | 'TENANT_PENDING_APPROVAL'
  | 'TENANT_INACTIVE'
  | 'TENANT_SUSPENDED'
  | 'SCHEMA_NAME_MISSING'
  | 'SCHEMA_INVALID_NAME'
  | 'SCHEMA_NOT_FOUND'
  | 'SCHEMA_PROVISIONING'
  | 'SCHEMA_PROVISIONING_FAILED'
  | 'SCHEMA_UNAVAILABLE'
  | 'SUBSCRIPTION_REQUIRED'
  | 'SUBSCRIPTION_EXPIRED'
  | 'SUBSCRIPTION_SUSPENDED'
  | 'SUBSCRIPTION_PAYMENT_PENDING'
  | 'SYSTEM_ADMIN_NO_TENANT'
  | 'SYSTEM_ERROR'

export type TenantDeploymentMode =
  | 'manual_pending'
  | 'shared_schema'
  | 'dedicated_schema'
  | 'dedicated_db'
  | 'unknown'

export interface TenantSubscriptionContext {
  id: string
  planId: string
  planCode: string
  planName: string
  status: string
  billingIntervalCode: string
  periodStart: string
  periodEnd: string
  createdAt: string
  renewalDate: string | null
  trialStartAt: string | null
  trialEndAt: string | null
  graceUntil: string | null
  cancelAtPeriodEnd: boolean
  cancelledAt: string | null
  endedAt: string | null
  paymentStatus: string | null
  durationDays: number
  remainingDays: number
  isExpired: boolean
  isInGracePeriod: boolean
  isExpiringSoon: boolean
  expiresToday: boolean
  warningThresholdDays: number | null
}

export interface TenantSupportSessionInfo {
  sessionId: string
  platformUserId: string
  platformUserEmail: string
  accessLevel: 'read_only' | 'support_write'
  reason: string
  expiresAt: string
}

export interface TenantAccessDecision {
  authenticated: boolean
  tenantValidated: boolean
  schemaValidated: boolean
  subscriptionValidated: boolean
  canAccessApplication: boolean
  decisionCode: TenantAccessCode
  redirectPath: string | null
  userMessage: string
}

export interface TenantContext {
  userId: string
  userType: TenantUserType

  tenantId: string | null
  parentTenantId: string | null
  tenantOwnerId: string | null
  tenantCode: string | null
  tenantName: string | null
  companyId: string | null

  schemaName: string | null
  deploymentMode: TenantDeploymentMode

  accountStatus: string
  accountStatusReason: string | null
  provisioningStatus: string
  provisioningError: string | null

  notifyStaffOperationalAlerts: boolean
  expiryWarningDays: number[]

  subscription: TenantSubscriptionContext | null
  supportSession: TenantSupportSessionInfo | null

  platformRoles: string[]
  platformPermissions: string[]

  access: TenantAccessDecision
  resolvedAt: string
}

export const TENANT_STATUS_REDIRECT_MAP: Record<TenantAccessCode, string | null> = {
  ALLOWED: null,
  UNAUTHENTICATED: '/auth/login',
  TENANT_NOT_FOUND: '/unauthorized',
  TENANT_PENDING_APPROVAL: '/tenant/pending-approval',
  TENANT_INACTIVE: '/tenant/inactive',
  TENANT_SUSPENDED: '/tenant/suspended',
  SCHEMA_NAME_MISSING: '/tenant/schema-unavailable',
  SCHEMA_INVALID_NAME: '/tenant/schema-unavailable',
  SCHEMA_NOT_FOUND: '/tenant/schema-unavailable',
  SCHEMA_PROVISIONING: '/tenant/provisioning',
  SCHEMA_PROVISIONING_FAILED: '/tenant/schema-unavailable',
  SCHEMA_UNAVAILABLE: '/tenant/schema-unavailable',
  SUBSCRIPTION_REQUIRED: '/tenant/subscription-required',
  SUBSCRIPTION_EXPIRED: '/tenant/subscription-expired',
  SUBSCRIPTION_SUSPENDED: '/tenant/suspended',
  SUBSCRIPTION_PAYMENT_PENDING: '/tenant/payment-pending',
  SYSTEM_ADMIN_NO_TENANT: '/platform/tenants',
  SYSTEM_ERROR: '/tenant/system-error',
}
