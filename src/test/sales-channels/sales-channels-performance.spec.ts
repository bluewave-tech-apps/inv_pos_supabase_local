/**
 * Performance Benchmark Test Suite: SC-004 Bulk Publishing & SC-007 Scoped Analytics
 * Feature: 015-sales-channels-management
 *
 * SC-004: Bulk catalog operations for 500 listings complete within 5 seconds (<= 5000ms).
 * SC-007: Operational dashboards and comparative reports load within 2 seconds (<= 2000ms).
 */

import { performance } from 'node:perf_hooks'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { salesChannelListingService } from '@/modules/sales-channels/services/sales-channel-listing.service'
import { salesChannelReportsService } from '@/modules/sales-channels/services/sales-channel-reports.service'
import { salesChannelService } from '@/modules/sales-channels/services/sales-channel.service'
import type { AuthorizedEmployeeScope } from '@/modules/sales-channels/services/sales-channel-auth.service'

describe('SC-004 & SC-007: Performance & Latency Benchmarks (T062)', () => {
  const suffix = `PERF_${Date.now().toString().slice(-6)}`

  let companyId: bigint
  let branchId: bigint
  let currencyId: number
  let employeeId: bigint
  let channelId: string
  let channelTypeId: string

  const productIds: bigint[] = []
  const variantIds: bigint[] = []

  const testScope: AuthorizedEmployeeScope = {
    isCompanyWide: true,
    allowedBranchIds: [],
    allowedWarehouseIds: [],
  }

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const [branch, currency] = await Promise.all([
      prisma.branch.findFirstOrThrow({ where: { companyId, isActive: true } }),
      prisma.currency.findFirstOrThrow({ where: { isActive: true } }),
    ])
    branchId = branch.id
    currencyId = currency.id

    const chType = await prisma.salesChannelType.findFirstOrThrow({
      where: { companyId },
    })
    channelTypeId = chType.id

    const employee = await prisma.employee.create({
      data: {
        primaryBranchId: branchId,
        employeeNumber: `EMP_${suffix}`,
        firstName: 'Benchmark',
        lastName: 'Runner',
        email: `bench_${suffix}@company.test`,
        status: 'ACTIVE',
      },
    })
    employeeId = employee.id

    // Create an active sales channel for benchmarking
    const channel = await salesChannelService.createChannel({
      companyId,
      actorEmployeeId: employeeId,
      enforceRbac: false,
      data: {
        code: `CH_PERF_${suffix}`,
        name: `Performance Bench Channel ${suffix}`,
        channelTypeCode: 'E_COMMERCE',
        defaultCurrencyId: currencyId,
      },
    })
    channelId = channel.id

    // Pre-create 1 active product and 500 variants for bulk publishing benchmark
    let category = await prisma.productCategory.findFirst({
      where: { companyId, isActive: true, deletedAt: null },
    })
    if (!category) {
      category = await prisma.productCategory.create({
        data: { companyId, code: `CAT_${suffix}`, name: `Perf Category ${suffix}` },
      })
    }
    const uom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isActive: true } })

    const product = await prisma.product.create({
      data: {
        companyId,
        categoryId: category.id,
        baseUomId: uom.id,
        productCode: `PRD_PERF_${suffix}`,
        name: `Perf Benchmark Product ${suffix}`,
        primarySku: `SKU_PERF_ROOT_${suffix}`,
        hasVariants: true,
        status: 'ACTIVE',
      },
    })
    productIds.push(product.id)

    // Batch insert 500 variants
    const variantData = Array.from({ length: 500 }, (_, idx) => ({
      companyId,
      productId: product.id,
      variantCode: `VCD_${suffix}_${String(idx + 1).padStart(4, '0')}`,
      sku: `SKU_PERF_${suffix}_${String(idx + 1).padStart(4, '0')}`,
      variantName: `Variant ${idx + 1}`,
      isActive: true,
    }))

    await prisma.productVariant.createMany({
      data: variantData,
    })

    const createdVariants = await prisma.productVariant.findMany({
      where: { productId: product.id },
      select: { id: true },
      orderBy: { id: 'asc' },
    })
    for (const v of createdVariants) {
      variantIds.push(v.id)
    }

    expect(variantIds.length).toBe(500)
  }, 30000)

  afterAll(async () => {
    // Cleanup benchmark listings, variants, products, channel
    try {
      if (channelId) {
        await prisma.salesChannelListing.deleteMany({
          where: { salesChannelId: channelId },
        })
        await prisma.salesChannelInventoryAllocation.deleteMany({
          where: { salesChannelId: channelId },
        })
        await prisma.salesChannelInventoryPolicy.deleteMany({
          where: { salesChannelId: channelId },
        })
        await prisma.salesChannelOrderSettings.deleteMany({
          where: { salesChannelId: channelId },
        })
        await prisma.salesChannelSettings.deleteMany({
          where: { salesChannelId: channelId },
        })
        await prisma.salesChannel.deleteMany({
          where: { id: channelId },
        })
      }
      if (variantIds.length > 0) {
        await prisma.productVariant.deleteMany({
          where: { id: { in: variantIds } },
        })
      }
      if (productIds.length > 0) {
        await prisma.product.deleteMany({
          where: { id: { in: productIds } },
        })
      }
    } catch {
      // Best-effort cleanup
    }
  })

  it('SC-004 Benchmark: 500-item bulk publish completes in <= 5 seconds (5000ms)', async () => {
    const items = variantIds.map((vId) => ({
      productId: productIds[0].toString(),
      productVariantId: vId.toString(),
    }))

    const start = performance.now()

    const result = await salesChannelListingService.bulkTransitionListings({
      companyId,
      actorEmployeeId: employeeId,
      enforceRbac: false,
      bypassApprovalPolicy: true,
      data: {
        channelId,
        targetStatus: 'PUBLISHED',
        items,
        reason: 'Automated 500-item performance benchmark test',
      },
    })

    const elapsedMs = performance.now() - start

    // SC-004 assertion
    expect(result.totalRequested).toBe(500)
    expect(result.succeededCount).toBe(500)
    expect(result.failedCount).toBe(0)

    // Verify all 500 listings were persisted
    const countInDb = await prisma.salesChannelListing.count({
      where: { salesChannelId: channelId, listingStatus: 'PUBLISHED' },
    })
    expect(countInDb).toBe(500)

    console.log(`[PERF BENCHMARK SC-004] 500-item bulk publish took: ${elapsedMs.toFixed(2)}ms`)
    expect(elapsedMs).toBeLessThanOrEqual(5000)
  }, 15000)

  it('SC-007 Benchmark: 30-day operational analytics & reports load in <= 2 seconds (2000ms)', async () => {
    const fromDate = new Date(Date.now() - 30 * 86400000).toISOString()
    const toDate = new Date().toISOString()

    const start = performance.now()

    const [kpis, performanceReport, topProducts, profitability, syncHealth] = await Promise.all([
      salesChannelReportsService.getDashboardKPIs(companyId, {
        fromDate,
        toDate,
        salesChannelId: channelId,
        allowedScope: testScope,
      }),
      salesChannelReportsService.getChannelPerformanceReport(companyId, {
        fromDate,
        toDate,
        groupBy: 'CHANNEL',
        allowedScope: testScope,
      }),
      salesChannelReportsService.getTopProducts(companyId, {
        fromDate,
        toDate,
        salesChannelId: channelId,
        limit: 20,
        allowedScope: testScope,
      }),
      salesChannelReportsService.getProfitabilityReport(companyId, {
        fromDate,
        toDate,
        salesChannelId: channelId,
        allowedScope: testScope,
      }),
      salesChannelReportsService.getIntegrationSyncHealth(companyId, {
        salesChannelId: channelId,
      }),
    ])

    const elapsedMs = performance.now() - start

    // SC-007 assertions
    expect(kpis).toBeDefined()
    expect(performanceReport).toBeDefined()
    expect(topProducts).toBeDefined()
    expect(profitability).toBeDefined()
    expect(syncHealth).toBeDefined()

    console.log(`[PERF BENCHMARK SC-007] 30-day multi-report analytics queries took: ${elapsedMs.toFixed(2)}ms`)
    expect(elapsedMs).toBeLessThanOrEqual(2000)
  }, 10000)

  it('SC-007 Benchmark: CSV & JSON report export generation executes sub-second (<= 1000ms)', async () => {
    const fromDate = new Date(Date.now() - 30 * 86400000).toISOString()
    const toDate = new Date().toISOString()

    const start = performance.now()

    const [csvExport, jsonExport] = await Promise.all([
      salesChannelReportsService.exportReport(companyId, {
        reportType: 'SALES_SUMMARY',
        format: 'csv',
        fromDate,
        toDate,
        salesChannelId: channelId,
        allowedScope: testScope,
      }),
      salesChannelReportsService.exportReport(companyId, {
        reportType: 'PROFITABILITY',
        format: 'json',
        fromDate,
        toDate,
        salesChannelId: channelId,
        allowedScope: testScope,
      }),
    ])

    const elapsedMs = performance.now() - start

    expect(csvExport.mimeType).toBe('text/csv;charset=utf-8')
    expect(csvExport.content).toContain('Net Revenue')
    expect(jsonExport.mimeType).toBe('application/json')

    console.log(`[PERF BENCHMARK SC-007 Export] Dual export took: ${elapsedMs.toFixed(2)}ms`)
    expect(elapsedMs).toBeLessThanOrEqual(1000)
  }, 10000)
})
