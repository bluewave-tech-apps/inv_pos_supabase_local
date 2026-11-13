import React from 'react'
import { motion } from 'framer-motion'
import {
  Store,
  DollarSign,
  ShoppingCart,
  RotateCcw,
  Activity,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { ChannelDashboardKPIsDto } from '../../services/sales-channel-reports.service'

interface ChannelDashboardKPIsProps {
  kpis?: ChannelDashboardKPIsDto | null
  isLoading?: boolean
}

export function ChannelDashboardKPIs({ kpis, isLoading }: ChannelDashboardKPIsProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 bg-muted/60 rounded-xl" />
        ))}
      </div>
    )
  }

  const sales = kpis?.sales
  const channels = kpis?.channels
  const sync = kpis?.syncHealth

  const grossSales = sales ? parseFloat(sales.grossSalesAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'
  const netRevenue = sales ? parseFloat(sales.netRevenueAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'
  const returnRate = sales?.returnRatePercent ?? '0.0'
  const activeChannels = channels?.active ?? 0
  const totalChannels = channels?.total ?? 0

  const cards = [
    {
      title: 'Net Revenue',
      value: `$${netRevenue}`,
      subtext: `Gross: $${grossSales}`,
      icon: DollarSign,
      color: 'text-emerald-600 dark:text-emerald-400',
      bgColor: 'bg-emerald-500/10',
    },
    {
      title: 'Active Channels',
      value: `${activeChannels} / ${totalChannels}`,
      subtext: `${channels?.draft ?? 0} draft, ${channels?.suspended ?? 0} suspended`,
      icon: Store,
      color: 'text-blue-600 dark:text-blue-400',
      bgColor: 'bg-blue-500/10',
    },
    {
      title: 'Order Volume',
      value: `${sales?.orderCount ?? 0} Orders`,
      subtext: `${sales?.invoiceCount ?? 0} Invoices | AOV: $${parseFloat(sales?.averageOrderValue ?? '0').toFixed(2)}`,
      icon: ShoppingCart,
      color: 'text-indigo-600 dark:text-indigo-400',
      bgColor: 'bg-indigo-500/10',
    },
    {
      title: 'Returns & Sync Health',
      value: `${returnRate}% Return Rate`,
      subtext: `${sync?.connected ?? 0}/${sync?.totalIntegrations ?? 0} Integrations Connected (${sync?.successRatePercent ?? '100'}% sync)`,
      icon: sync?.error && sync.error > 0 ? AlertTriangle : CheckCircle2,
      color: sync?.error && sync.error > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400',
      bgColor: sync?.error && sync.error > 0 ? 'bg-amber-500/10' : 'bg-teal-500/10',
    },
  ]

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c, i) => {
        const Icon = c.icon
        return (
          <motion.div
            key={c.title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: i * 0.05 }}
          >
            <Card className="hover:shadow-md transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {c.title}
                </CardTitle>
                <div className={`p-2 rounded-lg ${c.bgColor}`}>
                  <Icon className={`w-4 h-4 ${c.color}`} />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tracking-tight">{c.value}</div>
                <p className="text-xs text-muted-foreground mt-1">{c.subtext}</p>
              </CardContent>
            </Card>
          </motion.div>
        )
      })}
    </div>
  )
}
