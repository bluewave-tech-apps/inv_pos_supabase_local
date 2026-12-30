/**
 * Locale-aware date, datetime, number, and currency formatting helpers.
 */

export function getIntlLocale(language?: string): 'ar-EG' | 'en-US' {
  return language?.toLowerCase().startsWith('ar') ? 'ar-EG' : 'en-US'
}

function toValidDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatLocaleDate(
  value: string | Date | null | undefined,
  language?: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat(getIntlLocale(language), options).format(date)
}

export function formatLocaleDateTime(
  value: string | Date | null | undefined,
  language?: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat(
    getIntlLocale(language),
    options ?? {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  ).format(date)
}

export function formatLocaleNumber(
  value: number | string | null | undefined,
  language?: string,
  options?: Intl.NumberFormatOptions,
): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(num)) return String(value)
  return new Intl.NumberFormat(getIntlLocale(language), options).format(num)
}

export function formatLocaleCurrency(
  value: number | string | null | undefined,
  currencyCode: string = 'EGP',
  language?: string,
): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = typeof value === 'number' ? value : Number(value)
  if (Number.isNaN(num)) return String(value)
  const formatted = new Intl.NumberFormat(getIntlLocale(language), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)
  return currencyCode ? `${formatted} ${currencyCode}` : formatted
}
