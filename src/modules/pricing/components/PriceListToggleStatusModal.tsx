/**
 * Price List Enable / Disable / Archive Confirmation Modal with Impact Safeguards
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/PriceListToggleStatusModal
 */

import React from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Loader2,
  Power,
  PowerOff,
  ShieldAlert,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getPriceListDisableImpactServerFn } from '../api/price-lists.api'
import type { PriceListStatus } from '../types/pricing.types'

export type PriceListLifecycleAction = 'enable' | 'disable' | 'archive'

interface PriceListToggleStatusModalProps {
  open: boolean
  priceList: {
    id: string
    code: string
    name: string
    status: PriceListStatus
    isDefault?: boolean
  } | null
  action: PriceListLifecycleAction | null
  isPending: boolean
  errorMessage?: string | null
  onClose: () => void
  onConfirm: () => Promise<void>
}

export function PriceListToggleStatusModal({
  open,
  priceList,
  action,
  isPending,
  errorMessage,
  onClose,
  onConfirm,
}: PriceListToggleStatusModalProps) {
  const needsImpactCheck = Boolean(
    open && priceList && (action === 'disable' || action === 'archive')
  )

  const impactQuery = useQuery({
    queryKey: ['pricing', 'disable-impact', priceList?.id],
    queryFn: () => getPriceListDisableImpactServerFn({ data: { id: priceList!.id } }),
    enabled: needsImpactCheck,
  })

  if (!priceList || !action) return null

  const impact = impactQuery.data
  const isBlocked = Boolean(
    (action === 'disable' || action === 'archive') && impact && !impact.canDisable
  )

  const titleConfig: Record<
    PriceListLifecycleAction,
    { title: string; icon: React.ReactNode; buttonLabel: string; variant: 'default' | 'destructive' }
  > = {
    enable: {
      title: `Enable Price List ${priceList.code}`,
      icon: <Power className="h-5 w-5 text-emerald-500" />,
      buttonLabel: 'Enable Price List',
      variant: 'default',
    },
    disable: {
      title: `Disable Price List ${priceList.code}`,
      icon: <PowerOff className="h-5 w-5 text-amber-500" />,
      buttonLabel: 'Disable Price List',
      variant: 'destructive',
    },
    archive: {
      title: `Archive Price List ${priceList.code}`,
      icon: <Archive className="h-5 w-5 text-rose-500" />,
      buttonLabel: 'Archive Price List',
      variant: 'destructive',
    },
  }

  const cfg = titleConfig[action]

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isPending && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {cfg.icon}
            {cfg.title}
          </DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">{priceList.name}</span>{' '}
            <Badge variant="outline" className="font-mono text-[10px] ml-1">
              {priceList.status}
            </Badge>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1 text-xs">
          {errorMessage && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-destructive flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {action === 'enable' ? (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">Restore to ACTIVE status</p>
                <p className="text-[11px] opacity-90">
                  Enabling makes this price list selectable when creating or configuring Sales Channels and Scope Assignments, and restores any active assignments referencing it during live price resolution.
                </p>
              </div>
            </div>
          ) : impactQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Checking active channel and scope references...
            </div>
          ) : impact ? (
            <>
              {isBlocked ? (
                <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-rose-900 dark:text-rose-200 space-y-2">
                  <div className="flex items-start gap-2 font-semibold">
                    <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <span>Cannot {action} Company Default Price List</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">{impact.blockReason}</p>
                  <Link
                    to="/products/price-lists/settings"
                    onClick={onClose}
                    className="inline-block text-[11px] font-medium underline text-rose-700 dark:text-rose-300"
                  >
                    Open Pricing Settings →
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-lg border border-slate-200 dark:border-[#1e2638] bg-muted/30 p-3 space-y-2">
                    <div className="font-semibold text-foreground">
                      Active Operational Impact Summary
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded border border-slate-200 dark:border-[#1e2638] bg-background px-2.5 py-1.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Sales Channels</span>
                        <span className="font-mono font-bold">
                          {impact.activeChannelAssignmentsCount}
                        </span>
                      </div>
                      <div className="rounded border border-slate-200 dark:border-[#1e2638] bg-background px-2.5 py-1.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Other Scopes</span>
                        <span className="font-mono font-bold">
                          {impact.activeOtherAssignmentsCount}
                        </span>
                      </div>
                      <div className="rounded border border-slate-200 dark:border-[#1e2638] bg-background px-2.5 py-1.5 flex items-center justify-between">
                        <span className="text-muted-foreground">POS Terminals</span>
                        <span className="font-mono font-bold">
                          {impact.posTerminalDefaultsCount}
                        </span>
                      </div>
                      <div className="rounded border border-slate-200 dark:border-[#1e2638] bg-background px-2.5 py-1.5 flex items-center justify-between">
                        <span className="text-muted-foreground">Customer Groups</span>
                        <span className="font-mono font-bold">
                          {impact.customerGroupDefaultsCount}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-md border border-amber-300/70 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-amber-900 dark:text-amber-200 flex items-start gap-2 text-[11px]">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      {action === 'disable'
                        ? impact.totalActiveReferences > 0
                          ? `This price list has ${impact.totalActiveReferences} active reference(s). Disabling immediately stops it from resolving prices and hides it from Sales Channel creation and Pricing selectors, while preserving assignments if you re-enable later.`
                          : 'Disabling sets this price list to INACTIVE and excludes it from Sales Channel creation and Pricing selectors until re-enabled.'
                        : 'Archiving marks this price list as ARCHIVED and removes it from active commercial workflows. You can re-enable it later if needed.'}
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant={cfg.variant}
            disabled={isPending || (needsImpactCheck && (impactQuery.isLoading || isBlocked))}
            onClick={() => onConfirm()}
          >
            {isPending ? 'Processing...' : cfg.buttonLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
