/**
 * Audited Dashboard Export Engine Tests (US10 - CSV BOM/Formula Sanitization,
 * ExcelJS XLSX, 422 UNSUPPORTED_FORMAT PDF, RBAC Redaction, Async Job & Audit)
 * Feature: 021-company-dashboard-api (T140)
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import ExcelJS from 'exceljs'
import { prisma } from '@/lib/db/prisma'
import {
  createPersonaEmployee,
  invokeDashboardRoute,
  setupDashboardTestUniverse,
  type DashboardTestUniverse,
  type PersonaAccount,
} from './helpers/dashboard-test-fixtures'

const { tokenUserMap } = vi.hoisted(() => ({
  tokenUserMap: new Map<string, { id: string; email: string }>(),
}))

vi.mock('@/modules/auth/services/auth-session.server', async () => {
  const actual = await vi.importActual<
    typeof import('@/modules/auth/services/auth-session.server')
  >('@/modules/auth/services/auth-session.server')
  return {
    ...actual,
    resolveAuthenticatedUser: vi.fn(async (explicitToken?: string) => {
      if (!explicitToken) return null
      const u = tokenUserMap.get(explicitToken)
      return u ? ({ id: u.id, email: u.email } as any) : null
    }),
  }
})

import * as exportPostRoute from '@/routes/api/dashboard/export/index'
import * as exportStatusRoute from '@/routes/api/dashboard/export/$exportId.status'
import * as exportDownloadRoute from '@/routes/api/dashboard/export/$exportId.download'

describe('US10: Audited Dashboard Export Engine', () => {
  let u: DashboardTestUniverse | undefined
  let exporterNoValuation: PersonaAccount | undefined
  let createdProductId: bigint | null = null
  let createdItemId: bigint | null = null

  beforeAll(async () => {
    const uniq = randomUUID().slice(0, 8)
    u = await setupDashboardTestUniverse(`exp-${uniq}`)
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)

    exporterNoValuation = await createPersonaEmployee({
      companyId: u.companyId,
      branchId: u.branchAId,
      email: `expnv-${uniq}@test.local`,
      employeeNumber: `EMP-EXP-${uniq}`,
      firstName: 'Export',
      lastName: 'NoVal',
      scopeType: 'COMPANY',
    })
    tokenUserMap.set(exporterNoValuation.token, {
      id: exporterNoValuation.authUserId,
      email: exporterNoValuation.email,
    })

    const perms = await prisma.permission.findMany({
      where: {
        key: {
          in: [
            'dashboard.view',
            'dashboard.export',
            'dashboard.inventory.view',
            'dashboard.inventory.balances.view',
          ],
        },
      },
    })
    for (const p of perms) {
      await prisma.userPermissionOverride.create({
        data: {
          employeeId: exporterNoValuation.employeeId,
          permissionId: p.id,
          effect: 'GRANT',
          scopeType: 'COMPANY',
          status: 'ACTIVE',
          reason: 'Export without valuation test persona',
          createdById: u.personas.companyAdmin.employeeId,
        },
      })
    }

    const uomId = (await prisma.unitOfMeasure.findFirstOrThrow({ orderBy: { id: 'asc' } })).id
    const categoryId = (
      await prisma.productCategory.findFirstOrThrow({
        where: { companyId: u.companyId },
        orderBy: { id: 'asc' },
      })
    ).id

    // Include dangerous CSV formula injection payload in product name
    const prod = await prisma.product.create({
      data: {
        companyId: u.companyId,
        productCode: `PRD-EXP-${uniq}`,
        name: '=SUM(1+1)*CMD("calc")',
        categoryId,
        baseUomId: uomId,
        primarySku: `SKU-EXP-${uniq}`,
        status: 'ACTIVE',
      },
    })
    createdProductId = prod.id

    const variant = await prisma.productVariant.create({
      data: {
        companyId: u.companyId,
        productId: prod.id,
        variantCode: `VC-EXP-${uniq}`,
        sku: `SKU-EXP-${uniq}`,
        variantName: 'Default',
        isActive: true,
      },
    })

    const item = await prisma.inventoryItem.create({
      data: {
        companyId: u.companyId,
        productVariantId: variant.id,
        inventoryCode: `INV-EXP-${uniq}`,
        stockUomId: uomId,
        status: 'ACTIVE',
      },
    })
    createdItemId = item.id

    await prisma.stockBalance.create({
      data: {
        companyId: u.companyId,
        warehouseId: u.warehouseA1Id,
        inventoryItemId: item.id,
        stockStatus: 'AVAILABLE',
        quantityOnHand: 25,
      },
    })
  })

  afterAll(async () => {
    await prisma.$transaction(async (tx) => {
      if (u && exporterNoValuation) {
        await tx.securityAuditLog.deleteMany({
          where: {
            targetEntityType: 'DASHBOARD_EXPORT',
            actorEmployeeId: {
              in: [u.personas.companyAdmin.employeeId, exporterNoValuation.employeeId],
            },
          },
        })
      }
      if (u) {
        await tx.dashboardExportJob.deleteMany({ where: { companyId: u.companyId } })
      }
      if (createdItemId) {
        await tx.stockBalance.deleteMany({ where: { inventoryItemId: createdItemId } })
        await tx.inventoryItem.deleteMany({ where: { id: createdItemId } })
      }
      if (createdProductId) {
        await tx.productVariant.deleteMany({ where: { productId: createdProductId } })
        await tx.product.deleteMany({ where: { id: createdProductId } })
      }
      if (exporterNoValuation) {
        await tx.userPermissionOverride.deleteMany({
          where: { employeeId: exporterNoValuation.employeeId },
        })
        await tx.employee.deleteMany({
          where: { id: exporterNoValuation.employeeId },
        })
        await tx.$executeRawUnsafe(
          `DELETE FROM auth.users WHERE id = $1::uuid`,
          exporterNoValuation.authUserId,
        )
      }
    })
    if (u) await u.cleanup()
  })

  it('exports synchronous CSV with UTF-8 BOM, RFC-4180 escaping, and formula injection sanitization', async () => {
    const res = await invokeDashboardRoute(
      exportPostRoute,
      'POST',
      '/api/dashboard/export',
      {
        token: u!.personas.companyAdmin.token,
        body: {
          dataset: 'inventory_balances',
          format: 'csv',
        },
      },
    )

    expect(res.status).toBe(200)
    expect(res.response.headers.get('content-type')).toContain('text/csv')
    expect(res.response.headers.get('content-disposition')).toContain(
      'attachment; filename="inventory_balances-',
    )

    const bytes = new Uint8Array(await res.response.arrayBuffer())
    expect(bytes[0]).toBe(0xef)
    expect(bytes[1]).toBe(0xbb)
    expect(bytes[2]).toBe(0xbf)
    const text = new TextDecoder('utf-8').decode(bytes)
    expect(text).toContain('Unit Cost')
    expect(text).toContain('Total Valuation')
    expect(text).toContain(`"'=SUM(1+1)*CMD(""calc"")"`)
  })

  it('exports valid ExcelJS .xlsx workbook with metadata header block', async () => {
    const res = await invokeDashboardRoute(
      exportPostRoute,
      'POST',
      '/api/dashboard/export',
      {
        token: u!.personas.companyAdmin.token,
        body: {
          dataset: 'inventory_balances',
          format: 'xlsx',
        },
      },
    )

    expect(res.status).toBe(200)
    expect(res.response.headers.get('content-type')).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )

    const buf = Buffer.from(await res.response.arrayBuffer())
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(buf as any)
    expect(wb.worksheets.length).toBeGreaterThanOrEqual(1)

    const sheet = wb.worksheets[0]
    expect(sheet.getRow(1).getCell(1).value).toBe('Report')
    expect(sheet.getRow(2).getCell(2).value).toBe('inventory_balances')
    expect(sheet.getRow(4).getCell(1).value).toBe('Base Currency')
  })

  it('returns 422 UNSUPPORTED_FORMAT for PDF export', async () => {
    const res = await invokeDashboardRoute(
      exportPostRoute,
      'POST',
      '/api/dashboard/export',
      {
        token: u!.personas.companyAdmin.token,
        body: {
          dataset: 'inventory_balances',
          format: 'pdf',
        },
      },
    )

    expect(res.status).toBe(422)
    expect(res.json.error.code).toBe('UNSUPPORTED_FORMAT')
  })

  it('strips sensitive columns (Unit Cost / Valuation) for non-valuation exporter even if explicitly requested', async () => {
    const res = await invokeDashboardRoute(
      exportPostRoute,
      'POST',
      '/api/dashboard/export',
      {
        token: exporterNoValuation!.token,
        body: {
          dataset: 'inventory_balances',
          format: 'csv',
          columns: ['sku', 'product_name', 'unit_cost', 'total_valuation'],
        },
      },
    )

    expect(res.status).toBe(200)
    const text = await res.response.text()
    expect(text).toContain('SKU')
    expect(text).toContain('Product Name')
    expect(text).not.toContain('Unit Cost')
    expect(text).not.toContain('Total Valuation')
  })

  it('supports async export jobs with owner-only status/download and immutable security audit logging', async () => {
    const queued = await invokeDashboardRoute(
      exportPostRoute,
      'POST',
      '/api/dashboard/export',
      {
        token: u!.personas.companyAdmin.token,
        body: {
          dataset: 'inventory_balances',
          format: 'csv',
          forceAsync: true,
        },
      },
    )

    expect(queued.status).toBe(202)
    const jobId = queued.json.data.jobId as string
    expect(jobId).toMatch(/^[0-9a-f-]{36}$/)

    const statusOwner = await invokeDashboardRoute(
      exportStatusRoute,
      'GET',
      `/api/dashboard/export/${jobId}/status`,
      {
        token: u!.personas.companyAdmin.token,
        params: { exportId: jobId },
      },
    )
    expect(statusOwner.status).toBe(200)
    expect(statusOwner.json.data.status).toBe('COMPLETED')

    const statusOther = await invokeDashboardRoute(
      exportStatusRoute,
      'GET',
      `/api/dashboard/export/${jobId}/status`,
      {
        token: exporterNoValuation!.token,
        params: { exportId: jobId },
      },
    )
    expect(statusOther.status).toBe(403)

    const downloadOther = await invokeDashboardRoute(
      exportDownloadRoute,
      'GET',
      `/api/dashboard/export/${jobId}/download`,
      {
        token: exporterNoValuation!.token,
        params: { exportId: jobId },
      },
    )
    expect(downloadOther.status).toBe(403)

    const downloadOwner = await invokeDashboardRoute(
      exportDownloadRoute,
      'GET',
      `/api/dashboard/export/${jobId}/download`,
      {
        token: u!.personas.companyAdmin.token,
        params: { exportId: jobId },
      },
    )
    expect(downloadOwner.status).toBe(200)
    const dlBytes = new Uint8Array(await downloadOwner.response.arrayBuffer())
    expect(dlBytes[0]).toBe(0xef)
    expect(dlBytes[1]).toBe(0xbb)
    expect(dlBytes[2]).toBe(0xbf)
    const downloadedCsv = new TextDecoder('utf-8').decode(dlBytes)
    expect(downloadedCsv).toContain('Product Name')

    const auditRows = await prisma.securityAuditLog.findMany({
      where: {
        targetEntityType: 'DASHBOARD_EXPORT',
        targetEntityId: jobId,
      },
      orderBy: { createdAt: 'asc' },
    })
    const eventTypes = auditRows.map((a) => a.eventType)
    expect(eventTypes).toContain('DASHBOARD_EXPORT_REQUESTED')
    expect(eventTypes).toContain('DASHBOARD_EXPORT_DOWNLOADED')
  })
})
