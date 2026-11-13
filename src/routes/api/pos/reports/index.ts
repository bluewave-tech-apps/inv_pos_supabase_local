import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/reports/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const reportType = url.searchParams.get('type') ?? 'dashboard'
          const branchId = url.searchParams.get('branchId') ?? undefined
          const storeId = url.searchParams.get('storeId') ?? undefined
          const terminalId = url.searchParams.get('terminalId') ?? undefined
          const fromDate = url.searchParams.get('fromDate') ?? undefined
          const toDate = url.searchParams.get('toDate') ?? undefined
          const onlyWithVariance = url.searchParams.get('onlyWithVariance') === 'true'

          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posReportsService } = await import('@/modules/pos/services/pos-reports.service')

          const requiredPerm =
            reportType === 'audit'
              ? 'pos.admin.audit.view'
              : reportType === 'performance'
                ? 'pos.reports.performance.view'
                : reportType === 'variance'
                  ? 'pos.reports.register_variance.view'
                  : reportType === 'dashboard'
                    ? 'pos.admin.view'
                    : 'pos.reports.view'

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: requiredPerm,
            branchId,
            terminalId,
            requireAssignedToTerminal: false,
          })

          if (reportType === 'dashboard') {
            const kpis = await posReportsService.getDashboardKpis({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              authUserId: ctx.userId ?? undefined,
              branchId,
              storeId,
              terminalId,
              fromDate,
              toDate,
              enforceRbac: true,
            })
            return jsonOk(kpis)
          }

          if (reportType === 'variance') {
            const variance = await posReportsService.getCashVarianceReport({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              authUserId: ctx.userId ?? undefined,
              branchId,
              storeId,
              terminalId,
              fromDate,
              toDate,
              onlyWithVariance,
              enforceRbac: true,
            })
            return jsonOk(variance)
          }

          if (reportType === 'performance') {
            const performance = await posReportsService.getEmployeePerformanceReport({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              authUserId: ctx.userId ?? undefined,
              branchId,
              storeId,
              terminalId,
              fromDate,
              toDate,
              enforceRbac: true,
            })
            return jsonOk(performance)
          }

          if (reportType === 'audit') {
            const logs = await posReportsService.queryAuditLogs({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              authUserId: ctx.userId ?? undefined,
              branchId,
              filter: {
                eventType: url.searchParams.get('eventType') ?? undefined,
                targetEntityType: url.searchParams.get('targetEntityType') ?? undefined,
                fromDate,
                toDate,
                limit: url.searchParams.get('limit')
                  ? Number(url.searchParams.get('limit'))
                  : 50,
              },
              enforceRbac: true,
            })
            return jsonOk(logs)
          }

          if (url.searchParams.get('format') === 'csv') {
            const exportKind =
              reportType === 'variance_csv'
                ? 'CASH_VARIANCE'
                : reportType === 'performance_csv'
                  ? 'EMPLOYEE_PERFORMANCE'
                  : 'DAILY_SALES'
            const csv = await posReportsService.exportReportCsv({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              authUserId: ctx.userId ?? undefined,
              reportType: exportKind,
              branchId,
              storeId,
              terminalId,
              fromDate,
              toDate,
              enforceRbac: true,
            })
            return new Response(csv.content, {
              status: 200,
              headers: {
                'Content-Type': csv.mimeType,
                'Content-Disposition': `attachment; filename="${csv.filename}"`,
              },
            })
          }

          const sales = await posReportsService.getTerminalSalesReport({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId ?? undefined,
            branchId,
            storeId,
            terminalId,
            fromDate,
            toDate,
            enforceRbac: true,
          })
          return jsonOk(sales)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

