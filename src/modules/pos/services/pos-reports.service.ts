/**
 * POS Operational, Financial, Cash Variance, Employee Performance & Audit Reporting Service
 * Feature: 014-pos-management-module (US7: T054)
 *
 * Enforces multi-tenant isolation and branch-scoped RBAC filtering across all queries,
 * computes accurate financial aggregations with decimal.js, and sanitizes CSV exports
 * against formula injection.
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type {
  PosCurrencyInfo,
  PosDailySalesReportRow,
  PosEmployeePerformanceRow,
  PosJsonObject,
  PosPaymentMixReportRow,
  PosProductCategoryRollup,
  PosProductSalesReportRow,
  PosRegisterXZReportDto,
  PosReportHeaderContext,
  PosTerminalHealthSummary,
} from '../types/pos.types'
import { roundMoney, toDecimal } from '../utils/pos-math'
import { posAuditService, type PosAuditLogFilter } from './pos-audit.service'
import { posAuthorizationService, PosAuthorizationError } from './pos-authorization.service'

export interface PosReportQueryParams {
  companyId: string | bigint
  actorEmployeeId?: string | bigint
  authUserId?: string | null
  branchId?: string
  storeId?: string
  terminalId?: string
  fromDate?: string
  toDate?: string
  onlyWithVariance?: boolean
  enforceRbac?: boolean
  skipPermissionAssert?: boolean
}

export interface PosDashboardKpisDto {
  currency: PosCurrencyInfo
  reportContext: PosReportHeaderContext
  health: PosTerminalHealthSummary
  salesSummary: {
    invoiceCount: number
    grossSales: number
    discountTotal: number
    taxTotal: number
    netSales: number
    returnsCount: number
    returnsTotal: number
    netRevenue: number
    averageTicket: number
    cashVarianceTotal: number
    pendingOfflineCount: number
  }
  paymentMix: Array<{
    paymentMethod: string
    paymentMethodCode?: string | null
    paymentMethodName?: string | null
    paymentMethodNameAr?: string | null
    amount: number
    count: number
  }>
  recentSessions: Array<{
    registerSessionId: string
    registerCode: string
    registerName: string
    terminalId: string | null
    status: string
    openedByName: string
    openedAt: string
    closedAt: string | null
    expectedCash: number
    actualCash: number | null
    cashVariance: number | null
    varianceApproved: boolean | null
  }>
}

export interface PosCashVarianceReportRow {
  registerSessionId: string
  registerCode: string
  registerName: string
  branchId: string
  branchName: string
  storeId: string
  posTerminalId: string | null
  terminalCode: string | null
  openedByName: string
  closedByName: string | null
  openedAt: string
  closedAt: string | null
  status: string
  openingBalance: number
  cashSalesTotal: number
  cashRefundsTotal: number
  expectedCash: number
  actualCash: number | null
  cashVariance: number | null
  varianceApproved: boolean | null
}

export interface PosAuditLogEntryDto {
  id: string
  eventType: string
  targetEntityType: string
  targetEntityId: string
  actorEmployeeId: string | null
  actorName: string | null
  targetEmployeeId: string | null
  targetName: string | null
  oldValues: PosJsonObject | null
  newValues: PosJsonObject | null
  reason: string | null
  ipAddress: string | null
  createdAt: string
}

interface BranchAccessResolution {
  allowedBranchIds: bigint[] | null
  effectiveBranchIds: bigint[] | null
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return ''
  let str = String(value)
  // Guard non-numeric strings starting with formula prefixes (=, +, -, @, tab, cr)
  const isSignedNumeric = /^-?\d+(\.\d+)?$/.test(str.trim())
  if (!isSignedNumeric && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function parseDateBounds(fromDate?: string, toDate?: string): { gte?: Date; lte?: Date } | undefined {
  if (!fromDate && !toDate) return undefined
  const range: { gte?: Date; lte?: Date } = {}
  if (fromDate) {
    const d = new Date(fromDate)
    if (!Number.isNaN(d.getTime())) {
      range.gte = d
    }
  }
  if (toDate) {
    const d = new Date(toDate)
    if (!Number.isNaN(d.getTime())) {
      if (toDate.length <= 10) {
        d.setUTCHours(23, 59, 59, 999)
      }
      range.lte = d
    }
  }
  return range.gte || range.lte ? range : undefined
}

export class PosReportsService {
  private async loadReportContext(
    companyId: bigint,
    requestedBranchId?: string
  ): Promise<PosReportHeaderContext> {
    const [company, branch] = await Promise.all([
      prisma.company.findUnique({
        where: { id: companyId },
        select: {
          commercialName: true,
          legalName: true,
          taxNumber: true,
          defaultCurrency: {
            select: { code: true, symbol: true, decimalPlaces: true },
          },
        },
      }),
      requestedBranchId
        ? prisma.branch.findUnique({
            where: { id: BigInt(requestedBranchId) },
            select: { name: true },
          })
        : Promise.resolve(null),
    ])

    const currency: PosCurrencyInfo = company?.defaultCurrency
      ? {
          code: company.defaultCurrency.code,
          symbol: company.defaultCurrency.symbol,
          decimalPlaces: company.defaultCurrency.decimalPlaces,
        }
      : { code: 'USD', symbol: '$', decimalPlaces: 2 }

    return {
      companyName: company?.commercialName || company?.legalName || 'POS Store',
      companyLegalName: company?.legalName ?? null,
      companyTaxNumber: company?.taxNumber ?? null,
      branchName: branch?.name ?? null,
      currency,
      generatedAt: new Date().toISOString(),
    }
  }

  /**
   * Resolves branch-level data visibility for the acting employee.
   * COMPANY-scoped roles or SUPER_ADMIN see all company branches (`allowedBranchIds: null`);
   * BRANCH-scoped roles are strictly restricted to their authorized branchIds.
   */
  async resolveAuthorizedBranches(params: {
    companyId: bigint
    actorEmployeeId?: bigint
    authUserId?: string | null
    requiredPermission: string
    legacyAliasPermission?: string
    requestedBranchId?: string
    enforceRbac?: boolean
    skipPermissionAssert?: boolean
  }): Promise<BranchAccessResolution> {
    if (params.enforceRbac === false || !params.actorEmployeeId) {
      return {
        allowedBranchIds: null,
        effectiveBranchIds: params.requestedBranchId ? [BigInt(params.requestedBranchId)] : null,
      }
    }

    if (!params.skipPermissionAssert) {
      await posAuthorizationService.assertAccess({
        companyId: params.companyId,
        employeeId: params.actorEmployeeId,
        authUserId: params.authUserId,
        requiredPermission: params.requiredPermission,
        legacyAliasPermission: params.legacyAliasPermission,
        requireAssignedToTerminal: false,
      })
    }

    const now = new Date()
    const [assignments, overrides, terminalLinks] = await Promise.all([
      prisma.employeeRoleAssignment.findMany({
        where: {
          employeeId: params.actorEmployeeId,
          status: 'ACTIVE',
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
          scopes: true,
        },
      }),
      prisma.userPermissionOverride.findMany({
        where: {
          employeeId: params.actorEmployeeId,
          status: 'ACTIVE',
          effect: 'GRANT',
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          permission: {
            key: {
              in: [
                params.requiredPermission,
                ...(params.legacyAliasPermission ? [params.legacyAliasPermission] : []),
              ],
            },
          },
        },
      }),
      prisma.posTerminalEmployee.findMany({
        where: {
          companyId: params.companyId,
          employeeId: params.actorEmployeeId,
          isActive: true,
          revokedAt: null,
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        },
        include: {
          posTerminal: { select: { branchId: true } },
        },
      }),
    ])

    let isCompanyWide = false
    const branchSet = new Set<bigint>()

    for (const ov of overrides) {
      if (ov.scopeType === 'COMPANY') {
        isCompanyWide = true
      } else if (ov.scopeType === 'BRANCH' && ov.branchId !== null) {
        branchSet.add(ov.branchId)
      }
    }

    for (const a of assignments) {
      const permKeys = new Set(a.role.rolePermissions.map((rp) => rp.permission.key))
      const matchesPerm =
        a.role.key === 'super_admin' ||
        a.role.key === 'company_admin' ||
        permKeys.has(params.requiredPermission) ||
        (params.legacyAliasPermission ? permKeys.has(params.legacyAliasPermission) : false)

      if (!matchesPerm) continue

      if (a.scopeType === 'COMPANY' && a.scopes.length === 0) {
        isCompanyWide = true
      } else if (a.scopeType === 'BRANCH') {
        for (const sc of a.scopes) {
          if (sc.branchId !== null) branchSet.add(sc.branchId)
        }
      } else if (a.scopeType === 'COMPANY') {
        isCompanyWide = true
      }
    }

    for (const tl of terminalLinks) {
      if (tl.posTerminal?.branchId !== undefined) {
        branchSet.add(tl.posTerminal.branchId)
      }
    }

    if (isCompanyWide) {
      return {
        allowedBranchIds: null,
        effectiveBranchIds: params.requestedBranchId ? [BigInt(params.requestedBranchId)] : null,
      }
    }

    const allowed = Array.from(branchSet)
    if (params.requestedBranchId) {
      const reqBid = BigInt(params.requestedBranchId)
      if (!allowed.some((b) => b === reqBid)) {
        throw new PosAuthorizationError(
          `Cross-branch POS reporting access denied for branch #${params.requestedBranchId}.`,
          'RBAC_DENIED'
        )
      }
      return { allowedBranchIds: allowed, effectiveBranchIds: [reqBid] }
    }

    return { allowedBranchIds: allowed, effectiveBranchIds: allowed }
  }

  async getDashboardKpis(params: PosReportQueryParams): Promise<PosDashboardKpisDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    const branchRes = await this.resolveAuthorizedBranches({
      companyId,
      actorEmployeeId: actorId,
      authUserId: params.authUserId,
      requiredPermission: 'pos.admin.view',
      legacyAliasPermission: 'pos.admin.dashboard.view',
      requestedBranchId: params.branchId,
      enforceRbac: params.enforceRbac,
      skipPermissionAssert: params.skipPermissionAssert,
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}

    const dateBounds = parseDateBounds(params.fromDate, params.toDate)
    const reportContext = await this.loadReportContext(companyId, params.branchId)

    const [
      terminals,
      openPosSessions,
      openRegisterSessions,
      pendingApprovals,
      offlineConflicts,
      pendingOfflineCount,
      invoices,
      returns,
      registerSessions,
      varianceAgg,
    ] = await Promise.all([
      prisma.posTerminal.findMany({
        where: {
          companyId,
          deletedAt: null,
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { id: params.terminalId } : {}),
        },
        select: { id: true, status: true },
      }),
      prisma.posSession.count({
        where: {
          companyId,
          status: 'OPEN',
          terminal: {
            ...branchWhere,
            ...(params.storeId ? { storeId: params.storeId } : {}),
          },
          ...(params.terminalId ? { terminalId: params.terminalId } : {}),
        },
      }),
      prisma.posRegisterSession.count({
        where: {
          companyId,
          status: 'OPEN',
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
        },
      }),
      prisma.posActionApproval.count({
        where: {
          companyId,
          status: 'PENDING',
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
        },
      }),
      prisma.posOfflineOperation.count({
        where: {
          companyId,
          status: 'CONFLICT',
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
        },
      }),
      prisma.posOfflineOperation.count({
        where: {
          companyId,
          status: { in: ['PENDING', 'FAILED'] },
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
        },
      }),
      prisma.salesInvoice.findMany({
        where: {
          companyId,
          salesChannel: 'POS',
          status: 'POSTED',
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { postedAt: dateBounds } : {}),
        },
        select: {
          id: true,
          subtotal: true,
          discountAmount: true,
          taxAmount: true,
          grandTotal: true,
          paymentAllocations: {
            select: {
              allocatedAmount: true,
              paymentTransaction: {
                select: {
                  paymentMethod: true,
                  status: true,
                  paymentMethodRef: { select: { code: true, name: true, nameAr: true } },
                },
              },
            },
          },
        },
      }),
      prisma.salesReturn.findMany({
        where: {
          companyId,
          status: 'POSTED',
          ...branchWhere,
          ...(dateBounds ? { returnDate: dateBounds } : {}),
          originalSalesInvoice: {
            salesChannel: 'POS',
            ...(params.storeId ? { storeId: params.storeId } : {}),
            ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          },
        },
        select: {
          id: true,
          totalRefundAmount: true,
        },
      }),
      prisma.posRegisterSession.findMany({
        where: {
          companyId,
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { openedAt: dateBounds } : {}),
        },
        include: {
          cashRegister: { select: { registerCode: true, name: true } },
          openedByEmployee: { select: { firstName: true, lastName: true } },
        },
        orderBy: { openedAt: 'desc' },
        take: 10,
      }),
      prisma.posRegisterSession.aggregate({
        where: {
          companyId,
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { openedAt: dateBounds } : {}),
          cashVariance: { not: null },
        },
        _sum: { cashVariance: true },
      }),
    ])

    let activeTerminals = 0
    let maintenanceTerminals = 0
    let suspendedTerminals = 0
    for (const t of terminals) {
      if (t.status === 'ACTIVE') activeTerminals += 1
      else if (t.status === 'MAINTENANCE') maintenanceTerminals += 1
      else if (t.status === 'SUSPENDED') suspendedTerminals += 1
    }

    let grossSalesDec = new Decimal(0)
    let discountDec = new Decimal(0)
    let taxDec = new Decimal(0)
    let netSalesDec = new Decimal(0)
    const payMixMap = new Map<
      string,
      { amount: Decimal; count: number; code?: string | null; name?: string | null; nameAr?: string | null }
    >()

    for (const inv of invoices) {
      grossSalesDec = grossSalesDec.plus(toDecimal(inv.subtotal.toString()))
      discountDec = discountDec.plus(toDecimal(inv.discountAmount.toString()))
      taxDec = taxDec.plus(toDecimal(inv.taxAmount.toString()))
      netSalesDec = netSalesDec.plus(toDecimal(inv.grandTotal.toString()))

      for (const alloc of inv.paymentAllocations) {
        if (alloc.paymentTransaction.status === 'REVERSED') continue
        const ref = alloc.paymentTransaction.paymentMethodRef
        const method = ref?.code ?? alloc.paymentTransaction.paymentMethod
        const existing = payMixMap.get(method) ?? {
          amount: new Decimal(0),
          count: 0,
          code: ref?.code ?? alloc.paymentTransaction.paymentMethod,
          name: ref?.name ?? null,
          nameAr: ref?.nameAr ?? null,
        }
        existing.amount = existing.amount.plus(toDecimal(alloc.allocatedAmount.toString()))
        existing.count += 1
        payMixMap.set(method, existing)
      }
    }

    let returnsTotalDec = new Decimal(0)
    for (const ret of returns) {
      returnsTotalDec = returnsTotalDec.plus(toDecimal(ret.totalRefundAmount.toString()))
    }

    const varianceTotalDec = varianceAgg._sum.cashVariance
      ? toDecimal(varianceAgg._sum.cashVariance.toString())
      : new Decimal(0)
    const netRevenueDec = netSalesDec.minus(returnsTotalDec)
    const averageTicketDec = invoices.length > 0 ? netSalesDec.div(invoices.length) : new Decimal(0)

    return {
      currency: reportContext.currency,
      reportContext,
      health: {
        totalTerminals: terminals.length,
        activeTerminals,
        maintenanceTerminals,
        suspendedTerminals,
        openPosSessions,
        openRegisterSessions,
        pendingApprovals,
        offlineConflicts,
      },
      salesSummary: {
        invoiceCount: invoices.length,
        grossSales: Number(roundMoney(grossSalesDec)),
        discountTotal: Number(roundMoney(discountDec)),
        taxTotal: Number(roundMoney(taxDec)),
        netSales: Number(roundMoney(netSalesDec)),
        returnsCount: returns.length,
        returnsTotal: Number(roundMoney(returnsTotalDec)),
        netRevenue: Number(roundMoney(netRevenueDec)),
        averageTicket: Number(roundMoney(averageTicketDec)),
        cashVarianceTotal: Number(roundMoney(varianceTotalDec)),
        pendingOfflineCount,
      },
      paymentMix: Array.from(payMixMap.entries())
        .map(([paymentMethod, info]) => ({
          paymentMethod,
          paymentMethodCode: info.code ?? paymentMethod,
          paymentMethodName: info.name ?? null,
          paymentMethodNameAr: info.nameAr ?? null,
          amount: Number(roundMoney(info.amount)),
          count: info.count,
        }))
        .sort((a, b) => b.amount - a.amount),
      recentSessions: registerSessions.map((rs) => ({
        registerSessionId: rs.id.toString(),
        registerCode: rs.cashRegister.registerCode,
        registerName: rs.cashRegister.name,
        terminalId: rs.posTerminalId ?? null,
        status: rs.status,
        openedByName: `${rs.openedByEmployee.firstName} ${rs.openedByEmployee.lastName}`.trim(),
        openedAt: rs.openedAt.toISOString(),
        closedAt: rs.closedAt?.toISOString() ?? null,
        expectedCash: Number(roundMoney(toDecimal(rs.expectedCash.toString()))),
        actualCash:
          rs.actualCash !== null ? Number(roundMoney(toDecimal(rs.actualCash.toString()))) : null,
        cashVariance:
          rs.cashVariance !== null
            ? Number(roundMoney(toDecimal(rs.cashVariance.toString())))
            : null,
        varianceApproved: rs.varianceApproved ?? null,
      })),
    }
  }

  async getTerminalSalesReport(params: PosReportQueryParams): Promise<{
    currency: PosCurrencyInfo
    reportContext: PosReportHeaderContext
    rows: PosDailySalesReportRow[]
    totals: {
      invoiceCount: number
      grossSales: number
      discountTotal: number
      taxTotal: number
      netSales: number
      returnsTotal: number
      netRevenue: number
      averageTicket: number
      cashTotal: number
      cardTotal: number
      otherPaymentsTotal: number
      paymentBreakdown: Record<string, number>
    }
  }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    const branchRes = await this.resolveAuthorizedBranches({
      companyId,
      actorEmployeeId: actorId,
      authUserId: params.authUserId,
      requiredPermission: 'pos.reports.view',
      requestedBranchId: params.branchId,
      enforceRbac: params.enforceRbac,
      skipPermissionAssert: params.skipPermissionAssert,
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}
    const dateBounds = parseDateBounds(params.fromDate, params.toDate)
    const reportContext = await this.loadReportContext(companyId, params.branchId)

    const [invoices, returns] = await Promise.all([
      prisma.salesInvoice.findMany({
        where: {
          companyId,
          salesChannel: 'POS',
          status: 'POSTED',
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(dateBounds ? { postedAt: dateBounds } : {}),
        },
        include: {
          posTerminal: { select: { id: true, terminalCode: true, name: true } },
          paymentAllocations: {
            select: {
              allocatedAmount: true,
              paymentTransaction: {
                select: {
                  paymentMethod: true,
                  status: true,
                  paymentMethodRef: { select: { code: true, name: true, nameAr: true } },
                },
              },
            },
          },
        },
        orderBy: { postedAt: 'desc' },
      }),
      prisma.salesReturn.findMany({
        where: {
          companyId,
          status: 'POSTED',
          ...branchWhere,
          ...(dateBounds ? { returnDate: dateBounds } : {}),
          originalSalesInvoice: {
            salesChannel: 'POS',
            ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
            ...(params.storeId ? { storeId: params.storeId } : {}),
          },
        },
        include: {
          originalSalesInvoice: {
            select: {
              posTerminalId: true,
              posTerminal: { select: { id: true, terminalCode: true, name: true } },
            },
          },
        },
      }),
    ])

    type Bucket = {
      date: string
      terminalId: string
      terminalCode: string
      terminalName: string
      invoiceCount: number
      grossSales: Decimal
      discountTotal: Decimal
      taxTotal: Decimal
      netSales: Decimal
      returnsTotal: Decimal
      cashTotal: Decimal
      cardTotal: Decimal
      otherPaymentsTotal: Decimal
      paymentBreakdown: Map<string, Decimal>
    }

    const buckets = new Map<string, Bucket>()
    const ensureBucket = (
      dateStr: string,
      terminalId: string,
      terminalCode: string,
      terminalName: string
    ): Bucket => {
      const key = `${dateStr}::${terminalId}`
      let b = buckets.get(key)
      if (!b) {
        b = {
          date: dateStr,
          terminalId,
          terminalCode,
          terminalName,
          invoiceCount: 0,
          grossSales: new Decimal(0),
          discountTotal: new Decimal(0),
          taxTotal: new Decimal(0),
          netSales: new Decimal(0),
          returnsTotal: new Decimal(0),
          cashTotal: new Decimal(0),
          cardTotal: new Decimal(0),
          otherPaymentsTotal: new Decimal(0),
          paymentBreakdown: new Map<string, Decimal>(),
        }
        buckets.set(key, b)
      }
      return b
    }

    for (const inv of invoices) {
      const termId = inv.posTerminalId ?? 'UNASSIGNED'
      const d = (inv.postedAt ?? inv.invoiceDate).toISOString().slice(0, 10)
      const b = ensureBucket(
        d,
        termId,
        inv.posTerminal?.terminalCode ?? (inv.posTerminalId ? inv.posTerminalId : 'GENERAL'),
        inv.posTerminal?.name ?? (inv.posTerminalId ? 'Terminal' : 'Unassigned Terminal')
      )
      b.invoiceCount += 1
      b.grossSales = b.grossSales.plus(toDecimal(inv.subtotal.toString()))
      b.discountTotal = b.discountTotal.plus(toDecimal(inv.discountAmount.toString()))
      b.taxTotal = b.taxTotal.plus(toDecimal(inv.taxAmount.toString()))
      b.netSales = b.netSales.plus(toDecimal(inv.grandTotal.toString()))

      for (const alloc of inv.paymentAllocations) {
        if (alloc.paymentTransaction.status === 'REVERSED') continue
        const method = alloc.paymentTransaction.paymentMethod
        const amt = toDecimal(alloc.allocatedAmount.toString())
        b.paymentBreakdown.set(method, (b.paymentBreakdown.get(method) ?? new Decimal(0)).plus(amt))
        if (method === 'CASH') {
          b.cashTotal = b.cashTotal.plus(amt)
        } else if (method === 'CARD') {
          b.cardTotal = b.cardTotal.plus(amt)
        } else {
          b.otherPaymentsTotal = b.otherPaymentsTotal.plus(amt)
        }
      }
    }

    for (const ret of returns) {
      const termId = ret.originalSalesInvoice.posTerminalId ?? 'UNASSIGNED'
      const d = ret.returnDate.toISOString().slice(0, 10)
      const b = ensureBucket(
        d,
        termId,
        ret.originalSalesInvoice.posTerminal?.terminalCode ??
          (ret.originalSalesInvoice.posTerminalId ? ret.originalSalesInvoice.posTerminalId : 'GENERAL'),
        ret.originalSalesInvoice.posTerminal?.name ??
          (ret.originalSalesInvoice.posTerminalId ? 'Terminal' : 'Unassigned Terminal')
      )
      b.returnsTotal = b.returnsTotal.plus(toDecimal(ret.totalRefundAmount.toString()))
    }

    const totalBreakdown = new Map<string, Decimal>()
    const rows: PosDailySalesReportRow[] = Array.from(buckets.values())
      .map((b) => {
        const netRevenueDec = b.netSales.minus(b.returnsTotal)
        const avgTicketDec = b.invoiceCount > 0 ? b.netSales.div(b.invoiceCount) : new Decimal(0)
        const breakdownObj: Record<string, number> = {}
        for (const [m, amt] of b.paymentBreakdown.entries()) {
          breakdownObj[m] = Number(roundMoney(amt))
          totalBreakdown.set(m, (totalBreakdown.get(m) ?? new Decimal(0)).plus(amt))
        }
        return {
          date: b.date,
          terminalId: b.terminalId,
          terminalCode: b.terminalCode,
          terminalName: b.terminalName,
          invoiceCount: b.invoiceCount,
          grossSales: Number(roundMoney(b.grossSales)),
          discountTotal: Number(roundMoney(b.discountTotal)),
          taxTotal: Number(roundMoney(b.taxTotal)),
          netSales: Number(roundMoney(b.netSales)),
          returnsTotal: Number(roundMoney(b.returnsTotal)),
          netRevenue: Number(roundMoney(netRevenueDec)),
          averageTicket: Number(roundMoney(avgTicketDec)),
          cashTotal: Number(roundMoney(b.cashTotal)),
          cardTotal: Number(roundMoney(b.cardTotal)),
          otherPaymentsTotal: Number(roundMoney(b.otherPaymentsTotal)),
          paymentBreakdown: breakdownObj,
        }
      })
      .sort((a, b) => (a.date === b.date ? a.terminalCode.localeCompare(b.terminalCode) : b.date.localeCompare(a.date)))

    const totalsBase = rows.reduce(
      (acc, r) => ({
        invoiceCount: acc.invoiceCount + r.invoiceCount,
        grossSales: Number(roundMoney(toDecimal(acc.grossSales).plus(r.grossSales))),
        discountTotal: Number(roundMoney(toDecimal(acc.discountTotal).plus(r.discountTotal))),
        taxTotal: Number(roundMoney(toDecimal(acc.taxTotal).plus(r.taxTotal))),
        netSales: Number(roundMoney(toDecimal(acc.netSales).plus(r.netSales))),
        returnsTotal: Number(roundMoney(toDecimal(acc.returnsTotal).plus(r.returnsTotal))),
        cashTotal: Number(roundMoney(toDecimal(acc.cashTotal).plus(r.cashTotal))),
        cardTotal: Number(roundMoney(toDecimal(acc.cardTotal).plus(r.cardTotal))),
        otherPaymentsTotal: Number(
          roundMoney(toDecimal(acc.otherPaymentsTotal).plus(r.otherPaymentsTotal))
        ),
      }),
      {
        invoiceCount: 0,
        grossSales: 0,
        discountTotal: 0,
        taxTotal: 0,
        netSales: 0,
        returnsTotal: 0,
        cashTotal: 0,
        cardTotal: 0,
        otherPaymentsTotal: 0,
      }
    )

    const paymentBreakdownTotals: Record<string, number> = {}
    for (const [m, amt] of totalBreakdown.entries()) {
      paymentBreakdownTotals[m] = Number(roundMoney(amt))
    }

    return {
      currency: reportContext.currency,
      reportContext,
      rows,
      totals: {
        ...totalsBase,
        netRevenue: Number(roundMoney(toDecimal(totalsBase.netSales).minus(totalsBase.returnsTotal))),
        averageTicket:
          totalsBase.invoiceCount > 0
            ? Number(roundMoney(toDecimal(totalsBase.netSales).div(totalsBase.invoiceCount)))
            : 0,
        paymentBreakdown: paymentBreakdownTotals,
      },
    }
  }

  async getCashVarianceReport(params: PosReportQueryParams): Promise<{
    currency: PosCurrencyInfo
    reportContext: PosReportHeaderContext
    rows: PosCashVarianceReportRow[]
    totals: {
      sessionsCount: number
      totalExpectedCash: number
      totalActualCash: number
      totalVariance: number
      unapprovedVarianceCount: number
    }
  }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    const branchRes = await this.resolveAuthorizedBranches({
      companyId,
      actorEmployeeId: actorId,
      authUserId: params.authUserId,
      requiredPermission: 'pos.reports.register_variance.view',
      legacyAliasPermission: 'pos.reports.view',
      requestedBranchId: params.branchId,
      enforceRbac: params.enforceRbac,
      skipPermissionAssert: params.skipPermissionAssert,
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}
    const dateBounds = parseDateBounds(params.fromDate, params.toDate)
    const reportContext = await this.loadReportContext(companyId, params.branchId)

    const sessions = await prisma.posRegisterSession.findMany({
      where: {
        companyId,
        ...branchWhere,
        ...(params.storeId ? { storeId: params.storeId } : {}),
        ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
        ...(dateBounds ? { openedAt: dateBounds } : {}),
        ...(params.onlyWithVariance ? { cashVariance: { not: 0 } } : {}),
      },
      include: {
        branch: { select: { name: true } },
        cashRegister: { select: { registerCode: true, name: true } },
        posTerminal: { select: { terminalCode: true } },
        openedByEmployee: { select: { firstName: true, lastName: true } },
        closedByEmployee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { openedAt: 'desc' },
      take: 250,
    })

    let totalExpected = new Decimal(0)
    let totalActual = new Decimal(0)
    let totalVariance = new Decimal(0)
    let unapprovedVarianceCount = 0

    const rows: PosCashVarianceReportRow[] = sessions.map((s) => {
      const expDec = toDecimal(s.expectedCash.toString())
      const actDec = s.actualCash !== null ? toDecimal(s.actualCash.toString()) : null
      const varDec = s.cashVariance !== null ? toDecimal(s.cashVariance.toString()) : null

      totalExpected = totalExpected.plus(expDec)
      if (actDec) totalActual = totalActual.plus(actDec)
      if (varDec) {
        totalVariance = totalVariance.plus(varDec)
        if (!varDec.isZero() && s.varianceApproved === false) {
          unapprovedVarianceCount += 1
        }
      }

      return {
        registerSessionId: s.id.toString(),
        registerCode: s.cashRegister.registerCode,
        registerName: s.cashRegister.name,
        branchId: s.branchId.toString(),
        branchName: s.branch.name,
        storeId: s.storeId,
        posTerminalId: s.posTerminalId ?? null,
        terminalCode: s.posTerminal?.terminalCode ?? null,
        openedByName: `${s.openedByEmployee.firstName} ${s.openedByEmployee.lastName}`.trim(),
        closedByName: s.closedByEmployee
          ? `${s.closedByEmployee.firstName} ${s.closedByEmployee.lastName}`.trim()
          : null,
        openedAt: s.openedAt.toISOString(),
        closedAt: s.closedAt?.toISOString() ?? null,
        status: s.status,
        openingBalance: Number(roundMoney(toDecimal(s.openingBalance.toString()))),
        cashSalesTotal: Number(roundMoney(toDecimal(s.cashSalesTotal.toString()))),
        cashRefundsTotal: Number(roundMoney(toDecimal(s.cashRefundsTotal.toString()))),
        expectedCash: Number(roundMoney(expDec)),
        actualCash: actDec ? Number(roundMoney(actDec)) : null,
        cashVariance: varDec ? Number(roundMoney(varDec)) : null,
        varianceApproved: s.varianceApproved ?? null,
      }
    })

    return {
      currency: reportContext.currency,
      reportContext,
      rows,
      totals: {
        sessionsCount: rows.length,
        totalExpectedCash: Number(roundMoney(totalExpected)),
        totalActualCash: Number(roundMoney(totalActual)),
        totalVariance: Number(roundMoney(totalVariance)),
        unapprovedVarianceCount,
      },
    }
  }

  async getEmployeePerformanceReport(params: PosReportQueryParams): Promise<{
    currency: PosCurrencyInfo
    reportContext: PosReportHeaderContext
    rows: PosEmployeePerformanceRow[]
    totals: {
      shiftCount: number
      salesCount: number
      grossSales: number
      discountsGranted: number
      returnsProcessed: number
      returnsTotal: number
      netSales: number
      voidsCount: number
      cashVarianceTotal: number
      averageTicket: number
    }
  }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    const branchRes = await this.resolveAuthorizedBranches({
      companyId,
      actorEmployeeId: actorId,
      authUserId: params.authUserId,
      requiredPermission: 'pos.reports.performance.view',
      legacyAliasPermission: 'pos.reports.view',
      requestedBranchId: params.branchId,
      enforceRbac: params.enforceRbac,
      skipPermissionAssert: params.skipPermissionAssert,
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}
    const dateBounds = parseDateBounds(params.fromDate, params.toDate)
    const reportContext = await this.loadReportContext(companyId, params.branchId)

    const [shifts, invoices, returns, closedRegisters] = await Promise.all([
      prisma.posEmployeeShift.findMany({
        where: {
          companyId,
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { startedAt: dateBounds } : {}),
        },
        select: {
          employee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
        },
      }),
      prisma.salesInvoice.findMany({
        where: {
          companyId,
          salesChannel: 'POS',
          status: { in: ['POSTED', 'CANCELLED', 'REVERSED'] },
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { postedAt: dateBounds } : {}),
        },
        select: {
          status: true,
          grandTotal: true,
          discountAmount: true,
          cashierEmployee: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
        },
      }),
      prisma.salesReturn.findMany({
        where: {
          companyId,
          status: 'POSTED',
          ...branchWhere,
          ...(dateBounds ? { returnDate: dateBounds } : {}),
          originalSalesInvoice: {
            salesChannel: 'POS',
            ...(params.storeId ? { storeId: params.storeId } : {}),
            ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          },
        },
        select: {
          totalRefundAmount: true,
          createdByEmployee: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
        },
      }),
      prisma.posRegisterSession.findMany({
        where: {
          companyId,
          closedByEmployeeId: { not: null },
          cashVariance: { not: null },
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { closedAt: dateBounds } : {}),
        },
        select: {
          cashVariance: true,
          closedByEmployee: {
            select: { id: true, firstName: true, lastName: true, employeeNumber: true },
          },
        },
      }),
    ])

    type EmpAgg = {
      employeeId: string
      employeeName: string
      employeeCode: string | null
      shiftCount: number
      salesCount: number
      grossSales: Decimal
      discountsGranted: Decimal
      returnsProcessed: number
      returnsTotal: Decimal
      voidsCount: number
      cashVarianceTotal: Decimal
    }

    const map = new Map<string, EmpAgg>()
    const ensureEmp = (emp: {
      id: bigint
      firstName: string
      lastName: string
      employeeNumber: string | null
    }): EmpAgg => {
      const idStr = emp.id.toString()
      let row = map.get(idStr)
      if (!row) {
        row = {
          employeeId: idStr,
          employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
          employeeCode: emp.employeeNumber ?? null,
          shiftCount: 0,
          salesCount: 0,
          grossSales: new Decimal(0),
          discountsGranted: new Decimal(0),
          returnsProcessed: 0,
          returnsTotal: new Decimal(0),
          voidsCount: 0,
          cashVarianceTotal: new Decimal(0),
        }
        map.set(idStr, row)
      }
      return row
    }

    for (const sh of shifts) {
      const row = ensureEmp(sh.employee)
      row.shiftCount += 1
    }

    for (const inv of invoices) {
      const row = ensureEmp(inv.cashierEmployee)
      if (inv.status === 'POSTED') {
        row.salesCount += 1
        row.grossSales = row.grossSales.plus(toDecimal(inv.grandTotal.toString()))
        row.discountsGranted = row.discountsGranted.plus(toDecimal(inv.discountAmount.toString()))
      } else if (inv.status === 'CANCELLED' || inv.status === 'REVERSED') {
        row.voidsCount += 1
      }
    }

    for (const ret of returns) {
      const row = ensureEmp(ret.createdByEmployee)
      row.returnsProcessed += 1
      row.returnsTotal = row.returnsTotal.plus(toDecimal(ret.totalRefundAmount.toString()))
    }

    for (const rs of closedRegisters) {
      if (!rs.closedByEmployee || rs.cashVariance === null) continue
      const row = ensureEmp(rs.closedByEmployee)
      row.cashVarianceTotal = row.cashVarianceTotal.plus(toDecimal(rs.cashVariance.toString()))
    }

    const rows: PosEmployeePerformanceRow[] = Array.from(map.values())
      .map((r) => {
        const netSalesDec = r.grossSales.minus(r.returnsTotal)
        return {
          employeeId: r.employeeId,
          employeeName: r.employeeName,
          employeeCode: r.employeeCode,
          shiftCount: r.shiftCount,
          salesCount: r.salesCount,
          grossSales: Number(roundMoney(r.grossSales)),
          averageTicket:
            r.salesCount > 0 ? Number(roundMoney(r.grossSales.div(r.salesCount))) : 0,
          discountsGranted: Number(roundMoney(r.discountsGranted)),
          returnsProcessed: r.returnsProcessed,
          returnsTotal: Number(roundMoney(r.returnsTotal)),
          netSales: Number(roundMoney(netSalesDec)),
          voidsCount: r.voidsCount,
          cashVarianceTotal: Number(roundMoney(r.cashVarianceTotal)),
        }
      })
      .sort((a, b) => b.grossSales - a.grossSales)

    const totalsBase = rows.reduce(
      (acc, r) => ({
        shiftCount: acc.shiftCount + r.shiftCount,
        salesCount: acc.salesCount + r.salesCount,
        grossSales: Number(roundMoney(toDecimal(acc.grossSales).plus(r.grossSales))),
        discountsGranted: Number(roundMoney(toDecimal(acc.discountsGranted).plus(r.discountsGranted))),
        returnsProcessed: acc.returnsProcessed + r.returnsProcessed,
        returnsTotal: Number(roundMoney(toDecimal(acc.returnsTotal).plus(r.returnsTotal ?? 0))),
        netSales: Number(roundMoney(toDecimal(acc.netSales).plus(r.netSales ?? 0))),
        voidsCount: acc.voidsCount + r.voidsCount,
        cashVarianceTotal: Number(roundMoney(toDecimal(acc.cashVarianceTotal).plus(r.cashVarianceTotal))),
      }),
      {
        shiftCount: 0,
        salesCount: 0,
        grossSales: 0,
        discountsGranted: 0,
        returnsProcessed: 0,
        returnsTotal: 0,
        netSales: 0,
        voidsCount: 0,
        cashVarianceTotal: 0,
      }
    )

    return {
      currency: reportContext.currency,
      reportContext,
      rows,
      totals: {
        ...totalsBase,
        averageTicket:
          totalsBase.salesCount > 0
            ? Number(roundMoney(toDecimal(totalsBase.grossSales).div(totalsBase.salesCount)))
            : 0,
      },
    }
  }

  async getProductSalesReport(params: PosReportQueryParams): Promise<{
    currency: PosCurrencyInfo
    reportContext: PosReportHeaderContext
    rows: PosProductSalesReportRow[]
    byCategory: PosProductCategoryRollup[]
    totals: {
      itemCount: number
      qtySold: number
      grossAmount: number
      discountAmount: number
      taxAmount: number
      netAmount: number
      estimatedCost: number
      grossMargin: number
      marginPercent: number
    }
  }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    const branchRes = await this.resolveAuthorizedBranches({
      companyId,
      actorEmployeeId: actorId,
      authUserId: params.authUserId,
      requiredPermission: 'pos.reports.view',
      requestedBranchId: params.branchId,
      enforceRbac: params.enforceRbac,
      skipPermissionAssert: params.skipPermissionAssert,
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}
    const dateBounds = parseDateBounds(params.fromDate, params.toDate)
    const reportContext = await this.loadReportContext(companyId, params.branchId)

    const lines = await prisma.salesInvoiceLine.findMany({
      where: {
        salesInvoice: {
          companyId,
          salesChannel: 'POS',
          status: 'POSTED',
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { postedAt: dateBounds } : {}),
        },
      },
      include: {
        unitOfMeasure: { select: { code: true, symbol: true } },
        inventoryItem: {
          select: {
            id: true,
            inventoryCode: true,
            productVariant: {
              select: {
                sku: true,
                product: {
                  select: {
                    id: true,
                    name: true,
                    nameAr: true,
                    category: { select: { id: true, name: true, nameAr: true } },
                  },
                },
              },
            },
          },
        },
      },
    })

    type ProdBucket = {
      inventoryItemId: string
      sku: string
      productName: string
      productNameAr: string | null
      categoryId: string
      categoryName: string
      categoryNameAr: string | null
      uom: string
      qtySold: Decimal
      grossAmount: Decimal
      discountAmount: Decimal
      taxAmount: Decimal
      netAmount: Decimal
      estimatedCost: Decimal
    }

    const prodMap = new Map<string, ProdBucket>()
    const catMap = new Map<
      string,
      { categoryId: string; categoryName: string; categoryNameAr: string | null; qtySold: Decimal; netAmount: Decimal }
    >()

    let totalNet = new Decimal(0)

    for (const l of lines) {
      const itemId = l.inventoryItemId.toString()
      const prod = l.inventoryItem.productVariant?.product
      const cat = prod?.category
      const catId = cat?.id ? cat.id.toString() : 'UNCATEGORIZED'
      const catName = cat?.name ?? 'Uncategorized'
      const catNameAr = cat?.nameAr ?? null

      const qtyDec = toDecimal(l.quantity.toString())
      const grossDec = qtyDec.times(toDecimal(l.unitPrice.toString()))
      const discDec = toDecimal(l.discountAmount.toString())
      const taxDec = toDecimal(l.taxAmount.toString())
      const netDec = toDecimal(l.lineTotal.toString())
      const costDec = qtyDec.times(toDecimal(l.unitCostSnapshot.toString()))

      totalNet = totalNet.plus(netDec)

      let pb = prodMap.get(itemId)
      if (!pb) {
        pb = {
          inventoryItemId: itemId,
          sku: l.inventoryItem.productVariant?.sku || l.inventoryItem.inventoryCode,
          productName: prod?.name || l.inventoryItem.inventoryCode,
          productNameAr: prod?.nameAr ?? null,
          categoryId: catId,
          categoryName: catName,
          categoryNameAr: catNameAr,
          uom: l.unitOfMeasure?.symbol || l.unitOfMeasure?.code || 'EA',
          qtySold: new Decimal(0),
          grossAmount: new Decimal(0),
          discountAmount: new Decimal(0),
          taxAmount: new Decimal(0),
          netAmount: new Decimal(0),
          estimatedCost: new Decimal(0),
        }
        prodMap.set(itemId, pb)
      }
      pb.qtySold = pb.qtySold.plus(qtyDec)
      pb.grossAmount = pb.grossAmount.plus(grossDec)
      pb.discountAmount = pb.discountAmount.plus(discDec)
      pb.taxAmount = pb.taxAmount.plus(taxDec)
      pb.netAmount = pb.netAmount.plus(netDec)
      pb.estimatedCost = pb.estimatedCost.plus(costDec)

      let cb = catMap.get(catId)
      if (!cb) {
        cb = {
          categoryId: catId,
          categoryName: catName,
          categoryNameAr: catNameAr,
          qtySold: new Decimal(0),
          netAmount: new Decimal(0),
        }
        catMap.set(catId, cb)
      }
      cb.qtySold = cb.qtySold.plus(qtyDec)
      cb.netAmount = cb.netAmount.plus(netDec)
    }

    const rows: PosProductSalesReportRow[] = Array.from(prodMap.values())
      .map((pb) => {
        const marginDec = pb.netAmount.minus(pb.estimatedCost)
        const marginPct = pb.netAmount.gt(0) ? marginDec.div(pb.netAmount).times(100) : new Decimal(0)
        const sharePct = totalNet.gt(0) ? pb.netAmount.div(totalNet).times(100) : new Decimal(0)
        return {
          inventoryItemId: pb.inventoryItemId,
          sku: pb.sku,
          productName: pb.productName,
          productNameAr: pb.productNameAr,
          categoryId: pb.categoryId,
          categoryName: pb.categoryName,
          categoryNameAr: pb.categoryNameAr,
          uom: pb.uom,
          qtySold: Number(pb.qtySold.toFixed(4)),
          grossAmount: Number(roundMoney(pb.grossAmount)),
          discountAmount: Number(roundMoney(pb.discountAmount)),
          taxAmount: Number(roundMoney(pb.taxAmount)),
          netAmount: Number(roundMoney(pb.netAmount)),
          estimatedCost: Number(roundMoney(pb.estimatedCost)),
          grossMargin: Number(roundMoney(marginDec)),
          marginPercent: Number(marginPct.toFixed(2)),
          sharePercent: Number(sharePct.toFixed(2)),
        }
      })
      .sort((a, b) => b.netAmount - a.netAmount)

    const byCategory: PosProductCategoryRollup[] = Array.from(catMap.values())
      .map((cb) => ({
        categoryId: cb.categoryId,
        categoryName: cb.categoryName,
        categoryNameAr: cb.categoryNameAr,
        qtySold: Number(cb.qtySold.toFixed(4)),
        netAmount: Number(roundMoney(cb.netAmount)),
        sharePercent: totalNet.gt(0) ? Number(cb.netAmount.div(totalNet).times(100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.netAmount - a.netAmount)

    const totalsDec = rows.reduce(
      (acc, r) => ({
        qtySold: acc.qtySold.plus(r.qtySold),
        grossAmount: acc.grossAmount.plus(r.grossAmount),
        discountAmount: acc.discountAmount.plus(r.discountAmount),
        taxAmount: acc.taxAmount.plus(r.taxAmount),
        netAmount: acc.netAmount.plus(r.netAmount),
        estimatedCost: acc.estimatedCost.plus(r.estimatedCost),
      }),
      {
        qtySold: new Decimal(0),
        grossAmount: new Decimal(0),
        discountAmount: new Decimal(0),
        taxAmount: new Decimal(0),
        netAmount: new Decimal(0),
        estimatedCost: new Decimal(0),
      }
    )
    const totalMarginDec = totalsDec.netAmount.minus(totalsDec.estimatedCost)

    return {
      currency: reportContext.currency,
      reportContext,
      rows,
      byCategory,
      totals: {
        itemCount: rows.length,
        qtySold: Number(totalsDec.qtySold.toFixed(4)),
        grossAmount: Number(roundMoney(totalsDec.grossAmount)),
        discountAmount: Number(roundMoney(totalsDec.discountAmount)),
        taxAmount: Number(roundMoney(totalsDec.taxAmount)),
        netAmount: Number(roundMoney(totalsDec.netAmount)),
        estimatedCost: Number(roundMoney(totalsDec.estimatedCost)),
        grossMargin: Number(roundMoney(totalMarginDec)),
        marginPercent: totalsDec.netAmount.gt(0)
          ? Number(totalMarginDec.div(totalsDec.netAmount).times(100).toFixed(2))
          : 0,
      },
    }
  }

  async getPaymentMixReport(params: PosReportQueryParams): Promise<{
    currency: PosCurrencyInfo
    reportContext: PosReportHeaderContext
    rows: PosPaymentMixReportRow[]
    totals: {
      transactionCount: number
      totalAmount: number
      averageTicket: number
    }
  }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    const branchRes = await this.resolveAuthorizedBranches({
      companyId,
      actorEmployeeId: actorId,
      authUserId: params.authUserId,
      requiredPermission: 'pos.reports.view',
      requestedBranchId: params.branchId,
      enforceRbac: params.enforceRbac,
      skipPermissionAssert: params.skipPermissionAssert,
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}
    const dateBounds = parseDateBounds(params.fromDate, params.toDate)
    const reportContext = await this.loadReportContext(companyId, params.branchId)

    const allocations = await prisma.paymentAllocation.findMany({
      where: {
        paymentTransaction: {
          status: { not: 'REVERSED' },
        },
        salesInvoice: {
          companyId,
          salesChannel: 'POS',
          status: 'POSTED',
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { postedAt: dateBounds } : {}),
        },
      },
      select: {
        allocatedAmount: true,
        paymentTransaction: {
          select: {
            paymentMethod: true,
            paymentMethodRef: { select: { code: true, name: true, nameAr: true } },
          },
        },
      },
    })

    const mixMap = new Map<
      string,
      { count: number; amount: Decimal; code?: string | null; name?: string | null; nameAr?: string | null }
    >()
    let grandTotal = new Decimal(0)
    let grandCount = 0

    for (const alloc of allocations) {
      const ref = alloc.paymentTransaction.paymentMethodRef
      const method = ref?.code ?? alloc.paymentTransaction.paymentMethod
      const amt = toDecimal(alloc.allocatedAmount.toString())
      grandTotal = grandTotal.plus(amt)
      grandCount += 1
      const entry = mixMap.get(method) ?? {
        count: 0,
        amount: new Decimal(0),
        code: ref?.code ?? alloc.paymentTransaction.paymentMethod,
        name: ref?.name ?? null,
        nameAr: ref?.nameAr ?? null,
      }
      entry.count += 1
      entry.amount = entry.amount.plus(amt)
      mixMap.set(method, entry)
    }

    const rows: PosPaymentMixReportRow[] = Array.from(mixMap.entries())
      .map(([paymentMethod, info]) => ({
        paymentMethod,
        paymentMethodCode: info.code ?? paymentMethod,
        paymentMethodName: info.name ?? null,
        paymentMethodNameAr: info.nameAr ?? null,
        transactionCount: info.count,
        totalAmount: Number(roundMoney(info.amount)),
        averageTicket: info.count > 0 ? Number(roundMoney(info.amount.div(info.count))) : 0,
        sharePercent: grandTotal.gt(0) ? Number(info.amount.div(grandTotal).times(100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount)

    return {
      currency: reportContext.currency,
      reportContext,
      rows,
      totals: {
        transactionCount: grandCount,
        totalAmount: Number(roundMoney(grandTotal)),
        averageTicket: grandCount > 0 ? Number(roundMoney(grandTotal.div(grandCount))) : 0,
      },
    }
  }

  async getRegisterXZReport(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint
    authUserId?: string | null
    registerSessionId: string
    canViewBlindCount?: boolean
    enforceRbac?: boolean
    skipPermissionAssert?: boolean
  }): Promise<PosRegisterXZReportDto> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    const branchRes = await this.resolveAuthorizedBranches({
      companyId,
      actorEmployeeId: actorId,
      authUserId: params.authUserId,
      requiredPermission: 'pos.reports.register_variance.view',
      legacyAliasPermission: 'pos.reports.view',
      enforceRbac: params.enforceRbac,
      skipPermissionAssert: params.skipPermissionAssert,
    })

    const session = await prisma.posRegisterSession.findFirst({
      where: {
        id: BigInt(params.registerSessionId),
        companyId,
      },
      include: {
        company: {
          include: {
            defaultCurrency: { select: { code: true, symbol: true, decimalPlaces: true } },
          },
        },
        branch: {
          include: {
            branchAddresses: {
              include: { address: { include: { country: true, region: true } } },
              orderBy: { isPrimary: 'desc' },
              take: 1,
            },
          },
        },
        store: { select: { name: true } },
        cashRegister: {
          include: {
            currency: { select: { code: true, symbol: true, decimalPlaces: true } },
          },
        },
        posTerminal: { select: { id: true, terminalCode: true, name: true } },
        openedByEmployee: { select: { firstName: true, lastName: true } },
        closedByEmployee: { select: { firstName: true, lastName: true } },
        reconciledByEmployee: { select: { firstName: true, lastName: true } },
        forceClosedByEmployee: { select: { firstName: true, lastName: true } },
        cashMovements: {
          include: {
            performedByEmployee: { select: { firstName: true, lastName: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    })

    if (!session) {
      throw new Error(`Register session #${params.registerSessionId} not found.`)
    }

    if (
      branchRes.effectiveBranchIds !== null &&
      !branchRes.effectiveBranchIds.some((b) => b === session.branchId)
    ) {
      throw new PosAuthorizationError(
        `Cross-branch access denied for register session #${params.registerSessionId}.`,
        'RBAC_DENIED'
      )
    }

    const [invoices, blindSetting] = await Promise.all([
      prisma.salesInvoice.findMany({
        where: {
          companyId,
          registerSessionId: session.id,
        },
        include: {
          paymentAllocations: {
            select: {
              allocatedAmount: true,
              paymentTransaction: {
                select: {
                  paymentMethod: true,
                  status: true,
                  paymentMethodRef: { select: { code: true, name: true, nameAr: true } },
                },
              },
            },
          },
          returns: {
            where: { status: 'POSTED' },
            select: { id: true, totalRefundAmount: true },
          },
        },
      }),
      prisma.posSetting.findFirst({
        where: {
          companyId,
          settingGroup: 'REGISTER',
          settingKey: 'require_blind_cash_count',
        },
        orderBy: { updatedAt: 'desc' },
      }),
    ])

    let invoiceCount = 0
    let voidsCount = 0
    let grossSalesDec = new Decimal(0)
    let discountTotalDec = new Decimal(0)
    let taxTotalDec = new Decimal(0)
    let totalBilledDec = new Decimal(0)
    let returnsCount = 0
    let returnsTotalDec = new Decimal(0)
    const tenderMap = new Map<
      string,
      { count: number; amount: Decimal; code?: string | null; name?: string | null; nameAr?: string | null }
    >()

    for (const inv of invoices) {
      if (inv.status === 'POSTED') {
        invoiceCount += 1
        grossSalesDec = grossSalesDec.plus(toDecimal(inv.subtotal.toString()))
        discountTotalDec = discountTotalDec.plus(toDecimal(inv.discountAmount.toString()))
        taxTotalDec = taxTotalDec.plus(toDecimal(inv.taxAmount.toString()))
        totalBilledDec = totalBilledDec.plus(toDecimal(inv.grandTotal.toString()))

        for (const alloc of inv.paymentAllocations) {
          if (alloc.paymentTransaction.status === 'REVERSED') continue
          const ref = alloc.paymentTransaction.paymentMethodRef
          const method = ref?.code ?? alloc.paymentTransaction.paymentMethod
          const cur = tenderMap.get(method) ?? {
            count: 0,
            amount: new Decimal(0),
            code: ref?.code ?? alloc.paymentTransaction.paymentMethod,
            name: ref?.name ?? null,
            nameAr: ref?.nameAr ?? null,
          }
          cur.count += 1
          cur.amount = cur.amount.plus(toDecimal(alloc.allocatedAmount.toString()))
          tenderMap.set(method, cur)
        }
      } else if (inv.status === 'CANCELLED' || inv.status === 'REVERSED') {
        voidsCount += 1
      }

      for (const ret of inv.returns) {
        returnsCount += 1
        returnsTotalDec = returnsTotalDec.plus(toDecimal(ret.totalRefundAmount.toString()))
      }
    }

    const netRevenueDec = totalBilledDec.minus(returnsTotalDec)
    const avgTicketDec = invoiceCount > 0 ? totalBilledDec.div(invoiceCount) : new Decimal(0)

    const isBlindActive =
      session.status === 'OPEN' &&
      blindSetting?.settingValue === true &&
      params.canViewBlindCount === false

    const curObj = session.cashRegister.currency ?? session.company.defaultCurrency
    const currency: PosCurrencyInfo = curObj
      ? { code: curObj.code, symbol: curObj.symbol, decimalPlaces: curObj.decimalPlaces }
      : { code: 'USD', symbol: '$', decimalPlaces: 2 }

    const primaryAddr = session.branch.branchAddresses?.[0]?.address
    const branchAddress = primaryAddr
      ? [
          primaryAddr.buildingNumber,
          primaryAddr.street,
          primaryAddr.district,
          primaryAddr.cityName,
          primaryAddr.region?.name,
          primaryAddr.country?.name,
        ]
          .filter(Boolean)
          .join(', ')
      : null

    return {
      reportKind: session.status === 'OPEN' ? 'X_REPORT' : 'Z_REPORT',
      registerSessionId: session.id.toString(),
      registerCode: session.cashRegister.registerCode,
      registerName: session.cashRegister.name,
      status: session.status as PosRegisterXZReportDto['status'],
      branchName: session.branch.name,
      branchPhone: session.branch.phone ?? null,
      branchAddress,
      storeName: session.store.name,
      terminalCode: session.posTerminal?.terminalCode ?? null,
      terminalName: session.posTerminal?.name ?? null,
      companyName: session.company.commercialName || session.company.legalName,
      companyTaxNumber: session.company.taxNumber ?? null,
      currency,
      openedByName: `${session.openedByEmployee.firstName} ${session.openedByEmployee.lastName}`.trim(),
      closedByName: session.closedByEmployee
        ? `${session.closedByEmployee.firstName} ${session.closedByEmployee.lastName}`.trim()
        : null,
      reconciledByName: session.reconciledByEmployee
        ? `${session.reconciledByEmployee.firstName} ${session.reconciledByEmployee.lastName}`.trim()
        : null,
      forceClosedByName: session.forceClosedByEmployee
        ? `${session.forceClosedByEmployee.firstName} ${session.forceClosedByEmployee.lastName}`.trim()
        : null,
      openedAt: session.openedAt.toISOString(),
      closedAt: session.closedAt?.toISOString() ?? null,
      reconciledAt: session.reconciledAt?.toISOString() ?? null,
      generatedAt: new Date().toISOString(),
      blindCountMasked: isBlindActive,
      salesSummary: {
        invoiceCount,
        voidsCount,
        grossSales: Number(roundMoney(grossSalesDec)),
        discountTotal: Number(roundMoney(discountTotalDec)),
        taxTotal: Number(roundMoney(taxTotalDec)),
        totalBilled: Number(roundMoney(totalBilledDec)),
        returnsCount,
        returnsTotal: Number(roundMoney(returnsTotalDec)),
        netRevenue: Number(roundMoney(netRevenueDec)),
        averageTicket: Number(roundMoney(avgTicketDec)),
      },
      tenders: Array.from(tenderMap.entries())
        .map(([paymentMethod, info]) => ({
          paymentMethod,
          paymentMethodCode: info.code ?? paymentMethod,
          paymentMethodName: info.name ?? null,
          paymentMethodNameAr: info.nameAr ?? null,
          count: info.count,
          amount: Number(roundMoney(info.amount)),
        }))
        .sort((a, b) => b.amount - a.amount),
      drawerReconciliation: {
        openingBalance: Number(roundMoney(toDecimal(session.openingBalance.toString()))),
        cashSalesTotal: Number(roundMoney(toDecimal(session.cashSalesTotal.toString()))),
        cashInTotal: Number(roundMoney(toDecimal(session.cashInTotal.toString()))),
        cashOutTotal: Number(roundMoney(toDecimal(session.cashOutTotal.toString()))),
        cashRefundsTotal: Number(roundMoney(toDecimal(session.cashRefundsTotal.toString()))),
        adjustmentTotal: Number(roundMoney(toDecimal(session.adjustmentTotal.toString()))),
        expectedCash: isBlindActive
          ? null
          : Number(roundMoney(toDecimal(session.expectedCash.toString()))),
        actualCash:
          session.actualCash !== null
            ? Number(roundMoney(toDecimal(session.actualCash.toString())))
            : null,
        cashVariance:
          session.cashVariance !== null
            ? Number(roundMoney(toDecimal(session.cashVariance.toString())))
            : null,
        varianceApproved: session.varianceApproved ?? null,
        closingNotes: session.closingNotes ?? null,
        forceCloseReason: session.forceCloseReason ?? null,
      },
      cashMovements: session.cashMovements.map((m) => ({
        id: m.id.toString(),
        movementType: m.movementType,
        amount: Number(roundMoney(toDecimal(m.amount.toString()))),
        reason: m.reason ?? null,
        performedByName: m.performedByEmployee
          ? `${m.performedByEmployee.firstName} ${m.performedByEmployee.lastName}`.trim()
          : null,
        createdAt: m.createdAt.toISOString(),
      })),
    }
  }

  async queryAuditLogs(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint
    authUserId?: string | null
    branchId?: string
    filter?: PosAuditLogFilter
    enforceRbac?: boolean
    skipPermissionAssert?: boolean
  }): Promise<{
    total: number
    limit: number
    offset: number
    logs: PosAuditLogEntryDto[]
  }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    const branchRes = await this.resolveAuthorizedBranches({
      companyId,
      actorEmployeeId: actorId,
      authUserId: params.authUserId,
      requiredPermission: 'pos.admin.audit.view',
      requestedBranchId: params.branchId,
      enforceRbac: params.enforceRbac,
      skipPermissionAssert: params.skipPermissionAssert,
    })

    const raw = await posAuditService.queryLogs(companyId, params.filter ?? {})

    let logs: PosAuditLogEntryDto[] = raw.logs.map((l) => ({
      ...l,
      oldValues: l.oldValues as PosJsonObject | null,
      newValues: l.newValues as PosJsonObject | null,
    }))

    // Branch-scoped auditors see logs tied to terminals or branches within their authorized branch list
    if (branchRes.effectiveBranchIds !== null) {
      const allowedSet = new Set(branchRes.effectiveBranchIds.map((b) => b.toString()))
      const branchTerminals = await prisma.posTerminal.findMany({
        where: { companyId, branchId: { in: branchRes.effectiveBranchIds } },
        select: { id: true },
      })
      const allowedTerminalSet = new Set(branchTerminals.map((t) => t.id))

      logs = logs.filter((entry) => {
        const nv = entry.newValues ?? {}
        const nvBranchId = typeof nv.branchId === 'string' ? nv.branchId : null
        const nvTermId =
          typeof nv.terminalId === 'string'
            ? nv.terminalId
            : typeof nv.posTerminalId === 'string'
              ? nv.posTerminalId
              : null
        if (nvBranchId) return allowedSet.has(nvBranchId)
        if (nvTermId) return allowedTerminalSet.has(nvTermId)
        if (entry.targetEntityType === 'POS_TERMINAL') {
          return allowedTerminalSet.has(entry.targetEntityId)
        }
        return false
      })
    }

    return {
      total: branchRes.effectiveBranchIds !== null ? logs.length : raw.total,
      limit: raw.limit,
      offset: raw.offset,
      logs,
    }
  }

  async exportReportCsv(
    params: PosReportQueryParams & {
      reportType:
        | 'DAILY_SALES'
        | 'CASH_VARIANCE'
        | 'EMPLOYEE_PERFORMANCE'
        | 'PRODUCT_SALES'
        | 'PAYMENT_MIX'
    }
  ): Promise<{ filename: string; mimeType: string; content: string }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    if (params.enforceRbac !== false && actorId && !params.skipPermissionAssert) {
      await posAuthorizationService.assertAccess({
        companyId,
        employeeId: actorId,
        authUserId: params.authUserId,
        requiredPermission: 'pos.reports.export',
        legacyAliasPermission: 'pos.reports.view',
        requireAssignedToTerminal: false,
      })
    }

    const stamp = new Date().toISOString().slice(0, 10)
    const withUtf8Bom = (lines: string[]) => `\uFEFF${lines.join('\n')}`

    if (params.reportType === 'DAILY_SALES') {
      const { rows } = await this.getTerminalSalesReport(params)
      const headers = [
        'Date',
        'Terminal Code',
        'Terminal Name',
        'Invoices',
        'Gross Sales',
        'Discounts',
        'Tax',
        'Net Sales',
        'Returns',
        'Net Revenue',
        'Cash',
        'Card',
        'Other Tenders',
      ]
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.date,
            r.terminalCode,
            r.terminalName,
            r.invoiceCount,
            r.grossSales.toFixed(2),
            r.discountTotal.toFixed(2),
            r.taxTotal.toFixed(2),
            r.netSales.toFixed(2),
            r.returnsTotal.toFixed(2),
            r.netRevenue.toFixed(2),
            r.cashTotal.toFixed(2),
            r.cardTotal.toFixed(2),
            r.otherPaymentsTotal.toFixed(2),
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ]
      return {
        filename: `pos-terminal-sales-${stamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: withUtf8Bom(lines),
      }
    }

    if (params.reportType === 'CASH_VARIANCE') {
      const { rows } = await this.getCashVarianceReport(params)
      const headers = [
        'Register Session ID',
        'Register Code',
        'Branch',
        'Terminal',
        'Opened By',
        'Closed By',
        'Status',
        'Opening Balance',
        'Cash Sales',
        'Cash Refunds',
        'Expected Cash',
        'Actual Cash',
        'Variance',
        'Variance Approved',
      ]
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.registerSessionId,
            r.registerCode,
            r.branchName,
            r.terminalCode ?? '-',
            r.openedByName,
            r.closedByName ?? '-',
            r.status,
            r.openingBalance.toFixed(2),
            r.cashSalesTotal.toFixed(2),
            r.cashRefundsTotal.toFixed(2),
            r.expectedCash.toFixed(2),
            r.actualCash !== null ? r.actualCash.toFixed(2) : '',
            r.cashVariance !== null ? r.cashVariance.toFixed(2) : '',
            r.varianceApproved === null ? '' : r.varianceApproved ? 'YES' : 'NO',
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ]
      return {
        filename: `pos-cash-variance-${stamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: withUtf8Bom(lines),
      }
    }

    if (params.reportType === 'PRODUCT_SALES') {
      const { rows } = await this.getProductSalesReport(params)
      const headers = [
        'SKU',
        'Product Name',
        'Category',
        'UOM',
        'Qty Sold',
        'Gross Amount',
        'Discount',
        'Tax',
        'Net Amount',
        'Estimated Cost',
        'Gross Margin',
        'Margin %',
        'Share %',
      ]
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.sku,
            r.productName,
            r.categoryName,
            r.uom,
            r.qtySold.toFixed(4),
            r.grossAmount.toFixed(2),
            r.discountAmount.toFixed(2),
            r.taxAmount.toFixed(2),
            r.netAmount.toFixed(2),
            r.estimatedCost.toFixed(2),
            r.grossMargin.toFixed(2),
            r.marginPercent.toFixed(2),
            r.sharePercent.toFixed(2),
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ]
      return {
        filename: `pos-product-sales-${stamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: withUtf8Bom(lines),
      }
    }

    if (params.reportType === 'PAYMENT_MIX') {
      const { rows } = await this.getPaymentMixReport(params)
      const headers = [
        'Payment Method',
        'Transactions',
        'Total Collected',
        'Average Ticket',
        'Share %',
      ]
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.paymentMethod,
            r.transactionCount,
            r.totalAmount.toFixed(2),
            r.averageTicket.toFixed(2),
            r.sharePercent.toFixed(2),
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ]
      return {
        filename: `pos-payment-mix-${stamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: withUtf8Bom(lines),
      }
    }

    const { rows } = await this.getEmployeePerformanceReport(params)
    const headers = [
      'Employee ID',
      'Employee Code',
      'Employee Name',
      'Shifts',
      'Sales Count',
      'Gross Sales',
      'Avg Ticket',
      'Discounts Granted',
      'Returns Processed',
      'Returns Total',
      'Net Sales',
      'Voids Count',
      'Cash Variance Total',
    ]
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) =>
        [
          r.employeeId,
          r.employeeCode ?? '',
          r.employeeName,
          r.shiftCount,
          r.salesCount,
          r.grossSales.toFixed(2),
          r.averageTicket.toFixed(2),
          r.discountsGranted.toFixed(2),
          r.returnsProcessed,
          (r.returnsTotal ?? 0).toFixed(2),
          (r.netSales ?? r.grossSales).toFixed(2),
          r.voidsCount,
          r.cashVarianceTotal.toFixed(2),
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ]
    return {
      filename: `pos-employee-performance-${stamp}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content: withUtf8Bom(lines),
    }
  }
}

export const posReportsService = new PosReportsService()
