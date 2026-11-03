import { describe, it, expect } from 'vitest'

interface NavItem {
  id: string
  label: string
  requiredPermission?: string
  requiredModule?: string
  children?: NavItem[]
}

interface SecuritySubItem {
  to: string
  labelKey: string
  requiredPermission: string
}

const standardSecuritySubItems: SecuritySubItem[] = [
  { to: '/settings/security', labelKey: 'nav.security', requiredPermission: 'security.overview.view' },
  { to: '/settings/security/role-matrix', labelKey: 'nav.roleMatrix', requiredPermission: 'security.matrix.view' },
  { to: '/settings/security/roles', labelKey: 'nav.roles', requiredPermission: 'security.roles.view' },
  { to: '/settings/security/permissions', labelKey: 'nav.permissions', requiredPermission: 'security.permissions.view' },
  { to: '/settings/security/assignments', labelKey: 'nav.assignments', requiredPermission: 'security.assignments.view' },
  { to: '/settings/security/overrides', labelKey: 'nav.overrides', requiredPermission: 'security.overrides.view' },
  { to: '/settings/security/approval-policies', labelKey: 'nav.approvalPolicies', requiredPermission: 'security.approval_policies.view' },
  { to: '/settings/security/audit-logs', labelKey: 'nav.auditLogs', requiredPermission: 'security.audit_logs.view' },
  { to: '/settings/security/modules', labelKey: 'nav.modules', requiredPermission: 'security.modules.view' },
  { to: '/settings/security/screens', labelKey: 'nav.screens', requiredPermission: 'security.screens.view' },
]

function filterSecuritySubItems(
  items: SecuritySubItem[],
  userRoles: string[],
  effectivePermissions: string[]
): SecuritySubItem[] {
  const isSuperAdmin =
    userRoles.includes('super_admin') ||
    effectivePermissions.includes('*') ||
    effectivePermissions.includes('system.super_admin')

  if (isSuperAdmin) {
    return items
  }

  return items.filter((item) => effectivePermissions.includes(item.requiredPermission))
}

function filterNavigationForUser(
  items: NavItem[],
  effectivePermissions: string[]
): NavItem[] {
  const isSuperAdmin =
    effectivePermissions.includes('*') ||
    effectivePermissions.includes('system.super_admin')

  return items
    .filter((item) => {
      if (isSuperAdmin) return true

      // If item requires a specific module
      if (item.requiredModule) {
        const hasModuleAccess = effectivePermissions.some((p) =>
          p.startsWith(`${item.requiredModule}.`)
        )
        if (!hasModuleAccess) return false
      }

      // If item requires a specific permission
      if (item.requiredPermission) {
        if (!effectivePermissions.includes(item.requiredPermission)) {
          return false
        }
      }

      return true
    })
    .map((item) => {
      if (item.children) {
        return {
          ...item,
          children: filterNavigationForUser(item.children, effectivePermissions),
        }
      }
      return item
    })
}

describe('Dynamic Navigation Filtering & Authorization UX (User Story 10)', () => {
  const sampleNav: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
    },
    {
      id: 'inventory',
      label: 'Inventory',
      requiredModule: 'inventory',
      children: [
        {
          id: 'products',
          label: 'Products',
          requiredPermission: 'inventory.products.view',
        },
        {
          id: 'stock_transfers',
          label: 'Stock Transfers',
          requiredPermission: 'inventory.stock.transfer',
        },
      ],
    },
    {
      id: 'purchasing',
      label: 'Purchasing',
      requiredModule: 'purchasing',
      children: [
        {
          id: 'purchase_orders',
          label: 'Purchase Orders',
          requiredPermission: 'purchasing.orders.view',
        },
      ],
    },
    {
      id: 'security',
      label: 'Security & Access',
      requiredModule: 'security',
      requiredPermission: 'security.roles.view',
    },
  ]

  it('filters navigation dynamically for an Inventory Clerk (only inventory visible)', () => {
    const clerkPermissions = ['inventory.products.view']
    const filtered = filterNavigationForUser(sampleNav, clerkPermissions)

    const ids = filtered.map((n) => n.id)
    expect(ids).toContain('dashboard')
    expect(ids).toContain('inventory')
    expect(ids).not.toContain('purchasing')
    expect(ids).not.toContain('security')

    // Check children
    const inventoryItem = filtered.find((n) => n.id === 'inventory')!
    expect(inventoryItem.children?.map((c) => c.id)).toContain('products')
    expect(inventoryItem.children?.map((c) => c.id)).not.toContain('stock_transfers')
  })

  it('allows access to all navigation sections for Super Admin wildcard (*)', () => {
    const adminPermissions = ['*']
    const filtered = filterNavigationForUser(sampleNav, adminPermissions)

    expect(filtered.length).toBe(sampleNav.length)
    const inventoryItem = filtered.find((n) => n.id === 'inventory')!
    expect(inventoryItem.children?.length).toBe(2)
  })

  it('hides all protected navigation items for unprivileged or unassigned users', () => {
    const emptyPermissions: string[] = []
    const filtered = filterNavigationForUser(sampleNav, emptyPermissions)

    expect(filtered.length).toBe(1)
    expect(filtered[0].id).toBe('dashboard')
  })

  describe('Settings & Security Collapsible Sidenav Filter', () => {
    it('grants Super Admin full visibility to all 10 security sub-items', () => {
      const allowed = filterSecuritySubItems(standardSecuritySubItems, ['super_admin'], [])
      expect(allowed.length).toBe(10)
      expect(allowed.map((i) => i.to)).toEqual([
        '/settings/security',
        '/settings/security/role-matrix',
        '/settings/security/roles',
        '/settings/security/permissions',
        '/settings/security/assignments',
        '/settings/security/overrides',
        '/settings/security/approval-policies',
        '/settings/security/audit-logs',
        '/settings/security/modules',
        '/settings/security/screens',
      ])
    })

    it('filters selectively for Compliance Auditor (only audit logs and overview)', () => {
      const allowed = filterSecuritySubItems(
        standardSecuritySubItems,
        ['compliance_auditor'],
        ['security.overview.view', 'security.audit_logs.view']
      )
      expect(allowed.length).toBe(2)
      expect(allowed.map((i) => i.to)).toContain('/settings/security')
      expect(allowed.map((i) => i.to)).toContain('/settings/security/audit-logs')
      expect(allowed.map((i) => i.to)).not.toContain('/settings/security/role-matrix')
      expect(allowed.map((i) => i.to)).not.toContain('/settings/security/roles')
    })

    it('completely hides all security sub-items for Cashier with zero security permissions', () => {
      const allowed = filterSecuritySubItems(
        standardSecuritySubItems,
        ['cashier'],
        ['pos.sale.create', 'products.product.view']
      )
      expect(allowed.length).toBe(0)
    })
  })
})
