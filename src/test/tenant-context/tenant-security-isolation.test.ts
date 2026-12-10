import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { getPrismaForSchema } from '@/lib/db/prisma'
import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import {
  assertValidSchemaName,
  TenantSchemaError,
} from '@/lib/db/tenant-request-store.server'

describe('Tenant Security, Multi-Schema Isolation & Privilege Boundaries', () => {
  const schemaA = `tenant_iso_a_${Date.now().toString().slice(-6)}`
  const schemaB = `tenant_iso_b_${Date.now().toString().slice(-6)}`
  const tenantId = crypto.randomUUID()
  const ownerAuthId = crypto.randomUUID()
  const otherTenantId = crypto.randomUUID()
  const staffAuthId = crypto.randomUUID()

  beforeAll(async () => {
    // 1. Create two isolated PostgreSQL schemas with minimal companies table to verify PrismaPg schema isolation
    for (const [schema, code, name] of [
      [schemaA, 'ISO-A', 'Tenant A Isolated Corp'],
      [schemaB, 'ISO-B', 'Tenant B Isolated Corp'],
    ] as const) {
      await queryBluewaveCore(`CREATE SCHEMA IF NOT EXISTS "${schema}"`)
      await queryBluewaveCore(
        `CREATE TABLE IF NOT EXISTS "${schema}".companies (
           id bigserial PRIMARY KEY,
           code varchar(30) UNIQUE NOT NULL,
           legal_name varchar(200) NOT NULL,
           commercial_name varchar(200),
           tax_number varchar(100),
           registration_number varchar(100),
           country_id smallint NOT NULL DEFAULT 1,
           default_currency_id smallint NOT NULL DEFAULT 1,
           default_sales_channel_id uuid,
           parent_tenant_id uuid,
           email varchar(150),
           phone varchar(30),
           website varchar(200),
           is_active boolean NOT NULL DEFAULT true,
           created_at timestamptz NOT NULL DEFAULT now(),
           updated_at timestamptz NOT NULL DEFAULT now()
         )`,
      )
      await queryBluewaveCore(
        `INSERT INTO "${schema}".companies (code, legal_name) VALUES ($1, $2)`,
        [code, name],
      )
    }

    // 2. Create two tenants + dependent user to test reparenting trigger
    await queryBluewaveCore(
      `INSERT INTO bluewave_core.tenants (id, tenant_code, slug, company_name, legal_name, email, owner_auth_user_id, status)
       VALUES
         ($1::uuid, $2, $3, 'Tenant One', 'Tenant One', 't1@test.local', $4::uuid, 'active'),
         ($5::uuid, $6, $7, 'Tenant Two', 'Tenant Two', 't2@test.local', NULL, 'active')`,
      [
        tenantId,
        `BW-ISO1-${Date.now().toString().slice(-5)}`,
        `iso1-${Date.now()}`,
        ownerAuthId,
        otherTenantId,
        `BW-ISO2-${Date.now().toString().slice(-5)}`,
        `iso2-${Date.now()}`,
      ],
    )

    await queryBluewaveCore(
      `INSERT INTO bluewave_core.tenant_users (auth_user_id, parent_tenant_id, user_type, email, status)
       VALUES ($1::uuid, $2::uuid, 'tenant_user', 'staff.iso@test.local', 'active')`,
      [staffAuthId, tenantId],
    )
  })

  afterAll(async () => {
    await queryBluewaveCore(`DROP SCHEMA IF EXISTS "${schemaA}" CASCADE`)
    await queryBluewaveCore(`DROP SCHEMA IF EXISTS "${schemaB}" CASCADE`)
    await queryBluewaveCore(`DELETE FROM bluewave_core.tenant_users WHERE auth_user_id IN ($1::uuid, $2::uuid)`, [
      staffAuthId,
      ownerAuthId,
    ])
    await queryBluewaveCore(`DELETE FROM bluewave_core.tenants WHERE id IN ($1::uuid, $2::uuid)`, [
      tenantId,
      otherTenantId,
    ])
  })

  it('isolates Prisma queries cleanly between dedicated Tenant A and Tenant B schemas', async () => {
    const prismaA = getPrismaForSchema(schemaA)
    const prismaB = getPrismaForSchema(schemaB)

    const rowsA = await prismaA.company.findMany()
    const rowsB = await prismaB.company.findMany()

    expect(rowsA.map((r) => r.code)).toEqual(['ISO-A'])
    expect(rowsB.map((r) => r.code)).toEqual(['ISO-B'])
  })

  it('rejects invalid or SQL-injection schema names via assertValidSchemaName', () => {
    expect(() => assertValidSchemaName('public')).not.toThrow()
    expect(() => assertValidSchemaName('tenant_acme_01')).not.toThrow()
    expect(() => assertValidSchemaName('bluewave_core')).toThrow(TenantSchemaError)
    expect(() => assertValidSchemaName('tenant_x; DROP SCHEMA public')).toThrow(TenantSchemaError)
    expect(() => assertValidSchemaName('')).toThrow(TenantSchemaError)
    expect(() => assertValidSchemaName(null)).toThrow(TenantSchemaError)
  })

  it('blocks dependent users from modifying their parent_tenant_id via DB trigger', async () => {
    let errorCaught: unknown = null
    try {
      await queryBluewaveCore('BEGIN')
      await queryBluewaveCore('SET LOCAL ROLE authenticated')
      await queryBluewaveCore(
        `UPDATE bluewave_core.tenant_users SET parent_tenant_id = $1::uuid WHERE auth_user_id = $2::uuid`,
        [otherTenantId, staffAuthId],
      )
      await queryBluewaveCore('COMMIT')
    } catch (err) {
      await queryBluewaveCore('ROLLBACK')
      errorCaught = err
    }

    expect(errorCaught).not.toBeNull()
  })

  it('blocks anon and authenticated roles from executing privileged resolver RPC directly', async () => {
    const privRes = await queryBluewaveCore<{
      anon_exec: boolean
      auth_exec: boolean
      sr_exec: boolean
    }>(
      `SELECT
         has_function_privilege('anon', 'bluewave_core.resolve_user_tenant_context_raw(uuid, text)', 'EXECUTE') AS anon_exec,
         has_function_privilege('authenticated', 'bluewave_core.resolve_user_tenant_context_raw(uuid, text)', 'EXECUTE') AS auth_exec,
         has_function_privilege('service_role', 'bluewave_core.resolve_user_tenant_context_raw(uuid, text)', 'EXECUTE') AS sr_exec`,
    )
    expect(privRes.rows[0].anon_exec).toBe(false)
    expect(privRes.rows[0].auth_exec).toBe(false)
    expect(privRes.rows[0].sr_exec).toBe(true)
  })

  it('ensures service-role admin client and secrets are never imported by client components', () => {
    const clientFilesToCheck: string[] = []
    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          if (entry.name !== 'api' && entry.name !== 'services' && entry.name !== 'test' && entry.name !== 'tests') {
            walk(full)
          }
        } else if (entry.name.endsWith('.tsx') || (entry.name.endsWith('.ts') && !entry.name.endsWith('.server.ts'))) {
          clientFilesToCheck.push(full)
        }
      }
    }
    walk(path.resolve('src/modules/tenant-context'))
    walk(path.resolve('src/routes/tenant'))
    walk(path.resolve('src/routes/platform'))
    walk(path.resolve('src/routes/settings'))

    for (const file of clientFilesToCheck) {
      const src = fs.readFileSync(file, 'utf8')
      expect(src, `${file} must not import supabase/admin`).not.toContain('@/lib/supabase/admin')
      expect(src, `${file} must not reference SUPABASE_SERVICE_ROLE_KEY`).not.toContain('SUPABASE_SERVICE_ROLE_KEY')
    }
  })
})
