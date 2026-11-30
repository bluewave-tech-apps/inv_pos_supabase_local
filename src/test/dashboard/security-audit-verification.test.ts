/**
 * Security Audit, Route Coverage, Read-Only Guarantee, RLS Force & Index Verification (T169)
 * Feature: 021-company-dashboard-api
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { DASHBOARD_ENDPOINT_GROUPS } from '../../../specs/021-company-dashboard-api/contracts/dashboard-endpoints.contract'

function walkFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...walkFiles(full))
    } else if (entry.name.endsWith('.ts')) {
      out.push(full)
    }
  }
  return out
}

describe('Phase 12 Security Audit & Structural Verification', () => {
  const routesRoot = resolve(process.cwd(), 'src/routes/api/dashboard')
  const reposRoot = resolve(process.cwd(), 'src/modules/dashboard/repositories')

  it('implements all 102 dashboard endpoints with standardized route auth/permission guards and zero service-role leaks', () => {
    const routeFiles = walkFiles(routesRoot)
    expect(routeFiles.length).toBe(102)

    const contractCount = Object.values(DASHBOARD_ENDPOINT_GROUPS).reduce(
      (sum, arr) => sum + arr.length,
      0,
    )
    expect(contractCount).toBe(102)

    for (const file of routeFiles) {
      const content = readFileSync(file, 'utf8')
      const usesWrapper =
        content.includes('createDashboardGetHandler') ||
        content.includes('createDashboardPostHandler') ||
        file.endsWith('auth.permissions.ts')

      expect(usesWrapper, `Missing dashboard auth wrapper in ${file}`).toBe(true)
      expect(content).not.toContain('SUPABASE_SERVICE_ROLE_KEY')
      expect(content).not.toContain('service_role')
    }
  })

  it('guarantees zero write mutations across all read-only dashboard repositories', () => {
    const repoFiles = walkFiles(reposRoot)
    const readOnlyRepos = repoFiles.filter(
      (f) =>
        !f.endsWith('dashboard-notifications.repository.ts') &&
        !f.endsWith('dashboard-sql-helpers.ts'),
    )
    expect(readOnlyRepos.length).toBeGreaterThanOrEqual(8)

    for (const file of readOnlyRepos) {
      const content = readFileSync(file, 'utf8')
      expect(content, `Unexpected mutation in read-only repo ${file}`).not.toMatch(
        /\.(create|update|upsert|delete|createMany|updateMany|deleteMany)\(/,
      )
      expect(content, `Unexpected DML SQL in read-only repo ${file}`).not.toMatch(
        /\b(INSERT INTO|UPDATE public\.|DELETE FROM)\b/i,
      )
    }
  })

  it('verifies ENABLE + FORCE ROW LEVEL SECURITY on app_notification_receipts and dashboard_export_jobs', async () => {
    const rows = await prisma.$queryRaw<
      Array<{
        relname: string
        relrowsecurity: boolean
        relforcerowsecurity: boolean
      }>
    >(Prisma.sql`
      SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname IN ('app_notification_receipts', 'dashboard_export_jobs')
      ORDER BY c.relname ASC
    `)

    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row.relrowsecurity, `${row.relname} ENABLE RLS`).toBe(true)
      expect(row.relforcerowsecurity, `${row.relname} FORCE RLS`).toBe(true)
    }
  })

  it('verifies all 7 Migration D dashboard performance indexes exist in PostgreSQL', async () => {
    const expectedIndexes = [
      'idx_stock_balances_avail_positive',
      'idx_ledger_cost_lookup',
      'idx_po_incoming_delivery',
      'idx_pos_reg_sessions_company_status',
      'idx_pos_emp_shifts_company_status',
      'idx_count_locks_active',
      'idx_app_notifications_broadcast',
    ]

    const rows = await prisma.$queryRaw<Array<{ indexname: string }>>(Prisma.sql`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname IN (${Prisma.join(expectedIndexes)})
    `)

    const found = new Set(rows.map((r) => r.indexname))
    for (const idx of expectedIndexes) {
      expect(found.has(idx), `Missing index ${idx}`).toBe(true)
    }
  })
})
