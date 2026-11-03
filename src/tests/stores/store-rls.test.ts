import { describe, it, expect } from 'vitest'
import { prisma } from '@/lib/db/prisma'

describe('Row-Level Security (RLS) Policy Verification (T046)', () => {
  it('should confirm row level security is enabled on stores table', async () => {
    const result: any[] = await prisma.$queryRaw`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public' 
        AND tablename = 'stores';
    `

    expect(result.length).toBe(1)
    expect(result[0].rowsecurity).toBe(true)
  })

  it('should confirm row level security is enabled on store_warehouses table', async () => {
    const result: any[] = await prisma.$queryRaw`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public' 
        AND tablename = 'store_warehouses';
    `

    expect(result.length).toBe(1)
    expect(result[0].rowsecurity).toBe(true)
  })

  it('should confirm row level security is enabled on warehouse_service_branches table', async () => {
    const result: any[] = await prisma.$queryRaw`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public' 
        AND tablename = 'warehouse_service_branches';
    `

    expect(result.length).toBe(1)
    expect(result[0].rowsecurity).toBe(true)
  })

  it('should verify registered RLS policies for stores', async () => {
    const policies: any[] = await prisma.$queryRaw`
      SELECT policyname::text, permissive::text, cmd::text 
      FROM pg_policies 
      WHERE schemaname = 'public' 
        AND tablename = 'stores';
    `

    const policyNames = policies.map((p) => p.policyname)
    expect(policyNames).toContain('stores_service_role_all')
    expect(policyNames).toContain('stores_select_scoped')
    expect(policyNames).toContain('stores_insert_scoped')
    expect(policyNames).toContain('stores_update_scoped')
  })

  it('should verify registered RLS policies for store_warehouses', async () => {
    const policies: any[] = await prisma.$queryRaw`
      SELECT policyname::text, permissive::text, cmd::text 
      FROM pg_policies 
      WHERE schemaname = 'public' 
        AND tablename = 'store_warehouses';
    `

    const policyNames = policies.map((p) => p.policyname)
    expect(policyNames).toContain('store_warehouses_service_role_all')
    expect(policyNames).toContain('store_warehouses_select_scoped')
    expect(policyNames).toContain('store_warehouses_modify_scoped')
  })

  it('should verify registered RLS policies for warehouse_service_branches', async () => {
    const policies: any[] = await prisma.$queryRaw`
      SELECT policyname::text, permissive::text, cmd::text 
      FROM pg_policies 
      WHERE schemaname = 'public' 
        AND tablename = 'warehouse_service_branches';
    `

    const policyNames = policies.map((p) => p.policyname)
    expect(policyNames).toContain('wsb_service_role_all')
    expect(policyNames).toContain('wsb_select_scoped')
    expect(policyNames).toContain('wsb_modify_scoped')
  })
})
