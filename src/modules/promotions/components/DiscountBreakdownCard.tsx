import React from 'react'
import { useTranslation } from 'react-i18next'
import { Gift, Sparkles, Tag, AlertTriangle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

export interface DiscountBreakdownCardProps {
  appliedPromotions: Array<{
    promotionId: string
    code: string
    name: string
    discountAmount: string
    couponCode?: string | null
  }>
  giftLines: Array<{
    promotionId: string
    giftInventoryItemId?: string | null
    giftQuantity: string
    stockSufficient: boolean
    giftPolicyApplied: string
  }>
  rejectedPromotions?: Array<{
    promotionId: string
    code: string
    name: string
    reason: string
  }>
  fallbackUsed?: boolean
  currencySymbol?: string
}

export function DiscountBreakdownCard({
  appliedPromotions,
  giftLines,
  rejectedPromotions = [],
  fallbackUsed = false,
  currencySymbol = '$',
}: DiscountBreakdownCardProps) {
  const { t } = useTranslation('promotions')
  if (
    !fallbackUsed &&
    appliedPromotions.length === 0 &&
    giftLines.length === 0 &&
    rejectedPromotions.length === 0
  ) {
    return null
  }

  return (
    <div className="rounded-md border bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5 space-y-2 text-xs">
      {fallbackUsed && (
        <div className="flex items-center gap-1.5 text-amber-700 font-medium">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{t('breakdown.fallbackActive')}</span>
        </div>
      )}

      {appliedPromotions.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('breakdown.appliedTitle')}</span>
          </div>
          {appliedPromotions.map((p) => (
            <div key={p.promotionId} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 truncate">
                <Badge variant="outline" className="text-[10px] py-0 px-1">
                  {p.code}
                </Badge>
                <span className="truncate text-muted-foreground">{p.name}</span>
                {p.couponCode && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-primary">
                    <Tag className="w-2.5 h-2.5" />
                    {p.couponCode}
                  </span>
                )}
              </div>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                -{currencySymbol}{Number(p.discountAmount).toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      )}

      {giftLines.length > 0 && (
        <div className="space-y-1 pt-1 border-t border-emerald-200/60">
          <div className="flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400">
            <Gift className="w-3.5 h-3.5" />
            <span>{t('breakdown.giftsTitle')}</span>
          </div>
          {giftLines.map((g, idx) => (
            <div key={`${g.promotionId}-${idx}`} className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {t('breakdown.giftLabel', {
                  id: g.giftInventoryItemId ?? t('breakdown.giftFallback'),
                  qty: Number(g.giftQuantity),
                })}
              </span>
              <Badge variant={g.stockSufficient ? 'default' : 'destructive'} className="text-[10px]">
                {g.stockSufficient
                  ? t('breakdown.inStock')
                  : t(`giftPolicies.${g.giftPolicyApplied}`, { defaultValue: g.giftPolicyApplied })}
              </Badge>
            </div>
          ))}
        </div>
      )}

      {rejectedPromotions.length > 0 && (
        <details className="text-[10px] text-muted-foreground pt-1 border-t border-emerald-200/40">
          <summary className="cursor-pointer hover:text-foreground">
            {t('breakdown.nonApplicableCount', { count: rejectedPromotions.length })}
          </summary>
          <ul className="mt-1 space-y-0.5 ps-2">
            {rejectedPromotions.map((r) => (
              <li key={r.promotionId}>
                <span className="font-medium">{r.code}:</span> {r.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

