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
  PosDailySalesReportRow,
  PosEmployeePerformanceRow,
  PosJsonObject,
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
}

export interface PosDashboardKpisDto {
  health: PosTerminalHealthSummary
  salesSummary: {
    invoiceCount: number
    grossSales: number
    discountTotal: number
    taxTotal: number
    netSales: number
    returnsCount: number
    returnsTotal: number
    cashVarianceTotal: number
    pendingOfflineCount: number
  }
  paymentMix: Array<{
    paymentMethod: string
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
    range.gte = new Date(fromDate)
  }
  if (toDate) {
    const d = new Date(toDate)
    if (toDate.length <= 10) {
      d.setUTCHours(23, 59, 59, 999)
    }
    range.lte = d
  }
  return range
}

export class PosReportsService {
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
  }): Promise<BranchAccessResolution> {
    if (params.enforceRbac === false || !params.actorEmployeeId) {
      return {
        allowedBranchIds: null,
        effectiveBranchIds: params.requestedBranchId ? [BigInt(params.requestedBranchId)] : null,
      }
    }

    await posAuthorizationService.assertAccess({
      companyId: params.companyId,
      employeeId: params.actorEmployeeId,
      authUserId: params.authUserId,
      requiredPermission: params.requiredPermission,
      legacyAliasPermission: params.legacyAliasPermission,
      requireAssignedToTerminal: false,
    })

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
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}

    const dateBounds = parseDateBounds(params.fromDate, params.toDate)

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
                select: { paymentMethod: true, status: true },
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
    const payMixMap = new Map<string, { amount: Decimal; count: number }>()

    for (const inv of invoices) {
      grossSalesDec = grossSalesDec.plus(toDecimal(inv.subtotal.toString()))
      discountDec = discountDec.plus(toDecimal(inv.discountAmount.toString()))
      taxDec = taxDec.plus(toDecimal(inv.taxAmount.toString()))
      netSalesDec = netSalesDec.plus(toDecimal(inv.grandTotal.toString()))

      for (const alloc of inv.paymentAllocations) {
        if (alloc.paymentTransaction.status === 'REVERSED') continue
        const method = alloc.paymentTransaction.paymentMethod
        const existing = payMixMap.get(method) ?? { amount: new Decimal(0), count: 0 }
        existing.amount = existing.amount.plus(toDecimal(alloc.allocatedAmount.toString()))
        existing.count += 1
        payMixMap.set(method, existing)
      }
    }

    let returnsTotalDec = new Decimal(0)
    for (const ret of returns) {
      returnsTotalDec = returnsTotalDec.plus(toDecimal(ret.totalRefundAmount.toString()))
    }

    let varianceTotalDec = new Decimal(0)
    for (const rs of registerSessions) {
      if (rs.cashVariance !== null) {
        varianceTotalDec = varianceTotalDec.plus(toDecimal(rs.cashVariance.toString()))
      }
    }

    return {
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
        cashVarianceTotal: Number(roundMoney(varianceTotalDec)),
        pendingOfflineCount,
      },
      paymentMix: Array.from(payMixMap.entries())
        .map(([paymentMethod, info]) => ({
          paymentMethod,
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
    rows: PosDailySalesReportRow[]
    totals: {
      invoiceCount: number
      grossSales: number
      discountTotal: number
      taxTotal: number
      netSales: number
      returnsTotal: number
      cashTotal: number
      cardTotal: number
      otherPaymentsTotal: number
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
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}
    const dateBounds = parseDateBounds(params.fromDate, params.toDate)

    const [invoices, returns] = await Promise.all([
      prisma.salesInvoice.findMany({
        where: {
          companyId,
          salesChannel: 'POS',
          status: 'POSTED',
          posTerminalId: params.terminalId ? params.terminalId : { not: null },
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(dateBounds ? { invoiceDate: dateBounds } : {}),
        },
        include: {
          posTerminal: { select: { id: true, terminalCode: true, name: true } },
          paymentAllocations: {
            select: {
              allocatedAmount: true,
              paymentTransaction: { select: { paymentMethod: true, status: true } },
            },
          },
        },
        orderBy: { invoiceDate: 'desc' },
      }),
      prisma.salesReturn.findMany({
        where: {
          companyId,
          status: 'POSTED',
          ...branchWhere,
          ...(dateBounds ? { returnDate: dateBounds } : {}),
          originalSalesInvoice: {
            salesChannel: 'POS',
            posTerminalId: params.terminalId ? params.terminalId : { not: null },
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
        }
        buckets.set(key, b)
      }
      return b
    }

    for (const inv of invoices) {
      if (!inv.posTerminalId) continue
      const d = inv.invoiceDate.toISOString().slice(0, 10)
      const b = ensureBucket(
        d,
        inv.posTerminalId,
        inv.posTerminal?.terminalCode ?? inv.posTerminalId,
        inv.posTerminal?.name ?? 'Terminal'
      )
      b.invoiceCount += 1
      b.grossSales = b.grossSales.plus(toDecimal(inv.subtotal.toString()))
      b.discountTotal = b.discountTotal.plus(toDecimal(inv.discountAmount.toString()))
      b.taxTotal = b.taxTotal.plus(toDecimal(inv.taxAmount.toString()))
      b.netSales = b.netSales.plus(toDecimal(inv.grandTotal.toString()))

      for (const alloc of inv.paymentAllocations) {
        if (alloc.paymentTransaction.status === 'REVERSED') continue
        const amt = toDecimal(alloc.allocatedAmount.toString())
        if (alloc.paymentTransaction.paymentMethod === 'CASH') {
          b.cashTotal = b.cashTotal.plus(amt)
        } else if (alloc.paymentTransaction.paymentMethod === 'CARD') {
          b.cardTotal = b.cardTotal.plus(amt)
        } else {
          b.otherPaymentsTotal = b.otherPaymentsTotal.plus(amt)
        }
      }
    }

    for (const ret of returns) {
      const termId = ret.originalSalesInvoice.posTerminalId
      if (!termId) continue
      const d = ret.returnDate.toISOString().slice(0, 10)
      const b = ensureBucket(
        d,
        termId,
        ret.originalSalesInvoice.posTerminal?.terminalCode ?? termId,
        ret.originalSalesInvoice.posTerminal?.name ?? 'Terminal'
      )
      b.returnsTotal = b.returnsTotal.plus(toDecimal(ret.totalRefundAmount.toString()))
    }

    const rows: PosDailySalesReportRow[] = Array.from(buckets.values())
      .map((b) => ({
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
        cashTotal: Number(roundMoney(b.cashTotal)),
        cardTotal: Number(roundMoney(b.cardTotal)),
        otherPaymentsTotal: Number(roundMoney(b.otherPaymentsTotal)),
      }))
      .sort((a, b) => (a.date === b.date ? a.terminalCode.localeCompare(b.terminalCode) : b.date.localeCompare(a.date)))

    const totals = rows.reduce(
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

    return { rows, totals }
  }

  async getCashVarianceReport(params: PosReportQueryParams): Promise<{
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
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}
    const dateBounds = parseDateBounds(params.fromDate, params.toDate)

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
    rows: PosEmployeePerformanceRow[]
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
    })

    const branchWhere =
      branchRes.effectiveBranchIds !== null
        ? { branchId: { in: branchRes.effectiveBranchIds } }
        : {}
    const dateBounds = parseDateBounds(params.fromDate, params.toDate)

    const [shifts, invoices, returns, closedRegisters] = await Promise.all([
      prisma.posEmployeeShift.findMany({
        where: {
          companyId,
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { startedAt: dateBounds } : {}),
        },
        include: {
          employee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
        },
      }),
      prisma.salesInvoice.findMany({
        where: {
          companyId,
          salesChannel: 'POS',
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { invoiceDate: dateBounds } : {}),
        },
        include: {
          cashierEmployee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
        },
      }),
      prisma.salesReturn.findMany({
        where: {
          companyId,
          status: 'POSTED',
          ...branchWhere,
          ...(dateBounds ? { returnDate: dateBounds } : {}),
          originalSalesInvoice: { salesChannel: 'POS' },
        },
        include: {
          createdByEmployee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
        },
      }),
      prisma.posRegisterSession.findMany({
        where: {
          companyId,
          closedByEmployeeId: { not: null },
          ...branchWhere,
          ...(params.storeId ? { storeId: params.storeId } : {}),
          ...(params.terminalId ? { posTerminalId: params.terminalId } : {}),
          ...(dateBounds ? { closedAt: dateBounds } : {}),
        },
        include: {
          closedByEmployee: { select: { id: true, firstName: true, lastName: true, employeeNumber: true } },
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
    }

    for (const rs of closedRegisters) {
      if (!rs.closedByEmployee || rs.cashVariance === null) continue
      const row = ensureEmp(rs.closedByEmployee)
      row.cashVarianceTotal = row.cashVarianceTotal.plus(toDecimal(rs.cashVariance.toString()))
    }

    const rows: PosEmployeePerformanceRow[] = Array.from(map.values())
      .map((r) => ({
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        employeeCode: r.employeeCode,
        shiftCount: r.shiftCount,
        salesCount: r.salesCount,
        grossSales: Number(roundMoney(r.grossSales)),
        averageTicket:
          r.salesCount > 0
            ? Number(roundMoney(r.grossSales.div(r.salesCount)))
            : 0,
        discountsGranted: Number(roundMoney(r.discountsGranted)),
        returnsProcessed: r.returnsProcessed,
        voidsCount: r.voidsCount,
        cashVarianceTotal: Number(roundMoney(r.cashVarianceTotal)),
      }))
      .sort((a, b) => b.grossSales - a.grossSales)

    return { rows }
  }

  async queryAuditLogs(params: {
    companyId: string | bigint
    actorEmployeeId?: string | bigint
    authUserId?: string | null
    branchId?: string
    filter?: PosAuditLogFilter
    enforceRbac?: boolean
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
      reportType: 'DAILY_SALES' | 'CASH_VARIANCE' | 'EMPLOYEE_PERFORMANCE'
    }
  ): Promise<{ filename: string; mimeType: string; content: string }> {
    const companyId = BigInt(String(params.companyId))
    const actorId = params.actorEmployeeId ? BigInt(String(params.actorEmployeeId)) : undefined

    if (params.enforceRbac !== false && actorId) {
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
        content: lines.join('\n'),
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
        content: lines.join('\n'),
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
      content: lines.join('\n'),
    }
  }
}

export const posReportsService = new PosReportsService()
