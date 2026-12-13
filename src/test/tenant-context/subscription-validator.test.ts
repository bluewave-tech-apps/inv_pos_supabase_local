import { describe, it, expect } from 'vitest'
import {
  validateTenantSubscription,
  type RawSubscriptionRecord,
} from '@/modules/tenant-context/services/subscription-validator.server'

const BASE_NOW = new Date('2026-12-10T12:00:00.000Z')

function makeSub(overrides: Partial<RawSubscriptionRecord> = {}): RawSubscriptionRecord {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    tenant_id: '00000000-0000-4000-8000-000000000010',
    plan_id: '00000000-0000-4000-8000-000000000020',
    plan_code: 'growth',
    plan_name: 'Growth',
    pricing_model: 'fixed',
    trial_days: 14,
    billing_interval_code: 'monthly',
    interval_months: 1,
    currency_code: 'USD',
    is_primary: true,
    status: 'active',
    current_period_start: '2026-12-01T00:00:00.000Z',
    current_period_end: '2026-12-31T23:59:59.000Z',
    trial_start_at: null,
    trial_end_at: null,
    grace_until: null,
    cancel_at_period_end: false,
    cancelled_at: null,
    ended_at: null,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('Subscription Validation Engine (Phase 4 & 11)', () => {
  it('allows active subscription and computes remainingDays from periodStart/periodEnd (not created_at)', () => {
    const res = validateTenantSubscription(makeSub(), { now: BASE_NOW })
    expect(res.subscriptionValidated).toBe(true)
    expect(res.decisionCode).toBe('ALLOWED')
    expect(res.subscription?.planName).toBe('Growth')
    expect(res.subscription?.durationDays).toBe(31)
    expect(res.subscription?.remainingDays).toBe(22)
    expect(res.subscription?.isExpired).toBe(false)
    expect(res.subscription?.isExpiringSoon).toBe(false)
  })

  it('marks subscription expiring in 7 days with warning threshold 7', () => {
    const res = validateTenantSubscription(
      makeSub({ current_period_end: '2026-12-17T12:00:00.000Z' }),
      { now: BASE_NOW },
    )
    expect(res.subscriptionValidated).toBe(true)
    expect(res.decisionCode).toBe('ALLOWED')
    expect(res.subscription?.remainingDays).toBe(7)
    expect(res.subscription?.isExpiringSoon).toBe(true)
    expect(res.subscription?.warningThresholdDays).toBe(7)
    expect(res.subscription?.expiresToday).toBe(false)
  })

  it('marks subscription expiring in 3 days with warning threshold 3', () => {
    const res = validateTenantSubscription(
      makeSub({ current_period_end: '2026-12-13T12:00:00.000Z' }),
      { now: BASE_NOW },
    )
    expect(res.subscriptionValidated).toBe(true)
    expect(res.subscription?.remainingDays).toBe(3)
    expect(res.subscription?.isExpiringSoon).toBe(true)
    expect(res.subscription?.warningThresholdDays).toBe(3)
  })

  it('marks subscription expiring today when periodEnd is same UTC day', () => {
    const res = validateTenantSubscription(
      makeSub({ current_period_end: '2026-12-10T23:59:59.000Z' }),
      { now: BASE_NOW },
    )
    expect(res.subscriptionValidated).toBe(true)
    expect(res.subscription?.expiresToday).toBe(true)
    expect(res.subscription?.isExpiringSoon).toBe(true)
    expect(res.subscription?.remainingDays).toBe(1)
  })

  it('blocks expired subscription once past periodEnd and no grace period remains', () => {
    const res = validateTenantSubscription(
      makeSub({ current_period_end: '2026-12-09T23:59:59.000Z' }),
      { now: BASE_NOW },
    )
    expect(res.subscriptionValidated).toBe(false)
    expect(res.decisionCode).toBe('SUBSCRIPTION_EXPIRED')
    expect(res.redirectPath).toBe('/tenant/subscription-expired')
    expect(res.subscription?.isExpired).toBe(true)
    expect(res.subscription?.remainingDays).toBe(0)
  })

  it('allows full access with warning during active grace period (past_due or active)', () => {
    const res = validateTenantSubscription(
      makeSub({
        status: 'past_due',
        current_period_end: '2026-12-08T00:00:00.000Z',
        grace_until: '2026-12-15T00:00:00.000Z',
      }),
      { now: BASE_NOW },
    )
    expect(res.subscriptionValidated).toBe(true)
    expect(res.decisionCode).toBe('ALLOWED')
    expect(res.subscription?.isInGracePeriod).toBe(true)
    expect(res.subscription?.isExpired).toBe(false)
  })

  it('blocks past_due subscription once grace period expires', () => {
    const res = validateTenantSubscription(
      makeSub({
        status: 'past_due',
        current_period_end: '2026-12-01T00:00:00.000Z',
        grace_until: '2026-12-05T00:00:00.000Z',
      }),
      { now: BASE_NOW },
    )
    expect(res.subscriptionValidated).toBe(false)
    expect(res.decisionCode).toBe('SUBSCRIPTION_PAYMENT_PENDING')
    expect(res.redirectPath).toBe('/tenant/payment-pending')
  })

  it('blocks paused (suspended) subscription', () => {
    const res = validateTenantSubscription(makeSub({ status: 'paused' }), { now: BASE_NOW })
    expect(res.subscriptionValidated).toBe(false)
    expect(res.decisionCode).toBe('SUBSCRIPTION_SUSPENDED')
    expect(res.redirectPath).toBe('/tenant/suspended')
  })

  it('allows cancelled subscription while paid period remains valid, then blocks after expiry', () => {
    const activeCancelled = validateTenantSubscription(
      makeSub({
        status: 'cancelled',
        cancelled_at: '2026-12-05T00:00:00.000Z',
        cancel_at_period_end: true,
        current_period_end: '2026-12-20T00:00:00.000Z',
      }),
      { now: BASE_NOW },
    )
    expect(activeCancelled.subscriptionValidated).toBe(true)
    expect(activeCancelled.decisionCode).toBe('ALLOWED')
    expect(activeCancelled.subscription?.remainingDays).toBe(10)
    expect(activeCancelled.subscription?.isExpiringSoon).toBe(true)

    const endedCancelled = validateTenantSubscription(
      makeSub({
        status: 'cancelled',
        cancelled_at: '2026-12-05T00:00:00.000Z',
        current_period_end: '2026-12-09T00:00:00.000Z',
      }),
      { now: BASE_NOW },
    )
    expect(endedCancelled.subscriptionValidated).toBe(false)
    expect(endedCancelled.decisionCode).toBe('SUBSCRIPTION_EXPIRED')
  })

  it('validates trialing subscriptions against trial_end_at', () => {
    const validTrial = validateTenantSubscription(
      makeSub({
        status: 'trialing',
        trial_start_at: '2026-12-01T00:00:00.000Z',
        trial_end_at: '2026-12-15T00:00:00.000Z',
      }),
      { now: BASE_NOW },
    )
    expect(validTrial.subscriptionValidated).toBe(true)
    expect(validTrial.subscription?.remainingDays).toBe(5)

    const expiredTrial = validateTenantSubscription(
      makeSub({
        status: 'trialing',
        trial_start_at: '2026-11-20T00:00:00.000Z',
        trial_end_at: '2026-12-05T00:00:00.000Z',
      }),
      { now: BASE_NOW },
    )
    expect(expiredTrial.subscriptionValidated).toBe(false)
    expect(expiredTrial.decisionCode).toBe('SUBSCRIPTION_EXPIRED')
  })

  it('blocks incomplete / unpaid subscriptions as payment pending', () => {
    for (const status of ['incomplete', 'unpaid'] as const) {
      const res = validateTenantSubscription(makeSub({ status }), { now: BASE_NOW })
      expect(res.subscriptionValidated).toBe(false)
      expect(res.decisionCode).toBe('SUBSCRIPTION_PAYMENT_PENDING')
      expect(res.redirectPath).toBe('/tenant/payment-pending')
    }
  })

  it('blocks when no subscription exists', () => {
    const res = validateTenantSubscription(null, { now: BASE_NOW })
    expect(res.subscriptionValidated).toBe(false)
    expect(res.decisionCode).toBe('SUBSCRIPTION_REQUIRED')
    expect(res.redirectPath).toBe('/tenant/subscription-required')
  })

  it('restores access upon subscription renewal with new periodEnd', () => {
    const expired = validateTenantSubscription(
      makeSub({ status: 'expired', current_period_end: '2026-12-09T00:00:00.000Z' }),
      { now: BASE_NOW },
    )
    expect(expired.subscriptionValidated).toBe(false)

    const renewed = validateTenantSubscription(
      makeSub({
        status: 'active',
        current_period_start: '2026-12-10T00:00:00.000Z',
        current_period_end: '2027-01-10T00:00:00.000Z',
      }),
      { now: BASE_NOW },
    )
    expect(renewed.subscriptionValidated).toBe(true)
    expect(renewed.decisionCode).toBe('ALLOWED')
    expect(renewed.subscription?.remainingDays).toBe(31)
  })
})
