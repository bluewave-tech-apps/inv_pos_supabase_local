import React from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { motion } from 'framer-motion'

interface MetricCardProps {
  label: string
  value: string | number
  unit?: string
  trend?: {
    value: number
    isPositive: boolean
    period?: string
  }
  sparkline?: number[]
  className?: string
  icon?: React.ReactNode
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  unit,
  trend,
  className,
  icon,
}) => {
  const { t } = useTranslation()

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={cn(
        '@container relative overflow-hidden rounded-[18px] border border-border bg-card p-(--card-p) text-card-foreground transition-colors hover:border-border-strong',
        className,
      )}
    >
      <div className="flex items-center justify-between text-xs font-semibold tracking-tight text-muted-foreground">
        <span>{label}</span>
        {icon && <div className="text-muted-foreground" aria-hidden="true">{icon}</div>}
      </div>

      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="apple-display font-mono-numbers text-2xl font-semibold text-foreground">
          {value}
        </span>
        {unit && (
          <span className="font-mono-numbers text-xs text-muted-foreground">
            {unit}
          </span>
        )}
      </div>

      {trend && (
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          <span
            className={cn(
              'inline-flex items-center gap-0.5 font-mono-numbers font-semibold',
              trend.isPositive
                ? 'text-[var(--status-emerald-text)]'
                : 'text-[var(--status-rose-text)]',
            )}
          >
            {trend.isPositive ? (
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="sr-only">
              {trend.isPositive
                ? t('common.a11y.metricIncrease', 'increase')
                : t('common.a11y.metricDecrease', 'decrease')}
            </span>
            {trend.isPositive ? '+' : ''}
            {trend.value}%
          </span>
          {trend.period && (
            <span className="text-muted-foreground">vs {trend.period}</span>
          )}
        </div>
      )}
    </motion.div>
  )
}

export default MetricCard
