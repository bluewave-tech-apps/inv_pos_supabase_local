/**
 * Stock Balance Module Layout
 * Provides unified module header, live status indicator, and top tab-navigation across all 6 screens.
 */

import React from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import {
  Boxes,
  ArrowRightLeft,
  Bookmark,
  History,
  Scale,
  Store,
  ShieldCheck,
  Package,
  Truck,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface StockBalanceTab {
  to: string
  labelKey: string
  fallbackLabel: string
  icon: React.ElementType
  exact?: boolean
}

const TABS: StockBalanceTab[] = [
  {
    to: '/stock-balance',
    labelKey: 'stockBalance.tabs.overview',
    fallbackLabel: 'Stock Overview',
    icon: Boxes,
    exact: true,
  },
  {
    to: '/stock-balance/transactions',
    labelKey: 'stockBalance.tabs.transactions',
    fallbackLabel: 'Transactions & Moves',
    icon: ArrowRightLeft,
  },
  {
    to: '/stock-balance/in-transit',
    labelKey: 'stockBalance.tabs.inTransit',
    fallbackLabel: 'In-Transit Stock',
    icon: Truck,
  },
  {
    to: '/stock-balance/reservations',
    labelKey: 'stockBalance.tabs.reservations',
    fallbackLabel: 'Reservations',
    icon: Bookmark,
  },
  {
    to: '/stock-balance/ledger',
    labelKey: 'stockBalance.tabs.ledger',
    fallbackLabel: 'Perpetual Ledger',
    icon: History,
  },
  {
    to: '/stock-balance/reconciliation',
    labelKey: 'stockBalance.tabs.reconciliation',
    fallbackLabel: 'Cycle Count & Reconciliation',
    icon: Scale,
  },
  {
    to: '/stock-balance/store-availability',
    labelKey: 'stockBalance.tabs.storeAvailability',
    fallbackLabel: 'Store Sellable Matrix',
    icon: Store,
  },
]

interface StockBalanceLayoutProps {
  children: React.ReactNode
  title?: string
  description?: string
  actions?: React.ReactNode
}

export function StockBalanceLayout({
  children,
  title,
  description,
  actions,
}: StockBalanceLayoutProps) {
  const { t } = useTranslation()
  const routerState = useRouterState()
  const currentPath = routerState.location.pathname

  const isTabActive = (tab: StockBalanceTab) => {
    if (tab.exact) {
      return currentPath === tab.to || currentPath === `${tab.to}/`
    }
    return currentPath.startsWith(tab.to)
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      {/* Top Breadcrumb & Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border/40 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5 text-xs text-muted-foreground">
            <Link to="/inventory" className="hover:text-foreground transition-colors flex items-center gap-1">
              <Package className="w-3.5 h-3.5" />
              <span>{t('nav.inventory', 'Inventory')}</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium">
              {t('stockBalance.moduleName', 'Stock Balance Engine')}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {title ?? t('stockBalance.title', 'Stock Balance Management')}
            </h1>
            <Badge
              variant="outline"
              className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 font-mono text-[11px] gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('stockBalance.layout.realtimeBadge', 'ACID Real-Time')}</span>
            </Badge>
          </div>

          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            {description ??
              t(
                'stockBalance.subtitle',
                'Perpetual multi-facility inventory balances, automated audit trails, and concurrency-safe posting.'
              )}
          </p>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {/* Modern Responsive Tab Navigation Bar */}
      <div className="relative border-b border-border/60">
        <nav
          className="-mb-px flex space-x-1 sm:space-x-2 overflow-x-auto pb-1 scrollbar-none"
          aria-label={t('stockBalance.layout.navigationAriaLabel', 'Stock balance sections')}
        >
          {TABS.map((tab) => {
            const active = isTabActive(tab)
            const Icon = tab.icon

            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={cn(
                  'relative flex items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-xs sm:text-sm font-medium rounded-t-lg transition-colors',
                  active
                    ? 'text-primary font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                )}
              >
                <Icon className={cn('w-4 h-4', active ? 'text-primary' : 'text-muted-foreground')} />
                <span>{t(tab.labelKey, tab.fallbackLabel)}</span>

                {active && (
                  <motion.div
                    layoutId="stock-balance-active-tab"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"
                    transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                  />
                )}
              </Link>
            )
          })}
        </nav>
      </div>

      {/* Main Tab Content */}
      <div className="pt-2">{children}</div>
    </div>
  )
}
