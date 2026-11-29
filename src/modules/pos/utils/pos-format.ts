/**
 * POS Currency, Quantity & Date/Time Formatting Utilities
 */

export interface PosCurrencyInfo {
  code: string
  symbol?: string | null
  decimalPlaces?: number
}

const PREFIX_SYMBOLS = new Set(['$', '€', '£', '¥', '₹', '₩'])

/**
 * Formats a monetary value using the provided currency metadata (no hardcoded '$').
 */
export function formatPosMoney(
  amount: number | string | null | undefined,
  currency?: PosCurrencyInfo | null,
  options?: { signed?: boolean; locale?: string }
): string {
  const decimals = currency?.decimalPlaces ?? 2
  const numeric =
    amount === null || amount === undefined || amount === '' ? 0 : Number(amount)
  const safeNum = Number.isFinite(numeric) ? numeric : 0

  const absFormatted = Math.abs(safeNum).toLocaleString(options?.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })

  const signPrefix =
    safeNum < 0 ? '-' : options?.signed && safeNum > 0 ? '+' : ''

  const code = currency?.code?.trim() || 'USD'
  const symbol = currency?.symbol?.trim()

  if (symbol && PREFIX_SYMBOLS.has(symbol)) {
    return `${signPrefix}${symbol}${absFormatted}`
  }

  const unitLabel = symbol && symbol !== code ? symbol : code
  return `${signPrefix}${absFormatted} ${unitLabel}`
}

/**
 * Formats a quantity cleanly (e.g., 2.0000 -> "2", 1.5000 -> "1.5", 0.2500 -> "0.25").
 */
export function formatPosQuantity(qty: number | string | null | undefined): string {
  const num = Number(qty ?? 0)
  if (!Number.isFinite(num)) return '0'
  if (Number.isInteger(num)) return String(num)
  return num.toFixed(4).replace(/\.?0+$/, '')
}

export function formatPosDateTime(
  value: string | Date | null | undefined,
  locale?: string
): string {
  if (!value) return '—'
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatPosDate(
  value: string | Date | null | undefined,
  locale?: string
): string {
  if (!value) return '—'
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  })
}
