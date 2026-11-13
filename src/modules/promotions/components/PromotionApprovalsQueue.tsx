import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CheckCircle2, XCircle, Eye } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { PromotionStatusBadge } from './PromotionStatusBadge'

interface PromotionApprovalsQueueProps {
  pendingItems: any[]
  isLoading: boolean
  onApprove: (promotionId: string, versionId: string) => Promise<void>
  onReject: (promotionId: string, versionId: string, reason: string) => Promise<void>
}

export function PromotionApprovalsQueue({
  pendingItems,
  isLoading,
  onApprove,
  onReject,
}: PromotionApprovalsQueueProps) {
  const [reasons, setReasons] = useState<Record<string, string>>({})

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Pending Promotion Approvals</CardTitle>
        <p className="text-sm text-muted-foreground">
          Review submitted promotion rules before they can be published and locked. Submitters cannot self-approve.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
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
            return (
              <div
                key={key}
                className="rounded-lg border p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{promo.code}</span>
                    <PromotionStatusBadge status={promo.status} />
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
                          onClick={() => onApprove(key, String(latest.id))}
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
                            disabled={(reasons[key] ?? '').trim().length < 3}
                            onClick={() =>
                              onReject(key, String(latest.id), (reasons[key] ?? '').trim())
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

