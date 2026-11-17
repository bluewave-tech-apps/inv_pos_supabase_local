import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { STANDARD_MODULES } from '@/modules/rbac/registry/modules.registry'
import { STANDARD_SCREENS } from '@/modules/rbac/registry/screens.registry'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'
import i18n from '@/lib/i18n'

describe('Transactions & Sales Invoices Sidebar, Screens, Permissions & Super Admin Coverage', () => {
  it('registers transactions and sales modules and all screens with unique keys and valid permissions', () => {
    const txMod = STANDARD_MODULES.find((m) => m.key === 'transactions')
    const salesMod = STANDARD_MODULES.find((m) => m.key === 'sales')
    expect(txMod).toBeDefined()
    expect(txMod?.routePrefix).toBe('/transactions')
    expect(txMod?.isNavVisible).toBe(true)
    expect(salesMod).toBeDefined()
    expect(salesMod?.routePrefix).toBe('/sales')
    expect(salesMod?.isNavVisible).toBe(true)

    const seenKeys = new Set<string>()
    for (const screen of STANDARD_SCREENS) {
      expect(seenKeys.has(screen.key), `Duplicate screen key ${screen.key}`).toBe(false)
      seenKeys.add(screen.key)
    }

    const txScreens = STANDARD_SCREENS.filter((s) => s.moduleKey === 'transactions')
    expect(txScreens.map((s) => s.routePath)).toEqual(
      expect.arrayContaining([
        '/transactions',
        '/transactions/$transactionId',
        '/transactions/reconciliation',
      ])
    )

    const salesScreens = STANDARD_SCREENS.filter((s) => s.moduleKey === 'sales')
    expect(salesScreens.map((s) => s.routePath)).toEqual(
      expect.arrayContaining([
        '/sales',
        '/sales/orders',
        '/sales/orders/create',
        '/sales/orders/$orderId',
        '/sales/fulfillment',
        '/sales/invoices',
        '/sales/invoices/$invoiceId',
        '/sales/credit',
      ])
    )

    const catalogKeys = new Set(STANDARD_PERMISSIONS.map((p) => p.key))
    for (const screen of [...txScreens, ...salesScreens]) {
      expect(
        catalogKeys.has(screen.requiredPermissionKey),
        `Missing permission ${screen.requiredPermissionKey} for screen ${screen.key}`
      ).toBe(true)
    }
  })

  it('grants 100% of STANDARD_PERMISSIONS to super_admin and covers all permissions & screens in SQL migrations', () => {
    const superAdmin = DEFAULT_ROLES.find((r) => r.key === 'super_admin')
    expect(superAdmin).toBeDefined()
    expect(superAdmin?.isSystemProtected).toBe(true)

    const saSet = new Set(superAdmin?.defaultPermissionKeys || [])
    const missingFromSa = STANDARD_PERMISSIONS.filter((p) => !saSet.has(p.key)).map((p) => p.key)
    expect(missingFromSa).toEqual([])
    expect(saSet.size).toBe(STANDARD_PERMISSIONS.length)

    const root = process.cwd()
    const migPermsSql = fs.readFileSync(
      path.join(
        root,
        'prisma/migrations/20261117000001_sync_all_permissions_and_super_admin/migration.sql'
      ),
      'utf8'
    )
    const migScreensSql = fs.readFileSync(
      path.join(
        root,
        'prisma/migrations/20261117000002_sync_screens_and_super_admin_rls/migration.sql'
      ),
      'utf8'
    )

    for (const perm of STANDARD_PERMISSIONS) {
      expect(migPermsSql, `Missing ${perm.key} in migration 20261117000001`).toContain(
        `'${perm.key}'`
      )
    }
    for (const screen of STANDARD_SCREENS) {
      expect(migScreensSql, `Missing ${screen.key} in migration 20261117000002`).toContain(
        `'${screen.key}'`
      )
    }
  })

  it('exposes Sales & Invoicing and Transactions & Ledger routes in AppSidebar and CommandSearchDialog', () => {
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
      expect(source).toContain('nav.sectionSales')
      expect(source).toContain('nav.sectionTransactions')
      expect(source).toContain('/sales')
      expect(source).toContain('/sales/orders')
      expect(source).toContain('/sales/fulfillment')
      expect(source).toContain('/sales/invoices')
      expect(source).toContain('/sales/credit')
      expect(source).toContain('/transactions')
      expect(source).toContain('/transactions/reconciliation')
      expect(source).toContain('transactions.transaction.view')
      expect(source).toContain('transactions.reconciliation.view')
      expect(source).toContain('sales.invoices.view')
    }
  })

  it('provides English and Arabic translations for Sales, Transactions, and User Security controls', async () => {
    await i18n.changeLanguage('en')
    expect(i18n.t('nav.sectionSales')).toBe('Sales & Invoicing')
    expect(i18n.t('nav.salesInvoices')).toBe('Sales Invoices')
    expect(i18n.t('nav.sectionTransactions')).toBe('Transactions & Ledger')
    expect(i18n.t('nav.transactionsHub')).toBe('Transactions Hub')
    expect(i18n.t('transactions.hubTitle')).toBe('Enterprise Transactions Hub')
    expect(i18n.t('salesInvoices.title')).toBe('Sales Invoices & Allocations')

    await i18n.changeLanguage('ar')
    expect(i18n.t('nav.sectionSales')).toBe('المبيعات والفوترة')
    expect(i18n.t('nav.salesInvoices')).toBe('فواتير المبيعات')
    expect(i18n.t('nav.sectionTransactions')).toBe('المعاملات ودفتر الأستاذ')
    expect(i18n.t('nav.transactionsHub')).toBe('مركز المعاملات الموحد')
    expect(i18n.t('transactions.hubTitle')).toBe('مركز المعاملات الموحد للمؤسسة')
    expect(i18n.t('salesInvoices.title')).toBe('فواتير المبيعات والتخصيصات')
  })
})
