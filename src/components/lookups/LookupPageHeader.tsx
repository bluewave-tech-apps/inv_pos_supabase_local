import React from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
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
  breadcrumbs,
  actionLabel,
  actionIcon: ActionIcon = Plus,
  onAction,
  children,
}: LookupPageHeaderProps) {
  const { t } = useTranslation()
  const resolvedBreadcrumbs = breadcrumbs ?? [
    { label: t('lookups.breadcrumbs.lookups', 'Lookups'), href: '/lookups' },
  ]
  return (
    <div className="mb-6 space-y-2">
      {/* Breadcrumbs Navigation */}
      <nav aria-label={t('lookups.hub.breadcrumbLabel', 'Breadcrumb')} className="flex items-center text-xs text-muted-foreground">
        <ol className="flex items-center gap-1 sm:gap-2">
          {resolvedBreadcrumbs.map((crumb, idx) => {
            const isLast = idx === resolvedBreadcrumbs.length - 1
            return (
              <li key={idx} className="flex items-center gap-1 sm:gap-2">
                {idx > 0 && (
                  <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
                )}
                {crumb.href && !isLast ? (
                  <Link
                    to={crumb.href}
                    className="hover:text-primary-text transition-colors font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? 'page' : undefined}
                    className={isLast ? 'font-semibold text-foreground' : ''}
                  >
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
          <h1 className="apple-display text-xl sm:text-2xl font-semibold text-foreground">
            {title}
          </h1>
          {description && (
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              {description}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          {children}
          {actionLabel && onAction && (
            <Button
              onClick={onAction}
              className="text-xs sm:text-sm gap-1.5"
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

