import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Eye } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { queryChannelAvailabilityServerFn } from '../../api/sales-channels-inventory.api'
import type { ChannelAvailabilityItemDto } from '../../types/sales-channels.types'

interface ChannelAvailabilityPreviewProps {
  channelId: string
  variants: Array<{ id: string; sku: string; variantName: string }>
}

export function ChannelAvailabilityPreview({
  channelId,
  variants,
}: ChannelAvailabilityPreviewProps) {
  const { t } = useTranslation('sales-channels')
  const [selectedVariantId, setSelectedVariantId] = useState(variants[0]?.id ?? '')
  const [preview, setPreview] = useState<ChannelAvailabilityItemDto | null>(null)

  const checkMutation = useMutation({
    mutationFn: async (variantId: string) => {
      const items = await queryChannelAvailabilityServerFn({
        data: { channelId, productVariantIds: [variantId] },
      })
      return items[0] ?? null
    },
    onSuccess: (item) => setPreview(item),
  })

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Eye className="h-4 w-4 text-amber-500" />
          {t('inventory.availability.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedVariantId}
            onChange={(e) => setSelectedVariantId(e.target.value)}
            className="h-9 min-w-[260px] rounded-md border border-border bg-card px-2.5 text-xs"
          >
            <option value="">{t('inventory.availability.selectVariant')}</option>
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.sku} — {v.variantName}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={!selectedVariantId || checkMutation.isPending}
            onClick={() => checkMutation.mutate(selectedVariantId)}
          >
            {checkMutation.isPending
              ? t('inventory.availability.checking')
              : t('inventory.availability.calculate')}
          </Button>
        </div>

        {preview && (
          <div className="rounded-lg border border-border p-3 space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <div className="text-muted-foreground">
                  {t('inventory.availability.metrics.centralOnHand')}
                </div>
                <div className="font-mono font-semibold">{preview.centralOnHand}</div>
              </div>
              <div>
                <div className="text-muted-foreground">
                  {t('inventory.availability.metrics.centralReserved')}
                </div>
                <div className="font-mono font-semibold">{preview.centralReserved}</div>
              </div>
              <div>
                <div className="text-muted-foreground">
                  {t('inventory.availability.metrics.safetyAndBuffer')}
                </div>
                <div className="font-mono font-semibold">{preview.effectiveSafetyAndBuffer}</div>
              </div>
              <div>
                <div className="text-muted-foreground">
                  {t('inventory.availability.metrics.allocatedCap')}
                </div>
                <div className="font-mono font-semibold">{preview.channelAllocatedCap ?? '—'}</div>
              </div>
              <div>
                <div className="text-muted-foreground">
                  {t('inventory.availability.metrics.netSellable')}
                </div>
                <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {preview.sellableQuantity}
                </div>
              </div>
            </div>

            {preview.warehouseBreakdown.length > 0 && (
              <div className="pt-2 border-t border-border space-y-1">
                {preview.warehouseBreakdown.map((wb) => (
                  <div key={wb.warehouseId} className="flex justify-between font-mono text-[11px]">
                    <span>
                      {t('inventory.availability.priorityPrefix', {
                        priority: wb.priority,
                      })}{' '}
                      • {wb.warehouseCode}
                    </span>
                    <span>
                      {t('inventory.availability.onHandShort')} {wb.onHand} /{' '}
                      {t('inventory.availability.reservedShort')} {wb.reserved}{' '}
                      <span className="inline-block rtl:rotate-180">→</span>{' '}
                      {t('inventory.availability.sellableShort')} {wb.sellable}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

