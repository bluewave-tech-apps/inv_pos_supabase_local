/**
 * POS Dashboards, Operational/Financial Reports & Audit Log Server Functions (US7: T056)
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { prisma } from '@/lib/db/prisma'
import { posAuthorizationService } from '../services/pos-authorization.service'
import { posReportsService } from '../services/pos-reports.service'
import { requireAuthorizedPosContext } from '../utils/pos-request-guard.server'

const ReportFilterInputSchema = z
  .object({
    branchId: z.string().optional(),
    storeId: z.string().optional(),
    terminalId: z.string().optional(),
    fromDate: z.string().optional(),
    toDate: z.string().optional(),
    onlyWithVariance: z.boolean().optional(),
  })
  .optional()

export const getPosReportFilterOptionsServerFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.reports.view',
      legacyAliasPermission: 'pos.admin.view',
      requireAssignedToTerminal: false,
    })

    const [branches, stores, terminals] = await Promise.all([
      prisma.branch.findMany({
        where: { companyId: ctx.companyId, isActive: true },
        select: { id: true, branchCode: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.store.findMany({
        where: { branch: { companyId: ctx.companyId }, isActive: true },
        select: { id: true, storeCode: true, name: true, branchId: true },
        orderBy: { name: 'asc' },
      }),
      prisma.posTerminal.findMany({
        where: { companyId: ctx.companyId, deletedAt: null },
        select: {
          id: true,
          terminalCode: true,
          name: true,
          branchId: true,
          storeId: true,
          status: true,
        },
        orderBy: { terminalCode: 'asc' },
      }),
    ])

    return {
      branches: branches.map((b) => ({ id: b.id.toString(), code: b.branchCode, name: b.name })),
      stores: stores.map((s) => ({
        id: s.id,
        code: s.storeCode,
        name: s.name,
        branchId: s.branchId.toString(),
      })),
      terminals: terminals.map((t) => ({
        id: t.id,
        code: t.terminalCode,
        name: t.name,
        branchId: t.branchId.toString(),
        storeId: t.storeId,
        status: t.status,
      })),
    }
  }
)

export const getPosDashboardKpisServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportFilterInputSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.admin.view',
      legacyAliasPermission: 'pos.admin.dashboard.view',
      branchId: data?.branchId,
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posReportsService.getDashboardKpis({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      branchId: data?.branchId,
      storeId: data?.storeId,
      terminalId: data?.terminalId,
      fromDate: data?.fromDate,
      toDate: data?.toDate,
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

export const getPosTerminalSalesReportServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportFilterInputSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.reports.view',
      branchId: data?.branchId,
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posReportsService.getTerminalSalesReport({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      branchId: data?.branchId,
      storeId: data?.storeId,
      terminalId: data?.terminalId,
      fromDate: data?.fromDate,
      toDate: data?.toDate,
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

export const getPosCashVarianceReportServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportFilterInputSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.reports.register_variance.view',
      legacyAliasPermission: 'pos.reports.view',
      branchId: data?.branchId,
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posReportsService.getCashVarianceReport({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      branchId: data?.branchId,
      storeId: data?.storeId,
      terminalId: data?.terminalId,
      fromDate: data?.fromDate,
      toDate: data?.toDate,
      onlyWithVariance: data?.onlyWithVariance,
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

export const getPosEmployeePerformanceReportServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportFilterInputSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.reports.performance.view',
      legacyAliasPermission: 'pos.reports.view',
      branchId: data?.branchId,
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posReportsService.getEmployeePerformanceReport({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      branchId: data?.branchId,
      storeId: data?.storeId,
      terminalId: data?.terminalId,
      fromDate: data?.fromDate,
      toDate: data?.toDate,
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

export const queryPosAuditLogsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        branchId: z.string().optional(),
        eventType: z.string().optional(),
        targetEntityType: z.string().optional(),
        targetEntityId: z.string().optional(),
        actorEmployeeId: z.string().optional(),
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.admin.audit.view',
      branchId: data?.branchId,
      requireAssignedToTerminal: false,
    })
    return await posReportsService.queryAuditLogs({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      branchId: data?.branchId,
      filter: {
        eventType: data?.eventType,
        targetEntityType: data?.targetEntityType,
        targetEntityId: data?.targetEntityId,
        actorEmployeeId: data?.actorEmployeeId,
        fromDate: data?.fromDate,
        toDate: data?.toDate,
        limit: data?.limit,
        offset: data?.offset,
      },
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

export const getPosProductSalesReportServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportFilterInputSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.reports.view',
      branchId: data?.branchId,
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posReportsService.getProductSalesReport({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      branchId: data?.branchId,
      storeId: data?.storeId,
      terminalId: data?.terminalId,
      fromDate: data?.fromDate,
      toDate: data?.toDate,
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

export const getPosPaymentMixReportServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => ReportFilterInputSchema.parse(data ?? {}))
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.reports.view',
      branchId: data?.branchId,
      terminalId: data?.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posReportsService.getPaymentMixReport({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      branchId: data?.branchId,
      storeId: data?.storeId,
      terminalId: data?.terminalId,
      fromDate: data?.fromDate,
      toDate: data?.toDate,
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

export const getPosRegisterXZReportServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z.object({ registerSessionId: z.string().min(1) }).parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.reports.register_variance.view',
      legacyAliasPermission: 'pos.reports.view',
      requireAssignedToTerminal: false,
    })
    let canViewBlindCount = true
    if (ctx.employeeId) {
      try {
        await posAuthorizationService.assertAccess({
          companyId: ctx.companyId,
          employeeId: ctx.employeeId,
          authUserId: ctx.userId ?? undefined,
          requiredPermission: 'pos.register.blind_count_view',
          requireAssignedToTerminal: false,
        })
      } catch {
        canViewBlindCount = false
      }
    }
    return await posReportsService.getRegisterXZReport({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      registerSessionId: data.registerSessionId,
      canViewBlindCount,
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

export const exportPosReportCsvServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        reportType: z.enum([
          'DAILY_SALES',
          'CASH_VARIANCE',
          'EMPLOYEE_PERFORMANCE',
          'PRODUCT_SALES',
          'PAYMENT_MIX',
        ]),
        branchId: z.string().optional(),
        storeId: z.string().optional(),
        terminalId: z.string().optional(),
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
        onlyWithVariance: z.boolean().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthorizedPosContext({
      requiredPermission: 'pos.reports.export',
      legacyAliasPermission: 'pos.reports.view',
      branchId: data.branchId,
      terminalId: data.terminalId,
      requireAssignedToTerminal: false,
    })
    return await posReportsService.exportReportCsv({
      companyId: ctx.companyId,
      actorEmployeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      ...data,
      enforceRbac: true,
      skipPermissionAssert: true,
    })
  })

