import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  FileSpreadsheet,
  FileJson,
  RefreshCw,
  TrendingUp,
  Percent,
  Activity,
  Layers,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { formatLocaleCurrency, formatLocaleDateTime } from '@/lib/i18n/format'
import { translateChannelEnum } from '../../utils/sales-channels-i18n'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ChannelSalesReportSummaryDto } from '../../types/sales-channels.types'
import type {
  ChannelProfitabilityDto,
  IntegrationSyncHealthSummaryDto,
} from '../../services/sales-channel-reports.service'
import { exportSalesChannelReportServerFn } from '../../api/sales-channels-reports.api'

interface ChannelReportsWorkspaceProps {
  summary?: ChannelSalesReportSummaryDto | null
  profitability?: ChannelProfitabilityDto[]
  syncHealth?: IntegrationSyncHealthSummaryDto[]
  groupBy: 'CHANNEL' | 'DAY' | 'PRODUCT' | 'BRANCH' | 'WAREHOUSE'
  onGroupByChange: (g: 'CHANNEL' | 'DAY' | 'PRODUCT' | 'BRANCH' | 'WAREHOUSE') => void
  onRefresh: () => void
  isLoading?: boolean
}

export function ChannelReportsWorkspace({
  summary,
  profitability = [],
  syncHealth = [],
  groupBy,
  onGroupByChange,
  onRefresh,
  isLoading,
}: ChannelReportsWorkspaceProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const [activeTab, setActiveTab] = useState<'sales' | 'profitability' | 'sync'>('sales')
  const [isExporting, setIsExporting] = useState(false)

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      setIsExporting(true)
      let reportType: 'SALES_SUMMARY' | 'PROFITABILITY' | 'SYNC_HEALTH' = 'SALES_SUMMARY'
      if (activeTab === 'profitability') reportType = 'PROFITABILITY'
      if (activeTab === 'sync') reportType = 'SYNC_HEALTH'

      const result = await exportSalesChannelReportServerFn({
        data: {
          reportType,
          format,
          groupBy,
        },
      })

      const blob = new Blob([result.content], { type: result.mimeType })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = result.filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Export failed:', err)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b">
        <div>
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            {t('reports.workspace.title')}
          </CardTitle>
          <CardDescription>
            {t('reports.workspace.description')}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'sales' && (
            <div className="flex items-center gap-1.5 bg-muted/50 p-1 rounded-lg border text-xs">
              <span className="text-muted-foreground px-2 font-medium">{t('reports.workspace.groupByLabel')}</span>
              <Select
                value={groupBy}
                onValueChange={(v) => onGroupByChange(v as any)}
              >
                <SelectTrigger className="h-7 text-xs w-[130px] bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CHANNEL">{t('reports.groupBy.CHANNEL')}</SelectItem>
                  <SelectItem value="BRANCH">{t('reports.groupBy.BRANCH')}</SelectItem>
                  <SelectItem value="WAREHOUSE">{t('reports.groupBy.WAREHOUSE')}</SelectItem>
                  <SelectItem value="DAY">{t('reports.groupBy.DAY')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isLoading}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            {t('reports.actions.refresh')}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport('csv')}
            disabled={isExporting}
            className="h-8 gap-1.5 text-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            {t('actions.exportCsv')}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport('json')}
            disabled={isExporting}
            className="h-8 gap-1.5 text-xs"
          >
            <FileJson className="w-3.5 h-3.5 text-amber-600" />
            {t('actions.exportJson')}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <div className="flex border-b border-border gap-2 mb-4">
          <button
            type="button"
            onClick={() => setActiveTab('sales')}
            className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 ${
              activeTab === 'sales'
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            {t('reports.tabs.sales')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profitability')}
            className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 ${
              activeTab === 'profitability'
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            {t('reports.tabs.profitability')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors flex items-center gap-2 ${
              activeTab === 'sync'
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            {t('reports.tabs.sync')}
          </button>
        </div>

        {/* TAB 1: SALES BREAKDOWN */}
        {activeTab === 'sales' && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/60 text-muted-foreground uppercase font-semibold text-[11px] border-b">
                  <tr>
                    <th className="py-2.5 px-3">{t('reports.salesTable.dimension')}</th>
                    <th className="py-2.5 px-3">{t('reports.salesTable.orders')}</th>
                    <th className="py-2.5 px-3">{t('reports.salesTable.invoices')}</th>
                    <th className="py-2.5 px-3">{t('reports.salesTable.returns')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.salesTable.grossSales')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.salesTable.discounts')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.salesTable.tax')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.salesTable.refunds')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.salesTable.netRevenue')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(!summary?.rows || summary.rows.length === 0) ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-muted-foreground">
                        {t('reports.salesTable.empty')}
                      </td>
                    </tr>
                  ) : (
                    summary.rows.map((row) => (
                      <tr key={row.groupKey} className="hover:bg-muted/40 transition-colors">
                        <td className="py-2 px-3 font-medium text-foreground">
                          {row.groupLabel}
                          {row.salesChannelCode && (
                            <span className="ms-1 text-[10px] text-muted-foreground">({row.salesChannelCode})</span>
                          )}
                        </td>
                        <td className="py-2 px-3">{row.orderCount}</td>
                        <td className="py-2 px-3">{row.invoiceCount}</td>
                        <td className="py-2 px-3">{row.returnCount}</td>
                        <td className="py-2 px-3 text-end font-medium">
                          {formatLocaleCurrency(Number(row.grossSalesAmount || 0), 'EGP', i18n.language)}
                        </td>
                        <td className="py-2 px-3 text-end text-muted-foreground">
                          {formatLocaleCurrency(Number(row.discountAmount || 0), 'EGP', i18n.language)}
                        </td>
                        <td className="py-2 px-3 text-end text-muted-foreground">
                          {formatLocaleCurrency(Number(row.taxAmount || 0), 'EGP', i18n.language)}
                        </td>
                        <td className="py-2 px-3 text-end text-destructive">
                          {formatLocaleCurrency(Number(row.returnAmount || 0), 'EGP', i18n.language)}
                        </td>
                        <td className="py-2 px-3 text-end font-bold text-emerald-600 dark:text-emerald-400">
                          {formatLocaleCurrency(Number(row.netRevenueAmount || 0), 'EGP', i18n.language)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {summary?.totals && (
                  <tfoot className="bg-muted/80 font-bold border-t text-foreground">
                    <tr>
                      <td className="py-2.5 px-3">{t('reports.salesTable.total')}</td>
                      <td className="py-2.5 px-3">{summary.totals.orderCount}</td>
                      <td className="py-2.5 px-3">{summary.totals.invoiceCount}</td>
                      <td className="py-2.5 px-3">{summary.totals.returnCount}</td>
                      <td className="py-2.5 px-3 text-end">{formatLocaleCurrency(Number(summary.totals.grossSalesAmount || 0), 'EGP', i18n.language)}</td>
                      <td className="py-2.5 px-3 text-end">{formatLocaleCurrency(Number(summary.totals.discountAmount || 0), 'EGP', i18n.language)}</td>
                      <td className="py-2.5 px-3 text-end">{formatLocaleCurrency(Number(summary.totals.taxAmount || 0), 'EGP', i18n.language)}</td>
                      <td className="py-2.5 px-3 text-end text-destructive">{formatLocaleCurrency(Number(summary.totals.returnAmount || 0), 'EGP', i18n.language)}</td>
                      <td className="py-2.5 px-3 text-end text-emerald-600 dark:text-emerald-400">
                        {formatLocaleCurrency(Number(summary.totals.netRevenueAmount || 0), 'EGP', i18n.language)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {/* TAB 2: PROFITABILITY */}
          {activeTab === 'profitability' && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/60 text-muted-foreground uppercase font-semibold text-[11px] border-b">
                  <tr>
                    <th className="py-2.5 px-3">{t('reports.profitabilityTable.channelName')}</th>
                    <th className="py-2.5 px-3">{t('reports.profitabilityTable.code')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.profitabilityTable.grossSales')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.profitabilityTable.netRevenue')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.profitabilityTable.estimatedCogs')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.profitabilityTable.estimatedGrossProfit')}</th>
                    <th className="py-2.5 px-3 text-end">{t('reports.profitabilityTable.grossMarginPercent')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {profitability.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-muted-foreground">
                        {t('reports.profitabilityTable.empty')}
                      </td>
                    </tr>
                  ) : (
                    profitability.map((p) => (
                      <tr key={p.salesChannelId} className="hover:bg-muted/40 transition-colors">
                        <td className="py-2 px-3 font-medium text-foreground">{p.salesChannelName}</td>
                        <td className="py-2 px-3 text-muted-foreground">{p.salesChannelCode}</td>
                        <td className="py-2 px-3 text-end">{formatLocaleCurrency(Number(p.grossSalesAmount || 0), 'EGP', i18n.language)}</td>
                        <td className="py-2 px-3 text-end font-medium">{formatLocaleCurrency(Number(p.netRevenueAmount || 0), 'EGP', i18n.language)}</td>
                        <td className="py-2 px-3 text-end text-muted-foreground">{formatLocaleCurrency(Number(p.estimatedCostOfGoods || 0), 'EGP', i18n.language)}</td>
                        <td className="py-2 px-3 text-end font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatLocaleCurrency(Number(p.estimatedGrossProfit || 0), 'EGP', i18n.language)}
                        </td>
                        <td className="py-2 px-3 text-end font-bold text-primary">
                          {p.grossMarginPercent}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3: SYNC HEALTH */}
          {activeTab === 'sync' && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/60 text-muted-foreground uppercase font-semibold text-[11px] border-b">
                  <tr>
                    <th className="py-2.5 px-3">{t('reports.syncTable.channel')}</th>
                    <th className="py-2.5 px-3">{t('reports.syncTable.provider')}</th>
                    <th className="py-2.5 px-3">{t('reports.syncTable.status')}</th>
                    <th className="py-2.5 px-3">{t('reports.syncTable.totalSyncs')}</th>
                    <th className="py-2.5 px-3">{t('reports.syncTable.success')}</th>
                    <th className="py-2.5 px-3">{t('reports.syncTable.failed')}</th>
                    <th className="py-2.5 px-3">{t('reports.syncTable.lastSync')}</th>
                    <th className="py-2.5 px-3">{t('reports.syncTable.recentError')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {syncHealth.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-muted-foreground">
                        {t('reports.syncTable.empty')}
                      </td>
                    </tr>
                  ) : (
                    syncHealth.map((s) => (
                      <tr key={s.integrationId} className="hover:bg-muted/40 transition-colors">
                        <td className="py-2 px-3 font-medium text-foreground">{s.salesChannelName}</td>
                        <td className="py-2 px-3">{translateChannelEnum(t, 'providers', s.provider)}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              s.connectionStatus === 'CONNECTED'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                : 'bg-destructive/15 text-destructive'
                            }`}
                          >
                            {t(`integrationStatuses.${s.connectionStatus}`, { defaultValue: s.connectionStatus })}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-medium">{s.totalRuns}</td>
                        <td className="py-2 px-3 text-emerald-600 dark:text-emerald-400 font-medium">{s.successRuns}</td>
                        <td className="py-2 px-3 text-destructive font-medium">{s.failedRuns}</td>
                        <td className="py-2 px-3 text-muted-foreground">
                          {s.lastSyncAt ? formatLocaleDateTime(s.lastSyncAt, i18n.language) : t('reports.syncTable.never')}
                        </td>
                        <td className="py-2 px-3 text-muted-foreground max-w-[200px] truncate" title={s.lastErrorMessage ?? ''}>
                          {s.lastErrorMessage ?? '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
      </CardContent>
    </Card>
  )
}
