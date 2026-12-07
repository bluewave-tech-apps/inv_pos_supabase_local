import { describe, expect, it } from 'vitest'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { posAuthorizationService } from '@/modules/pos/services/pos-authorization.service'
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

  it('enforces receipt config precedence: PosSetting (TERMINAL->STORE->BRANCH->COMPANY) > Terminal > InvoiceTemplate > System Default', async () => {
    const mockTxWithSetting = {
      posSetting: {
        findMany: async ({ where }: any) => {
          if (where.settingKey === 'receipt_header') {
            return [
              { scopeType: 'COMPANY', settingValue: 'Company Header' },
              { scopeType: 'TERMINAL', posTerminalId: 'term-1', settingValue: 'Terminal Setting Header' },
            ]
          }
          if (where.settingKey === 'receipt_footer') {
            return [{ scopeType: 'BRANCH', branchId: 10n, settingValue: 'Branch Footer Message' }]
          }
          if (where.settingKey === 'default_paper_size') {
            return [{ scopeType: 'STORE', storeId: 'store-1', settingValue: 'A5' }]
          }
          if (where.settingKey === 'auto_print_after_checkout') {
            return [{ scopeType: 'TERMINAL', posTerminalId: 'term-1', settingValue: false }]
          }
          return []
        },
      },
    } as unknown as Prisma.TransactionClient

    const cfg1 = await posSalesService.resolveReceiptConfig(mockTxWithSetting, {
      companyId: 1n,
      branchId: 10n,
      storeId: 'store-1',
      posTerminalId: 'term-1',
      terminalReceiptHeader: 'Terminal Field Header',
      terminalReceiptFooter: 'Terminal Field Footer',
      receiptTemplate: {
        layoutFormat: 'THERMAL_58MM',
        headerText: 'Template Header',
        footerText: 'Template Footer',
        returnPolicyText: '7 days exchange',
        logoUrl: 'https://example.com/logo.png',
        showTaxBreakdown: false,
        showQrCode: true,
      },
    })

    expect(cfg1.receiptHeader).toBe('Terminal Setting Header')
    expect(cfg1.receiptFooter).toBe('Branch Footer Message')
    expect(cfg1.defaultPaperSize).toBe('A5')
    expect(cfg1.autoPrintAfterCheckout).toBe(false)
    expect(cfg1.logoUrl).toBe('https://example.com/logo.png')
    expect(cfg1.returnPolicyText).toBe('7 days exchange')

    // When PosSetting is absent, fall back to Terminal fields -> InvoiceTemplate -> Defaults
    const mockTxEmpty = {
      posSetting: { findMany: async () => [] },
    } as unknown as Prisma.TransactionClient

    const cfg2 = await posSalesService.resolveReceiptConfig(mockTxEmpty, {
      companyId: 1n,
      branchId: 10n,
      storeId: 'store-1',
      posTerminalId: 'term-1',
      terminalReceiptHeader: 'Terminal Direct Header',
      terminalReceiptFooter: '   ', // blank terminal footer falls back to template
      receiptTemplate: {
        layoutFormat: 'THERMAL_58MM',
        headerText: 'Template Header',
        footerText: 'Template Footer Message',
        returnPolicyText: null,
        showTaxBreakdown: false,
        showQrCode: false,
      },
    })

    expect(cfg2.receiptHeader).toBe('Terminal Direct Header')
    expect(cfg2.receiptFooter).toBe('Template Footer Message')
    expect(cfg2.defaultPaperSize).toBe('THERMAL_58MM')
    expect(cfg2.showTaxBreakdown).toBe(false)
    expect(cfg2.showQrCode).toBe(false)
  })

  it('ignores malformed/partial date strings gracefully and supports branch/terminal/variance filters with skipPermissionAssert', async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    const companyId = company.id
    const adminEmp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE' },
      orderBy: { id: 'asc' },
    })
    const terminal = await prisma.posTerminal.findFirst({
      where: { companyId, deletedAt: null },
      orderBy: { terminalCode: 'asc' },
    })

    const [salesWithBadDates, varianceToggleOn, varianceToggleOff, productReport, mixReport] =
      await Promise.all([
        posReportsService.getTerminalSalesReport({
          companyId,
          actorEmployeeId: adminEmp.id,
          branchId: terminal?.branchId.toString(),
          terminalId: terminal?.id,
          fromDate: 'not-a-date',
          toDate: '2026-99-99',
          enforceRbac: true,
          skipPermissionAssert: true,
        }),
        posReportsService.getCashVarianceReport({
          companyId,
          actorEmployeeId: adminEmp.id,
          onlyWithVariance: true,
          enforceRbac: true,
          skipPermissionAssert: true,
        }),
        posReportsService.getCashVarianceReport({
          companyId,
          actorEmployeeId: adminEmp.id,
          onlyWithVariance: false,
          enforceRbac: true,
          skipPermissionAssert: true,
        }),
        posReportsService.getProductSalesReport({
          companyId,
          actorEmployeeId: adminEmp.id,
          branchId: terminal?.branchId.toString(),
          enforceRbac: true,
          skipPermissionAssert: true,
        }),
        posReportsService.getPaymentMixReport({
          companyId,
          actorEmployeeId: adminEmp.id,
          terminalId: terminal?.id,
          enforceRbac: true,
          skipPermissionAssert: true,
        }),
      ])

    expect(Array.isArray(salesWithBadDates.rows)).toBe(true)
    expect(Array.isArray(varianceToggleOn.rows)).toBe(true)
    expect(Array.isArray(varianceToggleOff.rows)).toBe(true)
    expect(varianceToggleOff.rows.length).toBeGreaterThanOrEqual(varianceToggleOn.rows.length)
    expect(Array.isArray(productReport.rows)).toBe(true)
    expect(Array.isArray(mixReport.rows)).toBe(true)
  })

  it('executes Employee Performance report with branch, terminal, combined+malformed dates, and skipThresholdLookup authorization', async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    const companyId = company.id
    const adminEmp = await prisma.employee.findFirstOrThrow({
      where: { status: 'ACTIVE' },
      orderBy: { id: 'asc' },
    })
    const terminal = await prisma.posTerminal.findFirst({
      where: { companyId, deletedAt: null },
      orderBy: { terminalCode: 'asc' },
    })

    const [byBranch, byTerminal, combinedMalformed, authEval] = await Promise.all([
      posReportsService.getEmployeePerformanceReport({
        companyId,
        actorEmployeeId: adminEmp.id,
        branchId: terminal?.branchId.toString(),
        enforceRbac: true,
        skipPermissionAssert: true,
      }),
      posReportsService.getEmployeePerformanceReport({
        companyId,
        actorEmployeeId: adminEmp.id,
        terminalId: terminal?.id,
        enforceRbac: true,
        skipPermissionAssert: true,
      }),
      posReportsService.getEmployeePerformanceReport({
        companyId,
        actorEmployeeId: adminEmp.id,
        branchId: terminal?.branchId.toString(),
        terminalId: terminal?.id,
        fromDate: 'not-a-date',
        toDate: '2026-99-99',
        enforceRbac: true,
        skipPermissionAssert: true,
      }),
      posAuthorizationService.evaluate({
        companyId,
        employeeId: adminEmp.id,
        requiredPermission: 'pos.reports.performance.view',
        legacyAliasPermission: 'pos.reports.view',
        terminalId: terminal?.id,
        requireAssignedToTerminal: false,
        skipThresholdLookup: true,
      }),
    ])

    for (const report of [byBranch, byTerminal, combinedMalformed]) {
      expect(Array.isArray(report.rows)).toBe(true)
      expect(typeof report.totals.shiftCount).toBe('number')
      expect(typeof report.totals.salesCount).toBe('number')
      expect(typeof report.totals.grossSales).toBe('number')
      expect(typeof report.totals.netSales).toBe('number')
      expect(typeof report.totals.averageTicket).toBe('number')
      expect(typeof report.totals.cashVarianceTotal).toBe('number')
    }

    expect(authEval.allowed).toBe(true)
    expect(authEval.effectiveMaxDiscountPercent).toBeNull()
    expect(authEval.effectiveMaxRefundAmount).toBeNull()
  })
})
