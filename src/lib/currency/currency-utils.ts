/**
 * Currency Formatting Utilities
 */

export function formatMoney(
  amount: number | string | null | undefined,
  currencyCode?: string | null,
  decimalPlaces: number = 2
): string {
  if (amount === null || amount === undefined || isNaN(Number(amount))) {
    return `0.00 ${currencyCode || ''}`.trim()
  }

  const num = typeof amount === 'number' ? amount : parseFloat(amount)
  const formatted = num.toLocaleString(undefined, {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  })

  return currencyCode ? `${formatted} ${currencyCode}` : formatted
}

