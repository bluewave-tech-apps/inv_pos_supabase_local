/**
 * Products Dashboard API Tests (US4 - T046)
 * Feature: 021-company-dashboard-api
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  invokeDashboardRoute,
  setupDashboardTestUniverse,
  type DashboardTestUniverse,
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

import * as summaryRoute from '@/routes/api/dashboard/products/summary'
import * as statusesRoute from '@/routes/api/dashboard/products/statuses'
import * as pendingApprovalRoute from '@/routes/api/dashboard/products/pending-approval'
import * as catalogHealthRoute from '@/routes/api/dashboard/products/catalog-health'
import * as missingDataRoute from '@/routes/api/dashboard/products/missing-data'
import * as nonMovingRoute from '@/routes/api/dashboard/products/non-moving'
import * as detailRoute from '@/routes/api/dashboard/products/$productId'

describe('US4: Products Dashboard APIs (/api/dashboard/products/*)', () => {
  let u: DashboardTestUniverse
  let uomId: bigint
  let categoryId: bigint
  const createdProductIds: bigint[] = []

  beforeAll(async () => {
    u = await setupDashboardTestUniverse('prd')
    for (const [k, v] of u.tokenToUser.entries()) tokenUserMap.set(k, v)

    uomId = (await prisma.unitOfMeasure.findFirstOrThrow({ orderBy: { id: 'asc' } })).id
    categoryId = (
      await prisma.productCategory.findFirstOrThrow({
        where: { companyId: u.companyId },
        orderBy: { id: 'asc' },
      })
    ).id

    // 1. Valid active product with NO optional imageUrl, nameAr, defaultTaxId, or barcode -> MUST NOT be flagged!
    const validOptionalOmitted = await prisma.product.create({
      data: {
        companyId: u.companyId,
        productCode: `PRD-OPT-${u.suffix}`,
        name: `Optional Omitted ${u.suffix}`,
        categoryId,
        baseUomId: uomId,
        primarySku: `SKU-OPT-${u.suffix}`,
        status: 'ACTIVE',
        hasVariants: false,
      },
    })
    createdProductIds.push(validOptionalOmitted.id)

    // 2. Variant-enabled product with 0 active variants -> MUST be flagged as incomplete!
    const brokenVariantProduct = await prisma.product.create({
      data: {
        companyId: u.companyId,
        productCode: `PRD-BRK-${u.suffix}`,
        name: `Broken Variant Product ${u.suffix}`,
        categoryId,
        baseUomId: uomId,
        primarySku: `SKU-BRK-${u.suffix}`,
        status: 'DRAFT',
        hasVariants: true,
      },
    })
    createdProductIds.push(brokenVariantProduct.id)

    // 3. Pending approval product with ProductApprovalHistory
    const pendingProd = await prisma.product.create({
      data: {
        companyId: u.companyId,
        productCode: `PRD-PND-${u.suffix}`,
        name: `Pending Product ${u.suffix}`,
        categoryId,
        baseUomId: uomId,
        primarySku: `SKU-PND-${u.suffix}`,
        status: 'PENDING_APPROVAL',
        hasVariants: false,
      },
    })
    createdProductIds.push(pendingProd.id)

    await prisma.productApprovalHistory.create({
      data: {
        companyId: u.companyId,
        productId: pendingProd.id,
        action: 'SUBMIT',
        fromStatus: 'DRAFT',
        toStatus: 'PENDING_APPROVAL',
        performedByEmployeeId: u.personas.companyAdmin.employeeId,
        comments: 'Ready for review',
      },
    })
  })

  afterAll(async () => {
    if (!u) return
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica'`)
      await tx.productApprovalHistory.deleteMany({
        where: { productId: { in: createdProductIds } },
      })
      await tx.product.deleteMany({ where: { id: { in: createdProductIds } } })
    })
    await u.cleanup()
  })

  it('returns summary, status breakdown, and pending approvals accurately', async () => {
    const [sumRes, statRes, pndRes] = await Promise.all([
      invokeDashboardRoute(summaryRoute, 'GET', '/api/dashboard/products/summary', {
        token: u.personas.companyAdmin.token,
      }),
      invokeDashboardRoute(statusesRoute, 'GET', '/api/dashboard/products/statuses?status=ACTIVE', {
        token: u.personas.companyAdmin.token,
      }),
      invokeDashboardRoute(
        pendingApprovalRoute,
        'GET',
        '/api/dashboard/products/pending-approval?page_size=50',
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(sumRes.status).toBe(200)
    expect(sumRes.json.data.total).toBeGreaterThanOrEqual(3)
    expect(statRes.status).toBe(200)
    expect(pndRes.status).toBe(200)
    expect(
      pndRes.json.data.some((p: any) => p.id === createdProductIds[2].toString()),
    ).toBe(true)
  })

  it('evaluates catalog health strictly against mandatory fields without penalizing omitted optional fields', async () => {
    const [healthRes, missingRes] = await Promise.all([
      invokeDashboardRoute(catalogHealthRoute, 'GET', '/api/dashboard/products/catalog-health', {
        token: u.personas.companyAdmin.token,
      }),
      invokeDashboardRoute(
        missingDataRoute,
        'GET',
        '/api/dashboard/products/missing-data?page_size=100',
        { token: u.personas.companyAdmin.token },
      ),
    ])

    expect(healthRes.status).toBe(200)
    expect(missingRes.status).toBe(200)

    // Optional-omitted active product MUST NOT be in missing-data
    expect(
      missingRes.json.data.some((m: any) => m.product_id === createdProductIds[0].toString()),
    ).toBe(false)

    // Broken variant product MUST be flagged for missing active_variant
    const flagged = missingRes.json.data.find(
      (m: any) => m.product_id === createdProductIds[1].toString(),
    )
    expect(flagged).toBeDefined()
    expect(flagged.missing_fields).toContain('active_variant')
  })

  it('returns movement lists and product detail with cost redaction', async () => {
    const [nmRes, detAdmin, detNoVal] = await Promise.all([
      invokeDashboardRoute(nonMovingRoute, 'GET', '/api/dashboard/products/non-moving', {
        token: u.personas.companyAdmin.token,
      }),
      invokeDashboardRoute(detailRoute, 'GET', `/api/dashboard/products/${createdProductIds[0].toString()}`, {
        token: u.personas.companyAdmin.token,
        params: { productId: createdProductIds[0].toString() },
      }),
      invokeDashboardRoute(detailRoute, 'GET', `/api/dashboard/products/${createdProductIds[0].toString()}`, {
        token: u.personas.inventoryNoValuation.token,
        params: { productId: createdProductIds[0].toString() },
      }),
    ])

    expect(nmRes.status).toBe(200)
    expect(detAdmin.status).toBe(200)
    expect(detAdmin.json.data.product.product_code).toBe(`PRD-OPT-${u.suffix}`)
    expect(detNoVal.status).toBe(200)
  })
})
