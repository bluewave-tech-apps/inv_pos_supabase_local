import { describe, it, expect } from 'vitest'

interface NavItem {
  id: string
  label: string
  requiredPermission?: string
  requiredModule?: string
  children?: NavItem[]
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
})

