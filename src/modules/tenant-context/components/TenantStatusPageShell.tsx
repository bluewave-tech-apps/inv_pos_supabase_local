/**
 * Reusable Bilingual Status & Error Page Shell (Phase 8)
 * Renders safe, actionable tenant/subscription guidance without leaking DB internals.
 *
 * @module modules/tenant-context/components/TenantStatusPageShell
 */

import { useNavigate } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import {
  Clock,
  ShieldX,
  PauseCircle,
  Loader2,
  DatabaseZap,
  CreditCard,
  CalendarX2,
  Receipt,
  AlertOctagon,
  RefreshCw,
  LogOut,
  Mail,
  ExternalLink,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { formatLocaleDate } from '@/lib/i18n/format'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useTenantContext } from './TenantContextProvider'

export type TenantStatusVariant =
  | 'pending_approval'
  | 'suspended'
  | 'inactive'
  | 'provisioning'
  | 'schema_unavailable'
  | 'subscription_required'
  | 'subscription_expired'
  | 'payment_pending'
  | 'system_error'

const VARIANT_ICONS: Record<TenantStatusVariant, typeof Clock> = {
  pending_approval: Clock,
  suspended: ShieldX,
  inactive: PauseCircle,
  provisioning: Loader2,
  schema_unavailable: DatabaseZap,
  subscription_required: CreditCard,
  subscription_expired: CalendarX2,
  payment_pending: Receipt,
  system_error: AlertOctagon,
}

const VARIANT_TONE: Record<TenantStatusVariant, string> = {
  pending_approval:
    'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]',
  suspended:
    'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)]',
  inactive: 'border-border bg-secondary text-muted-foreground',
  provisioning:
    'border-[var(--status-blue-border)] bg-[var(--status-blue-bg)] text-[var(--status-blue-text)]',
  schema_unavailable:
    'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)]',
  subscription_required:
    'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]',
  subscription_expired:
    'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)]',
  payment_pending:
    'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]',
  system_error:
    'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)]',
}

interface TenantStatusPageShellProps {
  variant: TenantStatusVariant
  badgeText: string
  title: string
  description: string
  showSubscriptionDetails?: boolean
  showReason?: boolean
  showBillingAction?: boolean
}

export function TenantStatusPageShell({
  variant,
  badgeText,
  title,
  description,
  showSubscriptionDetails = false,
  showReason = false,
  showBillingAction = false,
}: TenantStatusPageShellProps) {
  const { t, i18n } = useTranslation('tenant')
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { tenantContext, refetch, isLoading } = useTenantContext()

  const Icon = VARIANT_ICONS[variant]
  const sub = tenantContext?.subscription
  const isBillingPrivileged =
    tenantContext?.userType === 'tenant_owner' ||
    tenantContext?.userType === 'tenant_admin' ||
    tenantContext?.userType === 'system_admin'

  const handleRetry = async () => {
    const res = (await refetch()) as { data?: typeof tenantContext } | undefined
    const nextCtx = res?.data
    if (nextCtx?.access.canAccessApplication) {
      void navigate({ to: '/' })
    }
  }

  const handleSignOut = async () => {
    await logout()
    if (typeof window !== 'undefined') {
      window.location.replace('/auth/login')
      return
    }
    void navigate({ to: '/auth/login' })
  }

  return (
    <div className="flex min-h-[72vh] items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-xl"
      >
        <Card className="rounded-[20px] border-border bg-card shadow-none">
          <CardHeader className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${VARIANT_TONE[variant]}`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${variant === 'provisioning' ? 'animate-spin' : ''}`}
                />
                {badgeText}
              </span>
              {tenantContext?.tenantCode && (
                <span className="font-mono text-xs text-muted-foreground">
                  {tenantContext.tenantCode}
                </span>
              )}
            </div>
            <CardTitle className="apple-display text-xl font-semibold text-foreground">
              {title}
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed text-muted-foreground">
              {description}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            {tenantContext?.tenantName && (
              <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-4 py-2.5 text-xs">
                <span className="text-muted-foreground">
                  {t('statusPages.common.workspaceLabel')}
                </span>
                <span className="font-semibold text-foreground">
                  {tenantContext.tenantName}
                </span>
              </div>
            )}

            {showReason && tenantContext?.accountStatusReason && (
              <div className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-xs">
                <p className="font-semibold text-foreground">
                  {t('statusPages.common.statusReasonLabel')}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {tenantContext.accountStatusReason}
                </p>
              </div>
            )}

            {showSubscriptionDetails && sub && isBillingPrivileged && (
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-secondary/40 p-4 text-xs">
                <div>
                  <span className="text-muted-foreground">
                    {t('statusPages.common.planLabel')}
                  </span>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {sub.planName}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t('statusPages.common.remainingDaysLabel')}
                  </span>
                  <p className="mt-0.5 font-semibold text-foreground">
                    {sub.remainingDays} {t('statusPages.common.daysUnit')}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t('statusPages.common.startDateLabel')}
                  </span>
                  <p className="mt-0.5 font-medium text-foreground">
                    {formatLocaleDate(sub.periodStart, i18n.language)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    {t('statusPages.common.expiryDateLabel')}
                  </span>
                  <p className="mt-0.5 font-medium text-foreground">
                    {formatLocaleDate(sub.periodEnd, i18n.language)}
                  </p>
                </div>
              </div>
            )}
          </CardContent>

          <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="default"
                size="sm"
                onClick={handleRetry}
                disabled={isLoading}
                className="gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>{t('statusPages.common.retry')}</span>
              </Button>

              {showBillingAction && isBillingPrivileged && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void navigate({ to: '/settings/subscription' as never })}
                  className="gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t('statusPages.common.manageSubscription')}</span>
                </Button>
              )}

              <Button variant="outline" size="sm" asChild className="gap-1.5">
                <a href={`mailto:${t('statusPages.common.supportEmail')}`}>
                  <Mail className="h-3.5 w-3.5" />
                  <span>{t('statusPages.common.contactSupport')}</span>
                </a>
              </Button>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              className="gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t('statusPages.common.signOut')}</span>
            </Button>
          </CardFooter>
        </Card>
      </motion.div>
    </div>
  )
}
