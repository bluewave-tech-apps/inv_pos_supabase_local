import { describe, it, expect, beforeEach } from 'vitest'
import i18n from '@/lib/i18n'
import { useTheme } from '@/lib/theme/useTheme'

describe('i18n & Navigation Translations', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('should initialize with English by default and have valid translations', () => {
    expect(i18n.t('nav.dashboard')).toBe('Dashboard')
    expect(i18n.t('nav.inventory')).toBe('Inventory Overview')
    expect(i18n.t('nav.restaurantPos')).toBe('POS Terminal')
    expect(i18n.t('navbar.searchPlaceholder')).toContain('Ctrl+K')
    expect(i18n.t('user.role')).toBe('SUPER_ADMIN')
  })

  it('should switch to Arabic and return accurate Arabic translations', async () => {
    await i18n.changeLanguage('ar')
    expect(i18n.t('nav.dashboard')).toBe('لوحة المؤشرات')
    expect(i18n.t('nav.inventory')).toBe('نظرة شاملة على المخزون')
    expect(i18n.t('nav.restaurantPos')).toBe('نقطة البيع (POS)')
    expect(i18n.t('navbar.theme')).toBe('المظهر')
    expect(i18n.t('navbar.language')).toBe('اللغة')
    expect(i18n.t('user.role')).toBe('مدير أعلى')
  })

  it('should have matching translation keys in both English and Arabic catalogs', () => {
    const enKeys = Object.keys(i18n.getResourceBundle('en', 'translation') || {})
    const arKeys = Object.keys(i18n.getResourceBundle('ar', 'translation') || {})

    expect(enKeys.sort()).toEqual(arKeys.sort())
  })
})

describe('Theme State Management', () => {
  it('should toggle theme mode correctly', () => {
    const store = useTheme.getState()

    store.setTheme('light')
    expect(useTheme.getState().theme).toBe('light')

    store.setTheme('dark')
    expect(useTheme.getState().theme).toBe('dark')

    store.setTheme('system')
    expect(useTheme.getState().theme).toBe('system')
  })
})

