import Decimal from 'decimal.js'

export const MIN_OVERRIDE_REASON_LENGTH = 3

export interface PreviousClosedSessionCarryover {
  previousSessionId: string
  status: 'CLOSED' | 'RECONCILED' | 'FORCE_CLOSED'
  closedAt: string | null
  actualCash: string | null
  expectedCash: string
  carriedOverAmount: string
  usedExpectedFallback: boolean
  cashierName: string
}

export interface OpeningFloatEvaluation {
  hasPreviousSession: boolean
  isValidFloat: boolean
  isOverridden: boolean
  carriedOverDisplay: string
  enteredDisplay: string | null
  variance: string | null
  varianceFormatted: string | null
  absVarianceFormatted: string | null
  varianceDirection: 'over' | 'under' | 'none'
  requiresReason: boolean
  isReasonValid: boolean
  canSubmit: boolean
}

/**
 * Parses a string into a finite, non-negative Decimal, or null if invalid.
 */
export function parseNonNegativeDecimal(input: string): Decimal | null {
  const trimmed = input.trim()
  if (!trimmed || !/^\d+(\.\d+)?$/.test(trimmed)) {
    return null
  }
  try {
    const parsed = new Decimal(trimmed)
    if (!parsed.isFinite() || parsed.isNegative()) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

/**
 * Evaluates whether the entered opening float overrides the terminal's
 * previous closed amount and checks whether submission requirements are met.
 */
export function evaluateOpeningFloatOverride(params: {
  openingFloatInput: string
  previousClosed: PreviousClosedSessionCarryover | null
  notes: string
  overrideAcknowledged: boolean
}): OpeningFloatEvaluation {
  const entered = parseNonNegativeDecimal(params.openingFloatInput)
  const isValidFloat = entered !== null

  if (!params.previousClosed) {
    return {
      hasPreviousSession: false,
      isValidFloat,
      isOverridden: false,
      carriedOverDisplay: '0.00',
      enteredDisplay: entered ? entered.toFixed(2) : null,
      variance: null,
      varianceFormatted: null,
      absVarianceFormatted: null,
      varianceDirection: 'none',
      requiresReason: false,
      isReasonValid: true,
      canSubmit: isValidFloat,
    }
  }

  const expected = new Decimal(params.previousClosed.carriedOverAmount)
  const carriedOverDisplay = expected.toFixed(2)

  if (!entered) {
    return {
      hasPreviousSession: true,
      isValidFloat: false,
      isOverridden: false,
      carriedOverDisplay,
      enteredDisplay: null,
      variance: null,
      varianceFormatted: null,
      absVarianceFormatted: null,
      varianceDirection: 'none',
      requiresReason: false,
      isReasonValid: true,
      canSubmit: false,
    }
  }

  const diff = entered.minus(expected)
  const isOverridden = !diff.isZero()
  const varianceDirection = diff.greaterThan(0) ? 'over' : diff.isNegative() ? 'under' : 'none'
  const varianceFormatted = diff.greaterThan(0) ? `+${diff.toFixed(2)}` : diff.toFixed(2)
  const absVarianceFormatted = diff.abs().toFixed(2)
  const requiresReason = isOverridden
  const isReasonValid = !isOverridden || params.notes.trim().length >= MIN_OVERRIDE_REASON_LENGTH
  const canSubmit = !isOverridden || (isReasonValid && params.overrideAcknowledged)

  return {
    hasPreviousSession: true,
    isValidFloat: true,
    isOverridden,
    carriedOverDisplay,
    enteredDisplay: entered.toFixed(2),
    variance: diff.toFixed(4),
    varianceFormatted,
    absVarianceFormatted,
    varianceDirection,
    requiresReason,
    isReasonValid,
    canSubmit,
  }
}
