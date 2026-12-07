import React from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatLocaleDateTime } from '@/lib/i18n/format'

export function CouponDetailsTabs({ coupon }: { coupon: any }) {
  const { t, i18n } = useTranslation('promotions')

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="font-mono text-2xl">{coupon.code}</CardTitle>
            <Badge>{t(`couponStatus.${coupon.status}`, { defaultValue: coupon.status })}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {t('coupons.campaignMeta')} {coupon.campaign?.name} • {t('coupons.promotionMeta')} {coupon.campaign?.promotion?.code}
          </p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            {t('coupons.redemptionsMeta')} <strong>{coupon.currentRedemptions} / {coupon.maxRedemptions}</strong>
          </div>
          <div>
            {t('coupons.activeReservedMeta')} <strong>{coupon.reservedCount}</strong>
          </div>
          <div>
            {t('coupons.expiresMeta')} <strong>{formatLocaleDateTime(coupon.validTo, i18n.language)}</strong>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t('coupons.redemptionLedgerTitle', { count: coupon.redemptions?.length ?? 0 })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {(coupon.redemptions ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('coupons.noRedemptions')}</p>
          ) : (
            <div className="space-y-2 text-sm">
              {coupon.redemptions.map((r: any) => (
                <div key={String(r.id)} className="border rounded-md p-2.5 flex justify-between">
                  <div>
                    <span className="font-mono text-xs">
                      {t(`channels.${r.channel}`, { defaultValue: r.channel })}
                    </span>{' '}
                    • {t('coupons.discountLabel')}{' '}
                    <strong>${String(r.discountAmount)}</strong>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatLocaleDateTime(r.redeemedAt, i18n.language)}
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

