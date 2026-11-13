import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Eye } from 'lucide-react'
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
          Real-Time Sellable Availability Simulator
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedVariantId}
            onChange={(e) => setSelectedVariantId(e.target.value)}
            className="h-9 min-w-[260px] rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-2.5 text-xs"
          >
            <option value="">Select variant to inspect...</option>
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
            {checkMutation.isPending ? 'Checking...' : 'Calculate Live Availability'}
          </Button>
        </div>

        {preview && (
          <div className="rounded-lg border border-slate-200 dark:border-[#1e2638] p-3 space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <div className="text-muted-foreground">Central On Hand</div>
                <div className="font-mono font-semibold">{preview.centralOnHand}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Central Reserved</div>
                <div className="font-mono font-semibold">{preview.centralReserved}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Safety + Buffer</div>
                <div className="font-mono font-semibold">{preview.effectiveSafetyAndBuffer}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Allocated Cap</div>
                <div className="font-mono font-semibold">{preview.channelAllocatedCap ?? '—'}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Net Sellable</div>
                <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {preview.sellableQuantity}
                </div>
              </div>
            </div>

            {preview.warehouseBreakdown.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#1e2638] space-y-1">
                {preview.warehouseBreakdown.map((wb) => (
                  <div key={wb.warehouseId} className="flex justify-between font-mono text-[11px]">
                    <span>
                      P{wb.priority} • {wb.warehouseCode}
                    </span>
                    <span>
                      OnHand {wb.onHand} / Res {wb.reserved} → Sellable {wb.sellable}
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

