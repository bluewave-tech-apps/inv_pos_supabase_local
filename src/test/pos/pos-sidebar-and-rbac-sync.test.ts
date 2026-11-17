import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { STANDARD_MODULES } from '@/modules/rbac/registry/modules.registry'
import { STANDARD_SCREENS } from '@/modules/rbac/registry/screens.registry'
import { STANDARD_PERMISSIONS } from '@/modules/rbac/registry/permissions.catalog'
import { DEFAULT_ROLES } from '@/modules/rbac/registry/default-roles'
import i18n from '@/lib/i18n'

const POS_PRIMARY_ROUTES = [
  { to: '/pos', perm: 'pos.sale.create', key: 'nav.posWorkspace' },
  { to: '/pos/login', perm: 'pos.terminal.view', key: 'nav.posLogin' },
  { to: '/pos/sessions', perm: 'pos.session.view', key: 'nav.posSessions' },
  { to: '/pos/suspended-carts', perm: 'pos.cart.resume', key: 'nav.posSuspendedCarts' },
  { to: '/pos/returns', perm: 'pos.return.create', key: 'nav.posReturns' },
  { to: '/pos/history', perm: 'pos.sale.history.view', key: 'nav.posHistory' },
  { to: '/pos/offline-queue', perm: 'pos.offline.queue.view', key: 'nav.posOfflineQueue' },
  { to: '/pos/admin', perm: 'pos.admin.view', key: 'nav.posAdminDashboard' },
  { to: '/pos/admin/terminals', perm: 'pos.terminal.view', key: 'nav.posTerminals' },
  { to: '/pos/admin/registers', perm: 'pos.register.view', key: 'nav.posRegisters' },
  { to: '/pos/admin/register-sessions', perm: 'pos.register_session.view', key: 'nav.posRegisterSessions' },
  { to: '/pos/admin/approvals', perm: 'pos.approval.view', key: 'nav.posApprovals' },
  { to: '/pos/admin/devices', perm: 'pos.device.view', key: 'nav.posDevices' },
  { to: '/pos/admin/payment-methods', perm: 'pos.payment_method.view', key: 'nav.posPaymentMethods' },
  { to: '/pos/admin/roles', perm: 'pos.admin.roles.view', key: 'nav.posRoles' },
  { to: '/pos/admin/settings/general', perm: 'pos.settings.view', key: 'nav.posSettings' },
  { to: '/pos/admin/reports', perm: 'pos.reports.view', key: 'nav.posReports' },
  { to: '/pos/admin/employee-performance', perm: 'pos.reports.performance.view', key: 'nav.posEmployeePerformance' },
  { to: '/pos/admin/audit-logs', perm: 'pos.admin.audit.view', key: 'nav.posAuditLogs' },
]

describe('POS Sidebar Navigation, Permissions Catalog & Super Admin RBAC Coverage', () => {
  it('registers the pos module and all 19 nav-visible POS screens with valid permissions', () => {
    const posModule = STANDARD_MODULES.find((m) => m.key === 'pos')
    expect(posModule).toBeDefined()
    expect(posModule?.routePrefix).toBe('/pos')
    expect(posModule?.isNavVisible).toBe(true)

    const posScreens = STANDARD_SCREENS.filter((s) => s.moduleKey === 'pos')
    const navVisibleScreens = posScreens.filter((s) => s.isNavVisible)
    expect(navVisibleScreens.length).toBe(19)

    const catalogKeys = new Set(STANDARD_PERMISSIONS.map((p) => p.key))
    for (const screen of posScreens) {
      expect(
        catalogKeys.has(screen.requiredPermissionKey),
        `Missing catalog permission ${screen.requiredPermissionKey} for screen ${screen.key}`
      ).toBe(true)
    }

    for (const item of POS_PRIMARY_ROUTES) {
      const matched = navVisibleScreens.find((s) => s.routePath === item.to)
      expect(matched, `Nav-visible POS screen missing for ${item.to}`).toBeDefined()
      expect(matched?.requiredPermissionKey).toBe(item.perm)
    }
  })

  it('grants 100% of STANDARD_PERMISSIONS (including all POS and Promotion runtime keys) to super_admin', () => {
    const superAdmin = DEFAULT_ROLES.find((r) => r.key === 'super_admin')
    expect(superAdmin).toBeDefined()
    expect(superAdmin?.isSystemProtected).toBe(true)

    const saSet = new Set(superAdmin?.defaultPermissionKeys || [])
    expect(saSet.size).toBe(STANDARD_PERMISSIONS.length)

    for (const key of [
      'pos.device.manage',
      'pos.terminal.access',
      'promotions.audit.view',
      'promotions.report.view',
      'promotions.pos.manual_discount',
      'promotions.pos.override_stacking',
    ]) {
      expect(saSet.has(key), `Expected super_admin to have ${key}`).toBe(true)
    }
  })

  it('exposes the collapsible Point of Sale (POS) section and all 19 primary routes in AppSidebar and CommandSearchDialog', () => {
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
      expect(source).toContain('nav.sectionPos')
      for (const item of POS_PRIMARY_ROUTES) {
        expect(source).toContain(item.to)
        expect(source).toContain(item.perm)
        expect(source).toContain(item.key)
      }
    }
  })

  it('protects /pos, /pos/sessions, and /pos/terminal/$terminalId routes with ScreenGuard', () => {
    const root = process.cwd()
    for (const relPath of [
      'src/routes/pos/index.tsx',
      'src/routes/pos/sessions.tsx',
      'src/routes/pos/terminal/$terminalId/index.tsx',
    ]) {
      const src = fs.readFileSync(path.join(root, relPath), 'utf8')
      expect(src).toContain('ScreenGuard')
    }
  })

  it('enforces server-side authorizeOperation on all RBAC mutation server modules', () => {
    const root = process.cwd()
    for (const relPath of [
      'src/modules/rbac/api/roles.server.ts',
      'src/modules/rbac/api/overrides.server.ts',
      'src/modules/rbac/api/assignments.server.ts',
      'src/modules/rbac/api/registry.server.ts',
    ]) {
      const src = fs.readFileSync(path.join(root, relPath), 'utf8')
      expect(src).toContain('authorizeOperation')
    }
  })

  it('provides English and Arabic translations for POS navigation and inline security profile actions', async () => {
    await i18n.changeLanguage('en')
    expect(i18n.t('nav.sectionPos')).toBe('Point of Sale (POS)')
    expect(i18n.t('security.userProfile.grantAction')).toBe('Grant')
    expect(i18n.t('security.userProfile.denyAction')).toBe('Deny')

    await i18n.changeLanguage('ar')
    expect(i18n.t('nav.sectionPos')).toBe('نقطة البيع (POS)')
    expect(i18n.t('security.userProfile.grantAction')).toBe('منح')
    expect(i18n.t('security.userProfile.denyAction')).toBe('منع')
  })
})
