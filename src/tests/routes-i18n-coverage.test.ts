import { describe, it, expect, beforeEach } from 'vitest'
import i18n from '@/lib/i18n'
import {
  getIntlLocale,
  formatLocaleDate,
  formatLocaleDateTime,
  formatLocaleNumber,
  formatLocaleCurrency,
} from '@/lib/i18n/format'

const ARABIC_SCRIPT_RE = /[\u0600-\u06FF]/

function collectLeafEntries(
  obj: Record<string, unknown>,
  prefix = '',
): Array<{ key: string; value: unknown }> {
  const entries: Array<{ key: string; value: unknown }> = []
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      entries.push(...collectLeafEntries(value as Record<string, unknown>, fullKey))
    } else {
      entries.push({ key: fullKey, value })
    }
  }
  return entries
}

describe('Routes & Domain i18n Coverage (Purchasing, Promotions, Products, Pricing)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('enforces exact EN/AR leaf-key symmetry and non-empty strings across purchasing, promotions, products, pricing, and shared UI bundles', () => {
    for (const ns of ['purchasing', 'promotions', 'products', 'pricing'] as const) {
      const enBundle = (i18n.getResourceBundle('en', ns) ?? {}) as Record<string, unknown>
      const arBundle = (i18n.getResourceBundle('ar', ns) ?? {}) as Record<string, unknown>

      const enEntries = collectLeafEntries(enBundle)
      const arEntries = collectLeafEntries(arBundle)

      const enKeys = enEntries.map((e) => e.key).sort()
      const arKeys = arEntries.map((e) => e.key).sort()

      expect(enKeys.length, `Namespace ${ns} should not be empty`).toBeGreaterThan(0)
      expect(enKeys, `EN keys should match AR keys in ${ns}`).toEqual(arKeys)

      for (const entry of enEntries) {
        expect(typeof entry.value, `EN key ${ns}.${entry.key} must be a string`).toBe('string')
        expect(
          String(entry.value).trim().length,
          `EN key ${ns}.${entry.key} must not be empty`,
        ).toBeGreaterThan(0)
      }

      for (const entry of arEntries) {
        expect(typeof entry.value, `AR key ${ns}.${entry.key} must be a string`).toBe('string')
        expect(
          String(entry.value).trim().length,
          `AR key ${ns}.${entry.key} must not be empty`,
        ).toBeGreaterThan(0)
      }
    }

    const enTranslation = (i18n.getResourceBundle('en', 'translation') ?? {}) as Record<
      string,
      any
    >
    const arTranslation = (i18n.getResourceBundle('ar', 'translation') ?? {}) as Record<
      string,
      any
    >

    for (const subtree of [
      ['common', 'datePicker'],
      ['common', 'combobox'],
      ['products'],
    ] as const) {
      let enNode: any = enTranslation
      let arNode: any = arTranslation
      for (const seg of subtree) {
        enNode = enNode?.[seg]
        arNode = arNode?.[seg]
      }
      expect(enNode, `EN translation.${subtree.join('.')} must exist`).toBeDefined()
      expect(arNode, `AR translation.${subtree.join('.')} must exist`).toBeDefined()

      const enKeys = collectLeafEntries(enNode).map((e) => e.key).sort()
      const arKeys = collectLeafEntries(arNode).map((e) => e.key).sort()
      expect(enKeys, `EN/AR symmetry failed for translation.${subtree.join('.')}`).toEqual(arKeys)
    }
  })

  it('preserves merged translation.products.importExport dryRun & commit alongside src/locales products keys', async () => {
    for (const lang of ['en', 'ar'] as const) {
      await i18n.changeLanguage(lang)

      expect(i18n.exists('products.importExport.dryRun')).toBe(true)
      expect(i18n.exists('products.importExport.commit')).toBe(true)
      expect(i18n.t('products.importExport.dryRun').trim().length).toBeGreaterThan(0)
      expect(i18n.t('products.importExport.commit').trim().length).toBeGreaterThan(0)

      // Also verify domain products namespace keys merged into translation.products resolve properly
      expect(i18n.exists('products.title')).toBe(true)
      expect(i18n.exists('products.catalog.allStatuses')).toBe(true)
      expect(i18n.exists('products.masterForm.newTitle')).toBe(true)
    }
  })

  it('translates representative keys and interpolations into English and Arabic script', async () => {
    const samples: Array<{
      key: string
      params?: Record<string, string | number>
    }> = [
      { key: 'purchasing:title' },
      { key: 'purchasing:inspection.modalTitle' },
      { key: 'promotions:meta.catalogTitle' },
      { key: 'promotions:common.empPrefix', params: { id: 42 } },
      { key: 'products.title' },
      { key: 'products.brands.newBrand' },
      { key: 'pricing:title' },
      { key: 'pricing:assignmentsUi.rankBadge', params: { rank: 700 } },
      { key: 'pricing:assignmentsUi.errSelectTarget', params: { scope: 'Store' } },
      { key: 'common.datePicker.placeholder' },
      { key: 'common.combobox.clearSelection' },
    ]

    for (const sample of samples) {
      await i18n.changeLanguage('en')
      const enVal = i18n.t(sample.key, sample.params)
      expect(enVal, `Missing EN translation for ${sample.key}`).not.toBe(sample.key)
      expect(enVal.trim().length).toBeGreaterThan(0)

      await i18n.changeLanguage('ar')
      const arVal = i18n.t(sample.key, sample.params)
      expect(arVal, `Missing AR translation for ${sample.key}`).not.toBe(sample.key)
      expect(arVal.trim().length).toBeGreaterThan(0)
      expect(arVal, `AR translation should differ from EN for ${sample.key}`).not.toBe(enVal)
      expect(ARABIC_SCRIPT_RE.test(arVal), `Expected Arabic script for ${sample.key}: ${arVal}`).toBe(
        true,
      )
    }
  })

  it('formats locales, dates, numbers, and currency in EN and AR with safe fallbacks', () => {
    expect(getIntlLocale('en')).toBe('en-US')
    expect(getIntlLocale('en-US')).toBe('en-US')
    expect(getIntlLocale('ar')).toBe('ar-EG')
    expect(getIntlLocale('ar-EG')).toBe('ar-EG')

    const isoDate = '2026-05-15T14:30:00.000Z'
    const enDate = formatLocaleDate(isoDate, 'en')
    const arDate = formatLocaleDate(isoDate, 'ar')
    expect(enDate).not.toBe('—')
    expect(arDate).not.toBe('—')
    expect(arDate).not.toBe(enDate)

    const enDateTime = formatLocaleDateTime(isoDate, 'en')
    const arDateTime = formatLocaleDateTime(isoDate, 'ar')
    expect(enDateTime).not.toBe('—')
    expect(arDateTime).not.toBe('—')
    expect(arDateTime).not.toBe(enDateTime)

    expect(formatLocaleDate(null, 'en')).toBe('—')
    expect(formatLocaleDate(undefined, 'ar')).toBe('—')
    expect(formatLocaleDate('not-a-date', 'en')).toBe('—')
    expect(formatLocaleDateTime(null, 'en')).toBe('—')

    const enNum = formatLocaleNumber(12345.67, 'en')
    const arNum = formatLocaleNumber(12345.67, 'ar')
    expect(enNum).toContain('12,345')
    expect(arNum).not.toBe('—')
    expect(formatLocaleNumber(null, 'en')).toBe('—')
    expect(formatLocaleNumber('', 'ar')).toBe('—')

    const enCurrency = formatLocaleCurrency(1500.5, 'EGP', 'en')
    const arCurrency = formatLocaleCurrency(1500.5, 'EGP', 'ar')
    expect(enCurrency).toContain('EGP')
    expect(arCurrency).toContain('EGP')
    expect(enCurrency).toContain('1,500.50')
    expect(formatLocaleCurrency(undefined, 'EGP', 'en')).toBe('—')
  })
})
