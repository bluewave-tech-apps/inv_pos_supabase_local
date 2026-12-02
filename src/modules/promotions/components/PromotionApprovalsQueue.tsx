import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CheckCircle2, XCircle, Eye, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { PromotionStatusBadge } from './PromotionStatusBadge'

interface PromotionApprovalsQueueProps {
  pendingItems: any[]
  isLoading: boolean
  currentEmployeeId?: string | null
  canBypassSod?: boolean
  onApprove: (promotionId: string, versionId: string) => Promise<void>
  onReject: (promotionId: string, versionId: string, reason: string) => Promise<void>
}

export function PromotionApprovalsQueue({
  pendingItems,
  isLoading,
  currentEmployeeId = null,
  canBypassSod = false,
  onApprove,
  onReject,
}: PromotionApprovalsQueueProps) {
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const normalizedCurrentEmpId = currentEmployeeId != null ? String(currentEmployeeId) : null

  const runRowAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key)
    setActionError(null)
    try {
      await fn()
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to process promotion approval decision.'
      )
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Pending Promotion Approvals</CardTitle>
        <p className="text-sm text-muted-foreground">
          Review submitted promotion rules before they can be published and locked. Submitters cannot self-approve unless authorized with SoD bypass privilege.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {actionError && (
          <Alert variant="destructive" className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <AlertDescription>{actionError}</AlertDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 shrink-0"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </Alert>
        )}

        {isLoading ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Loading queue...</p>
        ) : pendingItems.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            No promotions are waiting for approval.
          </p>
        ) : (
          pendingItems.map((promo) => {
            const latest = promo.versions?.[0]
            const key = String(promo.id)
            const submittedBy =
              latest?.submittedByEmployeeId != null ? String(latest.submittedByEmployeeId) : null
            const createdBy =
              latest?.createdByEmployeeId != null ? String(latest.createdByEmployeeId) : null
            const isSubmitter = Boolean(
              normalizedCurrentEmpId &&
                ((submittedBy != null && submittedBy === normalizedCurrentEmpId) ||
                  (submittedBy == null &&
                    createdBy != null &&
                    createdBy === normalizedCurrentEmpId))
            )
            const isBlockedBySod = isSubmitter && !canBypassSod
            const isRowBusy = busyKey === key

            return (
              <div
                key={key}
                className="rounded-lg border p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">{promo.code}</span>
                    <PromotionStatusBadge status={promo.status} />
                    {isBlockedBySod && (
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      >
                        Submitted by you — requires another approver
                      </Badge>
                    )}
                    {isSubmitter && canBypassSod && (
                      <Badge
                        variant="outline"
                        className="gap-1 border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                      >
                        <ShieldCheck className="h-3 w-3" />
                        SoD Bypass
                      </Badge>
                    )}
                  </div>
                  <div className="font-medium">{promo.name}</div>
                  <div className="text-xs text-muted-foreground">
                    Type: {promo.promotionType} • Priority: {promo.priority} • Valid{' '}
                    {new Date(promo.validFrom).toLocaleDateString()} →{' '}
                    {new Date(promo.validTo).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link to="/promotions/$promotionId" params={{ promotionId: key }}>
                    <Button variant="outline" size="sm" className="gap-1">
                      <Eye className="h-4 w-4" />
                      Inspect
                    </Button>
                  </Link>
                  {latest && (
                    <>
                      <PermissionGate permission="promotions.promotion.approve">
                        <Button
                          size="sm"
                          className="gap-1"
                          disabled={isRowBusy || isBlockedBySod}
                          title={
                            isBlockedBySod
                              ? 'Segregation of Duties: submitter cannot self-approve this promotion'
                              : undefined
                          }
                          onClick={() =>
                            runRowAction(key, () => onApprove(key, String(latest.id)))
                          }
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve
                        </Button>
                      </PermissionGate>
                      <PermissionGate permission="promotions.promotion.reject">
                        <div className="flex items-center gap-1">
                          <Input
                            className="h-8 w-44 text-xs"
                            placeholder="Rejection reason..."
                            value={reasons[key] ?? ''}
                            onChange={(e) =>
                              setReasons((prev) => ({ ...prev, [key]: e.target.value }))
                            }
                          />
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={isRowBusy || (reasons[key] ?? '').trim().length < 3}
                            onClick={() =>
                              runRowAction(key, () =>
                                onReject(key, String(latest.id), (reasons[key] ?? '').trim())
                              )
                            }
                            className="gap-1"
                          >
                            <XCircle className="h-4 w-4" />
                            Reject
                          </Button>
                        </div>
                      </PermissionGate>
                    </>
                  )}
                </div>
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}

