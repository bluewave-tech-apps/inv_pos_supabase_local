/**
 * Supplier Reports & Compliance Analytics Dashboard Route
 * Feature: 009-supplier-management (US10: T083)
 * @module routes/suppliers/reports
 */

import { useMutation, useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  Building2,
  Clock,
  DollarSign,
  Download,
  FileSpreadsheet,
  RotateCw,
  ShieldAlert,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import i18n from '@/lib/i18n'
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  exportSupplierReportServerFn,
  getSupplierAnalyticsDashboardServerFn,
  getSupplierComplianceMatrixServerFn,
  getSupplierLeaderboardServerFn,
  getSupplierSpendSummaryServerFn,
} from '@/modules/suppliers/api/supplier-reports.api'
import { ComplianceMatrixTable } from '@/modules/suppliers/components/reports/ComplianceMatrixTable'
import { SpendByCategoryWidget } from '@/modules/suppliers/components/reports/SpendByCategoryWidget'
import { SupplierSpendChart } from '@/modules/suppliers/components/reports/SupplierSpendChart'
import { VendorLeaderboardTable } from '@/modules/suppliers/components/reports/VendorLeaderboardTable'
import type {
  SupplierAnalyticsDashboardDTO,
  SupplierComplianceMatrixRowDTO,
  SupplierPerformanceLeaderboardItemDTO,
  SupplierSpendSummaryDTO,
} from '@/modules/suppliers/types/supplier.types'

export const Route = createFileRoute('/suppliers/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('suppliers:seo.reportsTitle'),
      description: i18n.t('suppliers:seo.reportsDesc'),
    }),
  }),
  component: SupplierReportsPage,
})

function SupplierReportsPage() {
  const { t, i18n: activeI18n } = useTranslation('suppliers')
  const companyCurrency = useCompanyCurrency()
  const { hasPermission, isLoading: isAuthLoading } = useAuthorization()
  const [activeReportTab, setActiveReportTab] = useState<'spend' | 'compliance' | 'leaderboard'>(
    'spend',
  )

  const canViewReports =
    hasPermission('suppliers.reports.view') || hasPermission('suppliers.supplier.manage')
  const canExport =
    hasPermission('suppliers.export.data') || hasPermission('suppliers.supplier.manage')

  // Query: Analytics Dashboard
  const {
    data: dashboard,
    isLoading: isDashboardLoading,
    isFetching: isDashboardFetching,
    isError: isDashboardError,
    refetch: refetchDashboard,
  } = useQuery({
    queryKey: ['supplier-analytics-dashboard'],
    queryFn: async () => {
      return (await getSupplierAnalyticsDashboardServerFn({})) as SupplierAnalyticsDashboardDTO
    },
    enabled: canViewReports,
  })

  // Query: Spend Summary
  const {
    data: spendSummaries = [],
    isFetching: isSpendFetching,
    isError: isSpendError,
    refetch: refetchSpend,
  } = useQuery({
    queryKey: ['supplier-spend-summary'],
    queryFn: async () => {
      return (await getSupplierSpendSummaryServerFn({})) as SupplierSpendSummaryDTO[]
    },
    enabled: canViewReports,
  })

  // Query: Compliance Matrix
  const {
    data: complianceRows = [],
    isFetching: isComplianceFetching,
    isError: isComplianceError,
    refetch: refetchCompliance,
  } = useQuery({
    queryKey: ['supplier-compliance-matrix'],
    queryFn: async () => {
      return (await getSupplierComplianceMatrixServerFn({})) as SupplierComplianceMatrixRowDTO[]
    },
    enabled: canViewReports,
  })

  // Query: Leaderboard
  const {
    data: topSuppliers = [],
    isFetching: isLeaderboardFetching,
    isError: isLeaderboardError,
    refetch: refetchLeaderboard,
  } = useQuery({
    queryKey: ['supplier-leaderboard'],
    queryFn: async () => {
      return (await getSupplierLeaderboardServerFn({})) as SupplierPerformanceLeaderboardItemDTO[]
    },
    enabled: canViewReports,
  })

  const isRefreshing =
    isDashboardLoading ||
    isDashboardFetching ||
    isSpendFetching ||
    isComplianceFetching ||
    isLeaderboardFetching

  const hasAnyError = isDashboardError || isSpendError || isComplianceError || isLeaderboardError

  const handleRefreshAll = async () => {
    await Promise.all([
      refetchDashboard(),
      refetchSpend(),
      refetchCompliance(),
      refetchLeaderboard(),
    ])
  }

  // Mutation: Export CSV
  const exportMutation = useMutation({
    mutationFn: async (reportType: 'SPEND' | 'COMPLIANCE' | 'LEADERBOARD') => {
      return await exportSupplierReportServerFn({
        data: {
          reportType,
          format: 'CSV',
        },
      })
    },
    onSuccess: (result) => {
      if (!result?.data) return
      const blob = new Blob([result.data], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', result.filename || 'supplier_report.csv')
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error && err.message ? err.message : t('reports.loadError'))
    },
  })

  if (!isAuthLoading && !canViewReports) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="inline-flex p-3 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/50">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">
          {t('detailPage.accessDeniedTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('reports.accessDenied', { perm: 'suppliers.reports.view' })}
        </p>
        <Button asChild variant="outline">
          <Link to="/suppliers">{t('detailPage.returnToDirectory')}</Link>
        </Button>
      </div>
    )
  }

  const totalSpendNum = parseFloat(dashboard?.totalYtdSpendAmount || '0') || 0

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Button variant="ghost" size="sm" asChild className="mb-2 -ms-2 text-muted-foreground">
            <Link to="/suppliers">
              <ArrowLeft className="h-4 w-4 me-1.5 rtl:rotate-180" />
              {t('detailPage.backToDirectory')}
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {t('reports.title')}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">{t('reports.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleRefreshAll()}
            className="h-9 gap-1.5"
            disabled={isRefreshing}
          >
            <RotateCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{t('reports.refreshData')}</span>
          </Button>
          {canExport && (
            <Button
              size="sm"
              onClick={() =>
                exportMutation.mutate(
                  activeReportTab.toUpperCase() as 'SPEND' | 'COMPLIANCE' | 'LEADERBOARD',
                )
              }
              disabled={exportMutation.isPending}
              className="h-9 gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {exportMutation.isPending ? t('reports.exporting') : t('reports.exportCsv')}
              </span>
            </Button>
          )}
        </div>
      </div>

      {hasAnyError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-destructive/10 text-destructive border border-destructive/20 text-xs"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{t('reports.loadError')}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleRefreshAll()}
            className="h-7 text-xs"
          >
            {t('reports.retry')}
          </Button>
        </div>
      )}

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">
                {t('reports.kpis.totalVendors')}
              </span>
              <Building2 className="h-4 w-4 text-primary" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {dashboard
                ? formatLocaleNumber(dashboard.totalSuppliersCount, activeI18n.language)
                : '-'}
            </div>
            <p className="text-[10px] text-muted-foreground">
              {t('reports.kpis.activeVendorsCount', {
                count: formatLocaleNumber(
                  dashboard?.activeSuppliersCount ?? 0,
                  activeI18n.language,
                ),
              })}
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">
                {t('reports.kpis.pendingReview')}
              </span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {formatLocaleNumber(dashboard?.pendingApprovalCount ?? 0, activeI18n.language)}
            </div>
            <p className="text-[10px] text-muted-foreground">
              {t('reports.kpis.awaitingApproval')}
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">
                {t('reports.kpis.nonCompliant')}
              </span>
              <ShieldAlert className="h-4 w-4 text-rose-500" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {formatLocaleNumber(dashboard?.nonCompliantCount ?? 0, activeI18n.language)}
            </div>
            <p className="text-[10px] text-muted-foreground">
              {t('reports.kpis.missingOrExpired')}
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">
                {t('reports.kpis.expiring30d')}
              </span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground">
              {formatLocaleNumber(dashboard?.expiringDocuments30dCount ?? 0, activeI18n.language)}
            </div>
            <p className="text-[10px] text-muted-foreground">{t('reports.kpis.docsNeedRenewal')}</p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">
                {t('reports.kpis.totalSpend')}
              </span>
              <DollarSign className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="text-lg font-bold font-mono text-foreground truncate" dir="ltr">
              {formatLocaleCurrency(
                totalSpendNum,
                activeI18n.language,
                companyCurrency.code || 'EGP',
              )}
            </div>
            <p className="text-[10px] text-muted-foreground">{t('reports.kpis.approvedPOs')}</p>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-2xs">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-medium uppercase tracking-wider">
                {t('reports.kpis.avgRating')}
              </span>
              <Award className="h-4 w-4 text-primary" />
            </div>
            <div className="text-xl font-bold font-mono text-foreground" dir="ltr">
              {dashboard?.averageEvaluationScore
                ? `${formatLocaleNumber(dashboard.averageEvaluationScore, activeI18n.language)}/100`
                : t('common.na')}
            </div>
            <p className="text-[10px] text-muted-foreground">{t('reports.kpis.acrossEvaluated')}</p>
          </CardContent>
        </Card>
      </div>

      {/* Spend Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <SupplierSpendChart spendSummaries={spendSummaries} />
        </div>
        <div>
          <SpendByCategoryWidget spendByCategory={dashboard?.spendByCategory || []} />
        </div>
      </div>

      {/* Sub-Section Navigation Tabs */}
      <div className="border-b border-border">
        <nav className="flex space-x-2">
          <button
            type="button"
            onClick={() => setActiveReportTab('spend')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
              activeReportTab === 'spend'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t('reports.tabs.spend')}
          </button>
          <button
            type="button"
            onClick={() => setActiveReportTab('compliance')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
              activeReportTab === 'compliance'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t('reports.tabs.compliance', {
              count: formatLocaleNumber(complianceRows.length, activeI18n.language),
            })}
          </button>
          <button
            type="button"
            onClick={() => setActiveReportTab('leaderboard')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors ${
              activeReportTab === 'leaderboard'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t('reports.tabs.leaderboard', {
              count: formatLocaleNumber(topSuppliers.length, activeI18n.language),
            })}
          </button>
        </nav>
      </div>

      {/* Tab Views */}
      <div>
        {activeReportTab === 'compliance' && (
          <ComplianceMatrixTable
            rows={complianceRows}
            onExportCsv={canExport ? () => exportMutation.mutate('COMPLIANCE') : undefined}
            isExporting={exportMutation.isPending}
          />
        )}

        {activeReportTab === 'leaderboard' && (
          <VendorLeaderboardTable
            topSuppliers={topSuppliers}
            onExportCsv={canExport ? () => exportMutation.mutate('LEADERBOARD') : undefined}
            isExporting={exportMutation.isPending}
          />
        )}

        {activeReportTab === 'spend' && (
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-semibold tracking-tight text-foreground">
                  {t('reports.spendLedger.title')}
                </CardTitle>
                <p className="text-xs text-muted-foreground">{t('reports.spendLedger.subtitle')}</p>
              </div>
              {canExport && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => exportMutation.mutate('SPEND')}
                  disabled={exportMutation.isPending}
                  className="h-8 gap-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t('reports.exportSpend')}</span>
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 border-b">
                    <tr>
                      <th className="text-start font-medium p-3">
                        {t('reports.spendLedger.supplier')}
                      </th>
                      <th className="text-start font-medium p-3">
                        {t('reports.spendLedger.category')}
                      </th>
                      <th className="text-end font-medium p-3">
                        {t('reports.spendLedger.purchaseOrders')}
                      </th>
                      <th className="text-end font-medium p-3">
                        {t('reports.spendLedger.totalSpend')}
                      </th>
                      <th className="text-end font-medium p-3">
                        {t('reports.spendLedger.avgOrderValue')}
                      </th>
                      <th className="text-end font-medium p-3">
                        {t('reports.spendLedger.spendShare')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {spendSummaries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-muted-foreground">
                          {t('reports.spendLedger.empty')}
                        </td>
                      </tr>
                    ) : (
                      spendSummaries.map((item) => (
                        <tr key={item.supplierId} className="hover:bg-muted/30">
                          <td className="p-3">
                            <div className="flex flex-col">
                              <span className="font-semibold text-foreground">
                                {item.supplierName}
                              </span>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {item.supplierCode}
                              </span>
                            </div>
                          </td>
                          <td className="p-3 text-muted-foreground">
                            {item.categoryName || t('reports.spendLedger.uncategorized')}
                          </td>
                          <td className="p-3 text-end font-mono">
                            {formatLocaleNumber(item.totalPurchaseOrders, activeI18n.language)}
                          </td>
                          <td
                            className="p-3 text-end font-mono font-bold text-foreground"
                            dir="ltr"
                          >
                            {formatLocaleCurrency(
                              parseFloat(item.totalSpendAmount) || 0,
                              activeI18n.language,
                              item.currencyCode || companyCurrency.code || 'EGP',
                            )}
                          </td>
                          <td className="p-3 text-end font-mono text-muted-foreground" dir="ltr">
                            {formatLocaleCurrency(
                              parseFloat(item.averageOrderValue) || 0,
                              activeI18n.language,
                              item.currencyCode || companyCurrency.code || 'EGP',
                            )}
                          </td>
                          <td className="p-3 text-end font-mono font-semibold text-primary">
                            {formatLocaleNumber(item.spendSharePercent, activeI18n.language, {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}
                            %
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
