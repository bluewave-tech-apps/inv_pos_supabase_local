import React from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { BarChart3, Package } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import type {
  ChannelSalesReportRowDto,
  ChannelTopProductDto,
} from '../../services/sales-channel-reports.service'

interface ChannelComparisonChartsProps {
  rows: ChannelSalesReportRowDto[]
  topProducts?: ChannelTopProductDto[]
  groupBy?: string
}

export function ChannelComparisonCharts({
  rows,
  topProducts = [],
  groupBy = 'CHANNEL',
}: ChannelComparisonChartsProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const locale = i18n.language?.startsWith('ar') ? 'ar-EG' : 'en-US'
  const groupByLabel = t(`reports.groupBy.${groupBy}`, { defaultValue: groupBy })
  const maxNet = Math.max(...rows.map((r) => parseFloat(r.netRevenueAmount) || 1), 1)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* 1. Channel Performance Bar Breakdown */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-primary" />
                {t('reports.charts.revenueBreakdownTitle', { groupBy: groupByLabel })}
              </CardTitle>
              <CardDescription>
                {t('reports.charts.revenueBreakdownDesc')}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {t('reports.charts.noSales')}
            </div>
          ) : (
            <div className="space-y-4">
              {rows.slice(0, 8).map((row, index) => {
                const net = parseFloat(row.netRevenueAmount) || 0
                const percent = Math.min(100, Math.max(4, Math.round((net / maxNet) * 100)))

                return (
                  <div key={row.groupKey} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium truncate max-w-[220px]">
                        {row.groupLabel}
                      </span>
                      <div className="text-end flex items-center gap-2">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          ${net.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {t('reports.charts.ordersCount', { count: row.orderCount })}
                        </span>
                      </div>
                    </div>
                    <div className="h-3 w-full bg-muted/60 rounded-full overflow-hidden flex">
                      <motion.div
                        className="h-full bg-primary rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${percent}%` }}
                        transition={{ duration: 0.5, delay: index * 0.05 }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Top Performing Products */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Package className="w-5 h-5 text-indigo-500" />
            {t('reports.charts.topProductsTitle')}
          </CardTitle>
          <CardDescription>
            {t('reports.charts.topProductsDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {topProducts.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {t('reports.charts.noTopProducts')}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {topProducts.slice(0, 5).map((p) => (
                <div key={p.inventoryItemId} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between text-sm">
                  <div className="min-w-0 pe-2">
                    <p className="font-medium truncate text-foreground">{p.productName}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {p.sku} &bull; {p.salesChannelName ?? t('reports.charts.allChannels')}
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="font-semibold text-foreground">
                      ${parseFloat(p.grossRevenue).toFixed(2)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('reports.charts.unitsSold', { count: Number(parseFloat(p.unitsSold).toFixed(0)) })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
