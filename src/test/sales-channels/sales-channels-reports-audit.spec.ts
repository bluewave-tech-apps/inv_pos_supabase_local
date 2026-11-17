/**
 * Reports, Scoped KPI Aggregation, Profitability & Audit Logs Test Suite (T055)
 * Feature: 015-sales-channels-management
 */

import { Decimal } from 'decimal.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { salesChannelReportsService } from '@/modules/sales-channels/services/sales-channel-reports.service'
import { salesChannelAuditService } from '@/modules/sales-channels/services/sales-channel-audit.service'
import type { AuthorizedEmployeeScope } from '@/modules/sales-channels/services/sales-channel-auth.service'

describe('US6: Omnichannel Scoped Reports, BI Analytics & Audit Trail (T055)', () => {
  const suffix = `RPT_${Date.now().toString().slice(-6)}`

  let companyId: bigint
  let branchAId: bigint
  let branchBId: bigint
  let whAId: bigint
  let whBId: bigint
  let currencyId: number
  let testChannelId: string
  let channelTypeId: string

  let customerId: bigint
  let employeeId: bigint
  let inventoryItemId: bigint

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const currency = await prisma.currency.findFirstOrThrow({ where: { isActive: true } })
    currencyId = currency.id

    const whA = await prisma.warehouse.findFirstOrThrow({
      where: {
        branch: { companyId },
        warehouseStatus: { code: 'ACTIVE' },
        warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
      },
    })
    whAId = whA.id
    branchAId = whA.branchId

    const whB = await prisma.warehouse.findFirstOrThrow({
      where: {
        branch: { companyId },
        id: { not: whAId },
        warehouseCode: { not: 'WH-TRANSIT-VIRTUAL' },
      },
    })
    whBId = whB.id
    branchBId = whB.branchId

    const chType = await prisma.salesChannelType.findFirstOrThrow({
      where: { companyId },
    })
    channelTypeId = chType.id

    // Create channel
    const ch = await prisma.salesChannel.create({
      data: {
        companyId,
        channelTypeId,
        code: `RPT_CH_${suffix}`,
        name: `Reports Test Channel ${suffix}`,
        status: 'ACTIVE',
        defaultCurrencyId: currencyId,
      },
    })
    testChannelId = ch.id

    // Find or create customer & employee
    let cust = await prisma.customer.findFirst({ where: { companyId } })
    if (!cust) {
      cust = await prisma.customer.create({
        data: {
          companyId,
          customerCode: `CUST_${suffix}`,
          name: `Report Customer ${suffix}`,
          individualDetails: {
            create: { firstName: 'Report', lastName: `Customer ${suffix}` },
          },
        },
      })
    }
    customerId = cust.id

    const emp = await prisma.employee.findFirstOrThrow({
      where: { primaryBranch: { companyId }, status: 'ACTIVE' },
    })
    employeeId = emp.id

    const invItem = await prisma.inventoryItem.findFirstOrThrow({
      where: {
        companyId,
        isArchived: false,
        status: 'ACTIVE',
      },
    })
    inventoryItemId = invItem.id

    // Seed a SalesOrder with Lines
    const so = await prisma.salesOrder.create({
      data: {
        companyId,
        branchId: branchAId,
        customerId,
        orderNumber: `SO_${suffix}_1`,
        orderDate: new Date(),
        status: 'CONFIRMED',
        currencyId,
        exchangeRate: 1.0,
        subtotal: new Decimal(200),
        discountTotal: new Decimal(20),
        taxTotal: new Decimal(18),
        grandTotal: new Decimal(198),
        salesChannel: 'E_COMMERCE',
        salesChannelId: testChannelId,
        createdByEmployeeId: employeeId,
        lines: {
          create: [
            {
              inventoryItemId,
              warehouseId: whAId,
              orderedQuantity: new Decimal(2),
              unitPrice: new Decimal(100),
              lineTotal: new Decimal(180),
            },
          ],
        },
      },
    })

    // Seed a SalesInvoice for Warehouse A
    await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId: branchAId,
        warehouseId: whAId,
        salesOrderId: so.id,
        customerId,
        invoiceNumber: `INV_${suffix}_1`,
        invoiceDate: new Date(),
        status: 'POSTED',
        currencyId,
        exchangeRate: 1.0,
        subtotal: new Decimal(200),
        discountAmount: new Decimal(20),
        taxAmount: new Decimal(18),
        grandTotal: new Decimal(198),
        paidAmount: new Decimal(198),
        outstandingAmount: new Decimal(0),
        salesChannel: 'E_COMMERCE',
        salesChannelId: testChannelId,
        cashierEmployeeId: employeeId,
      },
    })

    // Seed a SalesInvoice for Warehouse B
    await prisma.salesInvoice.create({
      data: {
        companyId,
        branchId: branchBId,
        warehouseId: whBId,
        customerId,
        invoiceNumber: `INV_${suffix}_2`,
        invoiceDate: new Date(),
        status: 'POSTED',
        currencyId,
        exchangeRate: 1.0,
        subtotal: new Decimal(100),
        discountAmount: new Decimal(10),
        taxAmount: new Decimal(9),
        grandTotal: new Decimal(99),
        paidAmount: new Decimal(99),
        outstandingAmount: new Decimal(0),
        salesChannel: 'POS',
        salesChannelId: testChannelId,
        cashierEmployeeId: employeeId,
      },
    })

    // Seed a Return
    const inv1 = await prisma.salesInvoice.findFirstOrThrow({
      where: { invoiceNumber: `INV_${suffix}_1` },
    })
    await prisma.salesReturn.create({
      data: {
        companyId,
        branchId: branchAId,
        originalSalesInvoiceId: inv1.id,
        customerId,
        returnNumber: `RET_${suffix}_1`,
        returnDate: new Date(),
        status: 'POSTED',
        salesChannelId: testChannelId,
        totalRefundAmount: new Decimal(40),
        isRefunded: true,
        createdByEmployeeId: employeeId,
      },
    })

    // Seed an integration + sync logs
    const intgr = await prisma.salesChannelIntegration.create({
      data: {
        companyId,
        salesChannelId: testChannelId,
        provider: 'SHOPIFY',
        externalAccountId: `shpfy_${suffix}`,
        connectionStatus: 'CONNECTED',
      },
    })

    await prisma.salesChannelIntegrationLog.createMany({
      data: [
        {
          companyId,
          salesChannelId: testChannelId,
          integrationId: intgr.id,
          jobType: 'CATALOG_PUSH',
          direction: 'OUTBOUND',
          status: 'SUCCESS',
          itemsTotal: 50,
          itemsSucceeded: 50,
          itemsFailed: 0,
        },
        {
          companyId,
          salesChannelId: testChannelId,
          integrationId: intgr.id,
          jobType: 'INVENTORY_PUSH',
          direction: 'OUTBOUND',
          status: 'PARTIAL_FAILURE',
          itemsTotal: 10,
          itemsSucceeded: 8,
          itemsFailed: 2,
          errorMessage: 'SKU-999 unavailable in Shopify catalog',
        },
      ],
    })

    // Seed sales channel audit logs
    await salesChannelAuditService.record({
      companyId,
      salesChannelId: testChannelId,
      branchId: branchAId,
      warehouseId: whAId,
      actorEmployeeId: employeeId,
      entityType: 'SALES_CHANNEL',
      entityId: testChannelId,
      action: 'SETTINGS_UPDATED',
      previousValues: { allowGuestCheckout: false, secretKey: 'SECRET_SHOULD_BE_REDACTED' },
      newValues: { allowGuestCheckout: true, secretKey: 'NEW_SECRET_SHOULD_BE_REDACTED' },
    })
  })

  afterAll(async () => {
    await prisma.salesChannelIntegrationLog.deleteMany({
      where: { salesChannelId: testChannelId },
    }).catch(() => {})
    await prisma.salesChannelIntegration.deleteMany({
      where: { salesChannelId: testChannelId },
    }).catch(() => {})
    await prisma.salesReturn.deleteMany({ where: { returnNumber: `RET_${suffix}_1` } }).catch(() => {})
    await prisma.salesInvoice.deleteMany({
      where: { invoiceNumber: { in: [`INV_${suffix}_1`, `INV_${suffix}_2`] } },
    }).catch(() => {})
    await prisma.salesOrderLine.deleteMany({
      where: { salesOrder: { orderNumber: `SO_${suffix}_1` } },
    }).catch(() => {})
    await prisma.salesOrder.deleteMany({ where: { orderNumber: `SO_${suffix}_1` } }).catch(() => {})
    await prisma.salesChannel.deleteMany({ where: { id: testChannelId } }).catch(() => {})
  })

  it('1. Aggregates company-wide dashboard KPIs across channels, orders, invoices & returns', async () => {
    const kpis = await salesChannelReportsService.getDashboardKPIs(companyId, {
      salesChannelId: testChannelId,
    })

    expect(kpis.channels.active).toBeGreaterThanOrEqual(1)
    expect(kpis.sales.invoiceCount).toBe(2)
    // Invoice 1 (198) + Invoice 2 (99) = 297.0000 gross sales
    expect(new Decimal(kpis.sales.grossSalesAmount).toNumber()).toBeCloseTo(297, 1)
    // Refund = 40.0000
    expect(new Decimal(kpis.sales.returnAmount).toNumber()).toBeCloseTo(40, 1)
    // Net Revenue = 297 - 40 = 257.0000
    expect(new Decimal(kpis.sales.netRevenueAmount).toNumber()).toBeCloseTo(257, 1)
    expect(kpis.syncHealth.totalSyncRuns).toBe(2)
    expect(kpis.syncHealth.successfulSyncs).toBe(1)
    expect(kpis.syncHealth.failedSyncs).toBe(1)
  })

  it('2. Filters dashboard KPIs strictly when restricted by warehouse scope', async () => {
    const scopeWarehouseAOnly: AuthorizedEmployeeScope = {
      isCompanyWide: false,
      allowedBranchIds: [branchAId],
      allowedWarehouseIds: [whAId],
    }

    const scopedKpis = await salesChannelReportsService.getDashboardKPIs(companyId, {
      salesChannelId: testChannelId,
      allowedScope: scopeWarehouseAOnly,
    })

    // Only Invoice 1 (whA) is counted
    expect(scopedKpis.sales.invoiceCount).toBe(1)
    expect(new Decimal(scopedKpis.sales.grossSalesAmount).toNumber()).toBeCloseTo(198, 1)
  })

  it('3. Generates Channel Performance Breakdown grouped by Channel, Branch, Warehouse & Day', async () => {
    // A. Group by Channel
    const byChannel = await salesChannelReportsService.getChannelPerformanceReport(companyId, {
      salesChannelId: testChannelId,
      groupBy: 'CHANNEL',
    })
    expect(byChannel.rows.length).toBeGreaterThanOrEqual(1)
    const chRow = byChannel.rows.find((r: any) => r.salesChannelId === testChannelId)
    expect(chRow).toBeDefined()
    expect(chRow!.invoiceCount).toBe(2)
    expect(new Decimal(chRow!.netRevenueAmount).toNumber()).toBeCloseTo(257, 1)

    // B. Group by Warehouse
    const byWh = await salesChannelReportsService.getChannelPerformanceReport(companyId, {
      salesChannelId: testChannelId,
      groupBy: 'WAREHOUSE',
    })
    expect(byWh.rows.length).toBeGreaterThanOrEqual(2)
    const whARow = byWh.rows.find((r: any) => r.warehouseId === whAId.toString())
    expect(whARow).toBeDefined()
    expect(new Decimal(whARow!.grossSalesAmount).toNumber()).toBeCloseTo(198, 1)

    // C. Group by Branch
    const byBranch = await salesChannelReportsService.getChannelPerformanceReport(companyId, {
      salesChannelId: testChannelId,
      groupBy: 'BRANCH',
    })
    expect(byBranch.rows.length).toBeGreaterThanOrEqual(1)

    // D. Group by Day
    const byDay = await salesChannelReportsService.getChannelPerformanceReport(companyId, {
      salesChannelId: testChannelId,
      groupBy: 'DAY',
    })
    expect(byDay.rows.length).toBeGreaterThanOrEqual(1)
  })

  it('4. Computes Top Products Ranking by volume and revenue', async () => {
    const top = await salesChannelReportsService.getTopProducts(companyId, {
      salesChannelId: testChannelId,
      limit: 5,
    })
    expect(top.length).toBeGreaterThanOrEqual(1)
    const topItem = top.find((t) => t.inventoryItemId === inventoryItemId.toString())
    expect(topItem).toBeDefined()
    expect(new Decimal(topItem!.unitsSold).toNumber()).toBe(2)
    expect(new Decimal(topItem!.grossRevenue).toNumber()).toBe(180)
  })

  it('5. Computes Channel Profitability & Gross Margin', async () => {
    const prof = await salesChannelReportsService.getProfitabilityReport(companyId, {
      salesChannelId: testChannelId,
    })
    expect(prof.length).toBeGreaterThanOrEqual(1)
    const p = prof.find((x) => x.salesChannelId === testChannelId)
    expect(p).toBeDefined()
    expect(new Decimal(p!.netRevenueAmount).toNumber()).toBeCloseTo(257, 1)
    expect(new Decimal(p!.estimatedGrossProfit).toNumber()).toBeGreaterThan(0)
    expect(new Decimal(p!.grossMarginPercent).toNumber()).toBeCloseTo(50, 1)
  })

  it('6. Reports Integration Sync Health with error summaries', async () => {
    const health = await salesChannelReportsService.getIntegrationSyncHealth(companyId, {
      salesChannelId: testChannelId,
    })
    expect(health.length).toBe(1)
    expect(health[0].provider).toBe('SHOPIFY')
    expect(health[0].connectionStatus).toBe('CONNECTED')
    expect(health[0].totalRuns).toBe(2)
    expect(health[0].successRuns).toBe(1)
    expect(health[0].failedRuns).toBe(1)
    expect(health[0].lastErrorMessage).toContain('SKU-999 unavailable')
  })

  it('7. Exports Sales Summary in CSV and JSON formats', async () => {
    // CSV Export
    const csvExport = await salesChannelReportsService.exportReport(companyId, {
      reportType: 'SALES_SUMMARY',
      format: 'csv',
      salesChannelId: testChannelId,
    })
    expect(csvExport.mimeType).toBe('text/csv;charset=utf-8')
    expect(csvExport.filename).toMatch(/channel-sales-summary-.*\.csv/)
    expect(csvExport.content).toContain('Group Key')
    expect(csvExport.content).toContain('Net Revenue')
    expect(csvExport.content).toContain('TOTALS')

    // JSON Export
    const jsonExport = await salesChannelReportsService.exportReport(companyId, {
      reportType: 'SALES_SUMMARY',
      format: 'json',
      salesChannelId: testChannelId,
    })
    expect(jsonExport.mimeType).toBe('application/json')
    const parsed = JSON.parse(jsonExport.content)
    expect(parsed.totals).toBeDefined()
    expect(parsed.rows).toBeInstanceOf(Array)
  })

  it('8. Exports Top Products and Profitability reports in CSV format', async () => {
    const prodCsv = await salesChannelReportsService.exportReport(companyId, {
      reportType: 'TOP_PRODUCTS',
      format: 'csv',
      salesChannelId: testChannelId,
    })
    expect(prodCsv.content).toContain('SKU')
    expect(prodCsv.content).toContain('Units Sold')

    const profCsv = await salesChannelReportsService.exportReport(companyId, {
      reportType: 'PROFITABILITY',
      format: 'csv',
      salesChannelId: testChannelId,
    })
    expect(profCsv.content).toContain('Est. COGS')
    expect(profCsv.content).toContain('Gross Margin %')
  })

  it('9. Queries Audit Trail with scope filtering and confirms secret redaction', async () => {
    const logs = await salesChannelAuditService.queryLogs(companyId, {
      channelId: testChannelId,
      action: 'SETTINGS_UPDATED',
    })
    expect(logs.items.length).toBeGreaterThanOrEqual(1)
    const log = logs.items[0]

    // Verify secret fields are redacted in audit log query output
    expect(log.beforeState?.secretKey).toBe('[REDACTED]')
    expect(log.afterState?.secretKey).toBe('[REDACTED]')
    expect(log.beforeState?.allowGuestCheckout).toBe(false)
    expect(log.afterState?.allowGuestCheckout).toBe(true)

    // Export Audit Logs to CSV
    const auditCsv = await salesChannelReportsService.exportReport(companyId, {
      reportType: 'AUDIT_LOGS',
      format: 'csv',
      salesChannelId: testChannelId,
    })
    expect(auditCsv.mimeType).toBe('text/csv;charset=utf-8')
    expect(auditCsv.content).toContain('Audit ID')
    expect(auditCsv.content).toContain('SETTINGS_UPDATED')
  })
})
