import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { STANDARD_MODULES } from '@/modules/rbac/registry/modules.registry'
import { STANDARD_SCREENS } from '@/modules/rbac/registry/screens.registry'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'
import i18n from '@/lib/i18n'

describe('Price Lists Sidebar, Permissions Catalog & Super Admin Coverage', () => {
  it('registers the price_lists module and all 6 Price Lists screens with valid permissions', () => {
    const priceListsMod = STANDARD_MODULES.find((m) => m.key === 'price_lists')
    expect(priceListsMod).toBeDefined()
    expect(priceListsMod?.routePrefix).toBe('/products/price-lists')
    expect(priceListsMod?.isNavVisible).toBe(true)

    const priceScreens = STANDARD_SCREENS.filter((s) => s.moduleKey === 'price_lists')
    expect(priceScreens.map((s) => s.routePath)).toEqual(
      expect.arrayContaining([
        '/products/price-lists',
        '/products/price-lists/$priceListId',
        '/products/price-lists/$priceListId/items',
        '/products/price-lists/assignments',
        '/products/price-lists/preview',
        '/products/price-lists/settings',
      ])
    )

    const catalogKeys = new Set(STANDARD_PERMISSIONS.map((p) => p.key))
    expect(catalogKeys.has('products.price_list.activate')).toBe(true)
    expect(catalogKeys.has('products.price_list.deactivate')).toBe(true)
    expect(catalogKeys.has('products.price_list.archive')).toBe(true)
    for (const screen of priceScreens) {
      expect(catalogKeys.has(screen.requiredPermissionKey)).toBe(true)
    }
  })

  it('grants 100% of STANDARD_PERMISSIONS to super_admin in DEFAULT_ROLES', () => {
    const superAdmin = DEFAULT_ROLES.find((r) => r.key === 'super_admin')
    expect(superAdmin).toBeDefined()
    expect(superAdmin?.isSystemProtected).toBe(true)

    const saSet = new Set(superAdmin?.defaultPermissionKeys || [])
    const missing = STANDARD_PERMISSIONS.filter((p) => !saSet.has(p.key)).map((p) => p.key)
    expect(missing).toEqual([])
    expect(saSet.size).toBe(STANDARD_PERMISSIONS.length)
  })

  it('ensures every permission in STANDARD_PERMISSIONS maps to an existing STANDARD_MODULES key and has unique keys', () => {
    const modKeys = new Set(STANDARD_MODULES.map((m) => m.key))
    const seen = new Set<string>()
    for (const perm of STANDARD_PERMISSIONS) {
      expect(modKeys.has(perm.moduleKey), `Unknown moduleKey ${perm.moduleKey} on ${perm.key}`).toBe(true)
      expect(seen.has(perm.key), `Duplicate permission key ${perm.key}`).toBe(false)
      seen.add(perm.key)
    }
  })

  it('exposes Price Lists & Pricing section and 4 navigation routes in AppSidebar and CommandSearchDialog', () => {
    const root = process.cwd()
    const sidebarSource = fs.readFileSync(
      path.join(root, 'src/components/layout/AppSidebar.tsx'),
      'utf8'
    )
    const commandSource = fs.readFileSync(
      path.join(root, 'src/components/layout/CommandSearchDialog.tsx'),
      'utf8'
    )

    for (const source of [sidebarSource, commandSource]) {
      expect(source).toContain('nav.sectionPriceLists')
      expect(source).toContain('/products/price-lists')
      expect(source).toContain('/products/price-lists/assignments')
      expect(source).toContain('/products/price-lists/preview')
      expect(source).toContain('/products/price-lists/settings')
      expect(source).toContain('products.price_list.view')
      expect(source).toContain('products.price_list.assignment.view')
      expect(source).toContain('products.pricing.preview')
      expect(source).toContain('products.pricing.settings.view')
    }
  })

  it('provides English and Arabic translations for Price Lists sidebar navigation and super_admin lock notice', async () => {
    await i18n.changeLanguage('en')
    expect(i18n.t('nav.sectionPriceLists')).toBe('Price Lists & Pricing')
    expect(i18n.t('nav.priceLists')).toBe('Price Lists')
    expect(i18n.t('nav.priceListAssignments')).toBe('Scope Assignments')
    expect(i18n.t('nav.priceListSimulator')).toBe('Pricing Simulator')
    expect(i18n.t('nav.priceListSettings')).toBe('Pricing Settings')
    expect(i18n.t('security.matrix.superAdminLocked')).toContain('Super Administrator')

    await i18n.changeLanguage('ar')
    expect(i18n.t('nav.sectionPriceLists')).toBe('قوائم الأسعار والتسعير')
    expect(i18n.t('nav.priceLists')).toBe('قوائم الأسعار')
    expect(i18n.t('nav.priceListAssignments')).toBe('تعيينات النطاق')
    expect(i18n.t('nav.priceListSimulator')).toBe('محاكي التسعير')
    expect(i18n.t('nav.priceListSettings')).toBe('إعدادات التسعير')
    expect(i18n.t('security.matrix.superAdminLocked')).toContain('المدير الأعلى')
  })
})
