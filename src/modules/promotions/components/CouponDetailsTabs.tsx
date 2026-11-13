import React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export function CouponDetailsTabs({ coupon }: { coupon: any }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="font-mono text-2xl">{coupon.code}</CardTitle>
            <Badge>{coupon.status}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Campaign: {coupon.campaign?.name} • Promotion: {coupon.campaign?.promotion?.code}
          </p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            Redemptions: <strong>{coupon.currentRedemptions} / {coupon.maxRedemptions}</strong>
          </div>
          <div>
            Active Reserved: <strong>{coupon.reservedCount}</strong>
          </div>
          <div>
            Expires: <strong>{new Date(coupon.validTo).toLocaleString()}</strong>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Redemption Ledger ({coupon.redemptions?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {(coupon.redemptions ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No redemptions recorded yet.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {coupon.redemptions.map((r: any) => (
                <div key={String(r.id)} className="border rounded-md p-2.5 flex justify-between">
                  <div>
                    <span className="font-mono text-xs">{r.channel}</span> • Discount:{' '}
                    <strong>${String(r.discountAmount)}</strong>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(r.redeemedAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

