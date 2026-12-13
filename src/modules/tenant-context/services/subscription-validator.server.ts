/**
 * Centralized Subscription Validation & Date Calculation Service
 *
 * Uses `current_period_start` and `current_period_end` (or `trial_start_at`/`trial_end_at`)
 * as the primary source of truth, deriving expiry from plan/interval rules only when an
 * explicit period end is missing.
 *
 * @module modules/tenant-context/services/subscription-validator.server
 */

import {
  TENANT_STATUS_REDIRECT_MAP,
  type TenantAccessCode,
  type TenantSubscriptionContext,
} from '../types/tenant-context.types'

const MS_PER_DAY = 86_400_000
const DEFAULT_WARNING_DAYS = [7, 3, 0]

export interface RawSubscriptionRecord {
  id: string
  tenant_id: string
  plan_id: string
  plan_code: string
  plan_name: string
  pricing_model?: string | null
  trial_days?: number | null
  billing_interval_code: string
  interval_months?: number | null
  currency_code?: string | null
  is_primary?: boolean
  status: string
  current_period_start: string | Date | null
  current_period_end: string | Date | null
  trial_start_at?: string | Date | null
  trial_end_at?: string | Date | null
  grace_until?: string | Date | null
  cancel_at_period_end?: boolean | null
  cancelled_at?: string | Date | null
  ended_at?: string | Date | null
  created_at: string | Date
}

export interface RawPaymentRecord {
  id?: string
  status?: string | null
}

export interface RawInvoiceRecord {
  id?: string
  status?: string | null
}

export interface SubscriptionValidationResult {
  subscriptionValidated: boolean
  decisionCode: TenantAccessCode
  redirectPath: string | null
  userMessage: string
  subscription: TenantSubscriptionContext | null
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function addMonthsUtc(base: Date, months: number): Date {
  const result = new Date(base.getTime())
  result.setUTCMonth(result.getUTCMonth() + months)
  return result
}

function resolvePeriodDates(raw: RawSubscriptionRecord): {
  periodStart: Date
  periodEnd: Date
} {
  const isTrial = raw.status.toLowerCase() === 'trialing'
  const createdAt = toDate(raw.created_at) ?? new Date()

  const periodStart =
    (isTrial ? toDate(raw.trial_start_at) : null) ??
    toDate(raw.current_period_start) ??
    createdAt

  let periodEnd =
    (isTrial ? toDate(raw.trial_end_at) : null) ??
    toDate(raw.current_period_end)

  if (!periodEnd) {
    if (isTrial && typeof raw.trial_days === 'number' && raw.trial_days > 0) {
      periodEnd = new Date(periodStart.getTime() + raw.trial_days * MS_PER_DAY)
    } else if (typeof raw.interval_months === 'number' && raw.interval_months > 0) {
      periodEnd = addMonthsUtc(periodStart, raw.interval_months)
    } else if (raw.billing_interval_code === 'annual') {
      periodEnd = addMonthsUtc(periodStart, 12)
    } else if (raw.billing_interval_code === 'quarterly') {
      periodEnd = addMonthsUtc(periodStart, 3)
    } else if (raw.billing_interval_code === 'monthly') {
      periodEnd = addMonthsUtc(periodStart, 1)
    } else {
      periodEnd = new Date(periodStart.getTime() + 30 * MS_PER_DAY)
    }
  }

  return { periodStart, periodEnd }
}

function normalizeWarningThresholds(warningDays?: number[] | null): number[] {
  if (!Array.isArray(warningDays) || warningDays.length === 0) {
    return DEFAULT_WARNING_DAYS
  }
  const cleaned = warningDays
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n >= 0)
    .map((n) => Math.floor(n))
  return cleaned.length > 0 ? Array.from(new Set(cleaned)).sort((a, b) => b - a) : DEFAULT_WARNING_DAYS
}

function isSameUtcDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  )
}

function resolvePaymentStatus(
  latestPayment?: RawPaymentRecord | null,
  latestOpenInvoice?: RawInvoiceRecord | null,
): string | null {
  if (latestPayment?.status) {
    return latestPayment.status
  }
  if (latestOpenInvoice?.status) {
    return latestOpenInvoice.status
  }
  return null
}

/**
 * Evaluates subscription validity, date math, remaining days, grace windows, and access policy.
 */
export function validateTenantSubscription(
  raw: RawSubscriptionRecord | null | undefined,
  options: {
    now?: Date
    warningDays?: number[] | null
    latestPayment?: RawPaymentRecord | null
    latestOpenInvoice?: RawInvoiceRecord | null
  } = {},
): SubscriptionValidationResult {
  if (!raw) {
    return {
      subscriptionValidated: false,
      decisionCode: 'SUBSCRIPTION_REQUIRED',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SUBSCRIPTION_REQUIRED,
      userMessage: 'An active subscription is required to access this workspace.',
      subscription: null,
    }
  }

  const now = options.now ?? new Date()
  const nowMs = now.getTime()
  const thresholds = normalizeWarningThresholds(options.warningDays)
  const maxWarningDay = Math.max(...thresholds, 0)

  const normalizedStatus = raw.status.trim().toLowerCase()
  const { periodStart, periodEnd } = resolvePeriodDates(raw)
  const graceUntil = toDate(raw.grace_until)
  const endedAt = toDate(raw.ended_at)
  const cancelledAt = toDate(raw.cancelled_at)
  const trialStart = toDate(raw.trial_start_at)
  const trialEnd = toDate(raw.trial_end_at)
  const createdAt = toDate(raw.created_at) ?? periodStart

  const effectiveEnd = endedAt && endedAt.getTime() < periodEnd.getTime() ? endedAt : periodEnd
  const periodStartMs = periodStart.getTime()
  const effectiveEndMs = effectiveEnd.getTime()
  const graceUntilMs = graceUntil ? graceUntil.getTime() : null

  const durationDays = Math.max(1, Math.ceil((periodEnd.getTime() - periodStartMs) / MS_PER_DAY))
  const remainingDays = Math.max(0, Math.ceil((effectiveEndMs - nowMs) / MS_PER_DAY))
  const isInGracePeriod = Boolean(
    graceUntilMs !== null && nowMs > effectiveEndMs && nowMs <= graceUntilMs,
  )
  const isPastEffectiveEnd = nowMs > effectiveEndMs && !isInGracePeriod
  const expiresToday =
    !isPastEffectiveEnd &&
    !isInGracePeriod &&
    effectiveEndMs > nowMs &&
    (remainingDays <= 1 && (isSameUtcDay(effectiveEnd, now) || effectiveEndMs - nowMs <= MS_PER_DAY))

  const matchedThreshold =
    thresholds
      .slice()
      .sort((a, b) => a - b)
      .find((day) => remainingDays <= day) ?? null

  const isExpiringSoon =
    !isPastEffectiveEnd &&
    (isInGracePeriod || remainingDays <= maxWarningDay || Boolean(raw.cancel_at_period_end))

  const paymentStatus = resolvePaymentStatus(options.latestPayment, options.latestOpenInvoice)

  const buildSummary = (isExpiredFlag: boolean): TenantSubscriptionContext => ({
    id: raw.id,
    planId: raw.plan_id,
    planCode: raw.plan_code,
    planName: raw.plan_name,
    status: normalizedStatus,
    billingIntervalCode: raw.billing_interval_code,
    periodStart: periodStart.toISOString(),
    periodEnd: effectiveEnd.toISOString(),
    createdAt: createdAt.toISOString(),
    renewalDate: raw.cancel_at_period_end ? null : periodEnd.toISOString(),
    trialStartAt: trialStart ? trialStart.toISOString() : null,
    trialEndAt: trialEnd ? trialEnd.toISOString() : null,
    graceUntil: graceUntil ? graceUntil.toISOString() : null,
    cancelAtPeriodEnd: Boolean(raw.cancel_at_period_end),
    cancelledAt: cancelledAt ? cancelledAt.toISOString() : null,
    endedAt: endedAt ? endedAt.toISOString() : null,
    paymentStatus,
    durationDays,
    remainingDays: isExpiredFlag ? 0 : remainingDays,
    isExpired: isExpiredFlag,
    isInGracePeriod,
    isExpiringSoon: !isExpiredFlag && isExpiringSoon,
    expiresToday: !isExpiredFlag && expiresToday,
    warningThresholdDays: !isExpiredFlag ? matchedThreshold : null,
  })

  // 1. Suspended / Paused subscription
  if (normalizedStatus === 'paused') {
    return {
      subscriptionValidated: false,
      decisionCode: 'SUBSCRIPTION_SUSPENDED',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SUBSCRIPTION_SUSPENDED,
      userMessage: 'Your workspace subscription is currently paused or suspended.',
      subscription: buildSummary(false),
    }
  }

  // 2. Payment Pending / Incomplete / Unpaid
  if (normalizedStatus === 'incomplete' || normalizedStatus === 'unpaid') {
    return {
      subscriptionValidated: false,
      decisionCode: 'SUBSCRIPTION_PAYMENT_PENDING',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SUBSCRIPTION_PAYMENT_PENDING,
      userMessage: 'Subscription payment is pending or overdue. Please complete payment to restore access.',
      subscription: buildSummary(isPastEffectiveEnd),
    }
  }

  // 3. Past due — allowed ONLY while inside active grace period
  if (normalizedStatus === 'past_due') {
    if (isInGracePeriod) {
      return {
        subscriptionValidated: true,
        decisionCode: 'ALLOWED',
        redirectPath: null,
        userMessage: 'Subscription payment is past due; access is temporarily allowed during your grace period.',
        subscription: buildSummary(false),
      }
    }
    return {
      subscriptionValidated: false,
      decisionCode: 'SUBSCRIPTION_PAYMENT_PENDING',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SUBSCRIPTION_PAYMENT_PENDING,
      userMessage: 'Your subscription payment is past due and the grace period has ended.',
      subscription: buildSummary(true),
    }
  }

  // 4. Explicitly expired
  if (normalizedStatus === 'expired') {
    return {
      subscriptionValidated: false,
      decisionCode: 'SUBSCRIPTION_EXPIRED',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SUBSCRIPTION_EXPIRED,
      userMessage: `Your ${raw.plan_name} subscription expired on ${effectiveEnd.toISOString().slice(0, 10)}.`,
      subscription: buildSummary(true),
    }
  }

  // 5. Cancelled — allow access while paid period remains valid
  if (normalizedStatus === 'cancelled') {
    if (isPastEffectiveEnd || (endedAt && endedAt.getTime() <= nowMs)) {
      return {
        subscriptionValidated: false,
        decisionCode: 'SUBSCRIPTION_EXPIRED',
        redirectPath: TENANT_STATUS_REDIRECT_MAP.SUBSCRIPTION_EXPIRED,
        userMessage: `Your cancelled ${raw.plan_name} subscription ended on ${effectiveEnd.toISOString().slice(0, 10)}.`,
        subscription: buildSummary(true),
      }
    }
    return {
      subscriptionValidated: true,
      decisionCode: 'ALLOWED',
      redirectPath: null,
      userMessage: `Subscription cancelled; paid access remains valid for ${remainingDays} more day(s).`,
      subscription: buildSummary(false),
    }
  }

  // 6. Active or Trialing — validate actual period / trial end dates
  if (normalizedStatus === 'active' || normalizedStatus === 'trialing') {
    if (isPastEffectiveEnd) {
      return {
        subscriptionValidated: false,
        decisionCode: 'SUBSCRIPTION_EXPIRED',
        redirectPath: TENANT_STATUS_REDIRECT_MAP.SUBSCRIPTION_EXPIRED,
        userMessage: `Your ${raw.plan_name} ${normalizedStatus === 'trialing' ? 'trial' : 'subscription'} expired on ${effectiveEnd.toISOString().slice(0, 10)}.`,
        subscription: buildSummary(true),
      }
    }

    return {
      subscriptionValidated: true,
      decisionCode: 'ALLOWED',
      redirectPath: null,
      userMessage: isInGracePeriod
        ? 'Subscription is in its grace period. Please renew to avoid service interruption.'
        : isExpiringSoon
          ? `Your ${raw.plan_name} subscription expires in ${remainingDays} day(s).`
          : 'Subscription is active.',
      subscription: buildSummary(false),
    }
  }

  // 7. Unknown status — fail closed
  return {
    subscriptionValidated: false,
    decisionCode: 'SUBSCRIPTION_REQUIRED',
    redirectPath: TENANT_STATUS_REDIRECT_MAP.SUBSCRIPTION_REQUIRED,
    userMessage: 'Unable to verify active subscription status.',
    subscription: buildSummary(true),
  }
}
