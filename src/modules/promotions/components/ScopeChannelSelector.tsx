import React from 'react'
import { Badge } from '@/components/ui/badge'
import type { PromotionChannelType } from '../types/promotions.types'

const ALL_CHANNELS: PromotionChannelType[] = [
  'POS',
  'ONLINE_STORE',
  'MOBILE_APP',
  'DIRECT_SALES',
  'B2B_WHOLESALE',
  'ALL',
]

interface ScopeChannelSelectorProps {
  selectedChannels: PromotionChannelType[]
  onToggleChannel: (channel: PromotionChannelType) => void
  readOnly?: boolean
}

export function ScopeChannelSelector({
  selectedChannels,
  onToggleChannel,
  readOnly,
}: ScopeChannelSelectorProps) {
  return (
    <div className="space-y-4">
      <div>
        <div className="text-sm font-medium mb-2">Eligible Sales Channels</div>
        <div className="flex flex-wrap gap-2">
          {ALL_CHANNELS.map((ch) => {
            const active = selectedChannels.includes(ch)
            return (
              <button
                key={ch}
                type="button"
                disabled={readOnly}
                onClick={() => onToggleChannel(ch)}
                className="focus:outline-none"
              >
                <Badge variant={active ? 'default' : 'outline'} className="cursor-pointer px-3 py-1">
                  {ch.replace(/_/g, ' ')}
                </Badge>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

