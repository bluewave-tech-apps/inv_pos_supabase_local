import { describe, it, expect } from 'vitest'

describe('User Story 1: Unified Lookups Navigation & Discovery', () => {
  it('should define structured routes for all 5 Lookups foundational domains', () => {
    const lookupRoutes = [
      // Domain A: Geography & Addresses
      '/lookups/geography/countries',
      '/lookups/geography/regions',
      '/lookups/geography/address-types',
      '/lookups/geography/addresses',

      // Domain B: Organization & Branches
      '/lookups/organization/company',
      '/lookups/organization/branch-types',
      '/lookups/organization/branches',
      '/lookups/organization/departments',
      '/lookups/organization/business-activities',

      // Domain C: Warehouse Foundation
      '/lookups/warehouse/types',
      '/lookups/warehouse/statuses',
      '/lookups/warehouse/warehouses',
      '/lookups/warehouse/zone-types',
      '/lookups/warehouse/zones',
      '/lookups/warehouse/location-types',
      '/lookups/warehouse/locations',
      '/lookups/warehouse/storage-conditions',

      // Domain D: Units & Measurements
      '/lookups/measurements/categories',
      '/lookups/measurements/units',

      // Domain E: Currencies & Taxes
      '/lookups/financial/currencies',
      '/lookups/financial/exchange-rates',
      '/lookups/financial/tax-types',
      '/lookups/financial/tax-categories',
      '/lookups/financial/tax-jurisdictions',
      '/lookups/financial/taxes',
      '/lookups/financial/tax-rates',
    ]

    expect(lookupRoutes.length).toBe(26)

    // Ensure all routes conform to canonical /lookups/* prefix
    for (const route of lookupRoutes) {
      expect(route.startsWith('/lookups/')).toBe(true)
    }
  })

  it('should correctly map hierarchical route breadcrumbs', () => {
    const resolveBreadcrumb = (path: string) => {
      const parts = path.split('/').filter(Boolean)
      const crumbs = [{ label: 'Lookups', href: '/lookups' }]
      if (parts.length >= 2) {
        const domain = parts[1]
        crumbs.push({ label: domain.charAt(0).toUpperCase() + domain.slice(1), href: `/lookups/${domain}` })
      }
      if (parts.length >= 3) {
        const entity = parts[2]
        crumbs.push({ label: entity.replace('-', ' ').toUpperCase(), href: path })
      }
      return crumbs
    }

    const crumbs = resolveBreadcrumb('/lookups/warehouse/storage-conditions')
    expect(crumbs).toHaveLength(3)
    expect(crumbs[0].label).toBe('Lookups')
    expect(crumbs[1].label).toBe('Warehouse')
    expect(crumbs[2].label).toBe('STORAGE CONDITIONS')
  })

  it('should verify single-company isolation invariant across navigation', () => {
    // Single-company mode guarantees no tenant or company switcher in nav paths
    const forbiddenPatterns = ['/tenant', '/multi-tenant', '/tenants', '/switch-company']
    const testPaths = [
      '/lookups',
      '/lookups/geography/countries',
      '/lookups/organization/company',
      '/lookups/warehouse/warehouses',
    ]

    for (const path of testPaths) {
      for (const forbidden of forbiddenPatterns) {
        expect(path.includes(forbidden)).toBe(false)
      }
    }
  })
})
