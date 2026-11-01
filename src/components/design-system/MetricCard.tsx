import React from 'react'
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
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={cn(
        'relative overflow-hidden rounded-md border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622] p-4 text-slate-900 dark:text-slate-100 shadow-xs transition-all hover:border-amber-500/40 dark:hover:border-[#facc15]/40',
        className,
      )}
    >
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <span>{label}</span>
        {icon && <div className="text-slate-400 dark:text-slate-400">{icon}</div>}
      </div>

      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="font-mono-numbers text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {value}
        </span>
        {unit && (
          <span className="font-mono-numbers text-xs text-slate-500 dark:text-slate-400">
            {unit}
          </span>
        )}
      </div>

      {trend && (
        <div className="mt-2 flex items-center gap-1.5 text-xs">
          <span
            className={cn(
              'font-mono-numbers font-medium',
              trend.isPositive ? 'text-emerald-400' : 'text-rose-400',
            )}
          >
            {trend.isPositive ? '+' : ''}
            {trend.value}%
          </span>
          {trend.period && (
            <span className="text-slate-500">vs {trend.period}</span>
          )}
        </div>
      )}

      {/* ClickHouse subtle amber precision highlight */}
      <div className="absolute top-0 right-0 h-1 w-8 bg-amber-400/80 rounded-bl-sm" />
    </motion.div>
  )
}

export default MetricCard
