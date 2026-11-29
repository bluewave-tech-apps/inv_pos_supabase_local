import { describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { posReportsService } from '@/modules/pos/services/pos-reports.service'
import { posSalesService } from '@/modules/pos/services/pos-sales.service'

describe('POS Reports Suite & Enriched Receipt Integration Verification', () => {
  it('executes Dashboard KPIs, Daily Sales, Cash Variance, Employee Performance, Product Sales, Payment Mix & UTF-8 BOM CSV exports cleanly', async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    const companyId = company.id

    const [kpis, daily, variance, empPerf, prodSales, payMix] = await Promise.all([
      posReportsService.getDashboardKpis({ companyId, enforceRbac: false }),
      posReportsService.getTerminalSalesReport({ companyId, enforceRbac: false }),
      posReportsService.getCashVarianceReport({ companyId, enforceRbac: false }),
      posReportsService.getEmployeePerformanceReport({ companyId, enforceRbac: false }),
      posReportsService.getProductSalesReport({ companyId, enforceRbac: false }),
      posReportsService.getPaymentMixReport({ companyId, enforceRbac: false }),
    ])

    expect(kpis.currency.code).toBeTruthy()
    expect(kpis.reportContext.companyName).toBeTruthy()
    expect(kpis.salesSummary.netRevenue).toBeCloseTo(
      kpis.salesSummary.netSales - kpis.salesSummary.returnsTotal,
      2
    )

    expect(daily.currency.code).toBeTruthy()
    expect(daily.totals.netRevenue).toBeCloseTo(
      daily.totals.netSales - daily.totals.returnsTotal,
      2
    )

    expect(variance.currency.code).toBeTruthy()
    expect(empPerf.currency.code).toBeTruthy()
    expect(prodSales.currency.code).toBeTruthy()
    expect(payMix.currency.code).toBeTruthy()

    const reportTypes = [
      'DAILY_SALES',
      'CASH_VARIANCE',
      'EMPLOYEE_PERFORMANCE',
      'PRODUCT_SALES',
      'PAYMENT_MIX',
    ] as const

    for (const reportType of reportTypes) {
      const csv = await posReportsService.exportReportCsv({
        companyId,
        reportType,
        enforceRbac: false,
      })
      expect(csv.content.startsWith('\uFEFF')).toBe(true)
      expect(csv.mimeType).toContain('text/csv')
    }
  })

  it('generates X/Z-Report for an existing register session and enriched receipt payload for an existing POS invoice', async () => {
    const regSession = await prisma.posRegisterSession.findFirst({
      orderBy: { openedAt: 'desc' },
    })

    if (regSession) {
      const xz = await posReportsService.getRegisterXZReport({
        companyId: regSession.companyId,
        registerSessionId: regSession.id.toString(),
        canViewBlindCount: true,
        enforceRbac: false,
      })
      expect(xz.registerSessionId).toBe(regSession.id.toString())
      expect(xz.reportKind).toBe(regSession.status === 'OPEN' ? 'X_REPORT' : 'Z_REPORT')
      expect(xz.currency.code).toBeTruthy()
    }

    const posInvoice = await prisma.salesInvoice.findFirst({
      where: { salesChannel: 'POS', status: 'POSTED' },
      orderBy: { createdAt: 'desc' },
    })

    if (posInvoice) {
      const receipt = await posSalesService.getInvoiceReceipt(
        posInvoice.companyId.toString(),
        posInvoice.id.toString()
      )
      expect(receipt.printPayload.receiptNumber).toBe(posInvoice.invoiceNumber)
      expect(receipt.printPayload.currency?.code).toBeTruthy()
      expect(receipt.printPayload.receiptSettings?.defaultPaperSize).toMatch(
        /^(THERMAL_80MM|THERMAL_58MM|A4|A5)$/
      )
      expect(receipt.printPayload.qrCodeData).toContain(posInvoice.invoiceNumber)
    }
  })
})
