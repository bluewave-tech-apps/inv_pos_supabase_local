/**
 * Pure Sales Channel & Terminal Payment Method Resolution Utilities
 * Shared across POS server services, frontend components, and unit tests.
 */

import type { PaymentMethod, PosEffectivePaymentMethodDto } from '../types/pos.types'

export const DEFAULT_POS_PAYMENT_METHODS: PaymentMethod[] = [
  'CASH',
  'CARD',
  'MOBILE_WALLET',
  'BANK_TRANSFER',
  'STORE_CREDIT',
  'GIFT_CARD',
]

/**
 * Infers the effective operational PaymentMethod enum when a catalog entry
 * has legacyEnumValue = 'OTHER' (e.g., CASH, MASTER-CARD, VISA created with default 'OTHER').
 * Explicit non-OTHER legacyEnumValue always takes precedence.
 */
export function inferEffectivePaymentMethodEnum(
  code: string | null | undefined,
  legacyEnumValue: PaymentMethod
): PaymentMethod {
  if (legacyEnumValue && legacyEnumValue !== 'OTHER') {
    return legacyEnumValue
  }

  const norm = (code ?? '').trim().toUpperCase()
  if (!norm) return 'OTHER'

  // Mobile wallets must be checked before CASH/CARD so e.g. VODAFONE_CASH or ORANGE_CASH map correctly.
  if (
    /VODAFONE[_-]?CASH|ORANGE[_-]?CASH|ETISALAT[_-]?CASH|E[_-]?CASH|WALLET|INSTAPAY|APPLE[_-]?PAY|GOOGLE[_-]?PAY|STC[_-]?PAY|FAWRY|MOBILE[_-]?PAY/.test(
      norm
    )
  ) {
    return 'MOBILE_WALLET'
  }

  if (norm === 'GIFT' || norm.includes('GIFT')) {
    return 'GIFT_CARD'
  }

  if (norm.includes('STORE_CREDIT') || norm.includes('CREDIT_NOTE') || norm === 'CREDIT_BALANCE') {
    return 'STORE_CREDIT'
  }

  if (norm === 'CASH' || /^CASH([_-]|$)|[_-]CASH$/.test(norm) || norm === 'COD') {
    return 'CASH'
  }

  if (
    /VISA|MASTER|MASTERCARD|MADA|AMEX|MEEZA|CARD|DEBIT|CREDIT[_-]?CARD|POS[_-]?CARD|TAP/.test(norm)
  ) {
    return 'CARD'
  }

  if (/BANK|TRANSFER|WIRE|IBAN|ACH|SEPA|CHECK|CHEQUE/.test(norm)) {
    return 'BANK_TRANSFER'
  }

  return 'OTHER'
}

export function getLocalizedPaymentMethodLabel(
  method: { code: string; name: string; nameAr?: string | null },
  language: string
): string {
  const isAr = language.toLowerCase().startsWith('ar')
  if (isAr) {
    return method.nameAr?.trim() || method.name?.trim() || method.code
  }
  return method.name?.trim() || method.nameAr?.trim() || method.code
}

export interface ChannelPaymentMethodInput {
  id: string
  paymentMethodId: string
  code: string
  name: string
  nameAr: string | null
  legacyEnumValue: PaymentMethod
  priority: number
  requiresReference: boolean
  supportsRefund: boolean
}

export interface TerminalPaymentMethodInput {
  paymentMethod: PaymentMethod
  isEnabled: boolean
  requiresReference: boolean
  allowRefund: boolean
  minAmount: string | number | { toString(): string } | null
  maxAmount: string | number | { toString(): string } | null
  displayOrder: number
}

export interface ResolveEffectivePaymentMethodsInput {
  channelMethods: ChannelPaymentMethodInput[]
  channelTotalConfiguredCount: number
  terminalMethods: TerminalPaymentMethodInput[]
  allowCashSales: boolean
  allowCardSales: boolean
}

export interface ResolveEffectivePaymentMethodsResult {
  channelHasConfiguredMethods: boolean
  methods: PosEffectivePaymentMethodDto[]
}

/**
 * Deterministic precedence & intersection resolver:
 * - Case A (channelTotalConfiguredCount > 0):
 *     Active Sales Channel methods are the primary source of truth, intersected with
 *     terminal capability toggles (allowCashSales / allowCardSales) and any explicit
 *     matching PosTerminalPaymentMethod overrides (isEnabled, requiresReference, min/max, allowRefund).
 * - Case B (channelTotalConfiguredCount === 0):
 *     Fallback to enabled PosTerminalPaymentMethod rows (sorted by displayOrder ASC),
 *     or DEFAULT_POS_PAYMENT_METHODS if terminal has none, filtered by capability toggles.
 */
export function resolveEffectivePaymentMethodsList(
  params: ResolveEffectivePaymentMethodsInput
): ResolveEffectivePaymentMethodsResult {
  const {
    channelMethods,
    channelTotalConfiguredCount,
    terminalMethods,
    allowCashSales,
    allowCardSales,
  } = params

  const terminalMap = new Map<PaymentMethod, TerminalPaymentMethodInput>()
  for (const tm of terminalMethods) {
    terminalMap.set(tm.paymentMethod, tm)
  }

  if (channelTotalConfiguredCount > 0) {
    const resolved: PosEffectivePaymentMethodDto[] = []

    const sortedChannel = [...channelMethods].sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority
      return a.code.localeCompare(b.code)
    })

    for (const row of sortedChannel) {
      const effectiveEnum = inferEffectivePaymentMethodEnum(row.code, row.legacyEnumValue)
      if (effectiveEnum === 'CASH' && !allowCashSales) continue
      if (effectiveEnum === 'CARD' && !allowCardSales) continue

      const termRule = terminalMap.get(effectiveEnum) ?? terminalMap.get(row.legacyEnumValue)
      if (termRule && !termRule.isEnabled) continue

      resolved.push({
        key: row.id,
        salesChannelPaymentMethodId: row.id,
        paymentMethodId: row.paymentMethodId,
        code: row.code,
        name: row.name,
        nameAr: row.nameAr ?? null,
        legacyEnumValue: effectiveEnum,
        priority: row.priority,
        requiresReference: Boolean(row.requiresReference || termRule?.requiresReference),
        minAmount: termRule?.minAmount != null ? String(termRule.minAmount) : null,
        maxAmount: termRule?.maxAmount != null ? String(termRule.maxAmount) : null,
        allowRefund: Boolean(row.supportsRefund && (termRule?.allowRefund ?? true)),
        source: 'SALES_CHANNEL',
      })
    }

    return {
      channelHasConfiguredMethods: true,
      methods: resolved,
    }
  }

  // Case B: channel has 0 configured rows (or terminal has no linked sales channel)
  const useTerminal = terminalMethods.length > 0
  const candidates: Array<{
    pm: PaymentMethod
    termRule?: TerminalPaymentMethodInput
    priority: number
  }> = useTerminal
    ? [...terminalMethods]
        .filter((tm) => tm.isEnabled)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((tm, idx) => ({
          pm: tm.paymentMethod,
          termRule: tm,
          priority: tm.displayOrder ?? idx + 1,
        }))
    : DEFAULT_POS_PAYMENT_METHODS.map((pm, idx) => ({
        pm,
        priority: idx + 1,
      }))

  const methods: PosEffectivePaymentMethodDto[] = []
  for (const cand of candidates) {
    if (cand.pm === 'CASH' && !allowCashSales) continue
    if (cand.pm === 'CARD' && !allowCardSales) continue

    methods.push({
      key: cand.pm,
      salesChannelPaymentMethodId: null,
      paymentMethodId: null,
      code: cand.pm,
      name: cand.pm,
      nameAr: null,
      legacyEnumValue: cand.pm,
      priority: cand.priority,
      requiresReference: Boolean(cand.termRule?.requiresReference),
      minAmount: cand.termRule?.minAmount != null ? String(cand.termRule.minAmount) : null,
      maxAmount: cand.termRule?.maxAmount != null ? String(cand.termRule.maxAmount) : null,
      allowRefund: cand.termRule?.allowRefund ?? true,
      source: useTerminal ? 'TERMINAL' : 'DEFAULT',
    })
  }

  return {
    channelHasConfiguredMethods: false,
    methods,
  }
}
