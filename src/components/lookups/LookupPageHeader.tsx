import React from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface BreadcrumbItem {
  label: string
  href?: string
}

export interface LookupPageHeaderProps {
  title: string
  description?: string
  breadcrumbs?: BreadcrumbItem[]
  actionLabel?: string
  actionIcon?: React.ElementType
  onAction?: () => void
  children?: React.ReactNode
}

export function LookupPageHeader({
  title,
  description,
  breadcrumbs = [
    { label: 'Lookups', href: '/lookups' },
  ],
  actionLabel,
  actionIcon: ActionIcon = Plus,
  onAction,
  children,
}: LookupPageHeaderProps) {
  return (
    <div className="mb-6 space-y-2">
      {/* Breadcrumbs Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center text-xs text-slate-500 dark:text-slate-400">
        <ol className="flex items-center space-x-1 sm:space-x-2">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1
            return (
              <li key={idx} className="flex items-center space-x-1 sm:space-x-2">
                {idx > 0 && (
                  <ChevronRight className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-600" />
                )}
                {crumb.href && !isLast ? (
                  <Link
                    to={crumb.href}
                    className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors font-medium"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className={isLast ? 'font-semibold text-slate-900 dark:text-slate-100' : ''}>
                    {crumb.label}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </nav>

      {/* Main Title & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {title}
          </h1>
          {description && (
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {description}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          {children}
          {actionLabel && onAction && (
            <Button
              onClick={onAction}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-xs sm:text-sm shadow-sm gap-1.5"
            >
              <ActionIcon className="h-4 w-4" />
              <span>{actionLabel}</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

