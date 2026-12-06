import React from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, Ban } from 'lucide-react'
import type { PromotionChannelType } from '../types/promotions.types'

const ALL_CHANNELS: PromotionChannelType[] = [
  'POS',
  'ONLINE_STORE',
  'MOBILE_APP',
  'DIRECT_SALES',
  'B2B_WHOLESALE',
  'ALL',
]

export interface SalesChannelOption {
  id: string
  code: string
  name: string
}

interface ScopeChannelSelectorProps {
  selectedChannels: PromotionChannelType[]
  onToggleChannel: (channel: PromotionChannelType) => void
  salesChannels?: SalesChannelOption[]
  includedSalesChannelIds?: string[]
  excludedSalesChannelIds?: string[]
  onToggleIncludedSalesChannel?: (id: string) => void
  onToggleExcludedSalesChannel?: (id: string) => void
  readOnly?: boolean
}

export function ScopeChannelSelector({
  selectedChannels,
  onToggleChannel,
  salesChannels = [],
  includedSalesChannelIds = [],
  excludedSalesChannelIds = [],
  onToggleIncludedSalesChannel,
  onToggleExcludedSalesChannel,
  readOnly,
}: ScopeChannelSelectorProps) {
  const { t } = useTranslation('promotions')
  return (
    <div className="space-y-5">
      <div>
        <div className="text-sm font-medium mb-2">{t('scope.eligibleChannelsTitle')}</div>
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
                  {t(`channels.${ch}`, { defaultValue: ch.replace(/_/g, ' ') })}
                </Badge>
              </button>
            )
          })}
        </div>
      </div>

      {salesChannels.length > 0 && (onToggleIncludedSalesChannel || onToggleExcludedSalesChannel) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t">
          {onToggleIncludedSalesChannel && (
            <div className="space-y-2">
              <div className="text-xs font-semibold flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('scope.allowSpecificTitle')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {salesChannels.map((sc) => {
                  const isInc = includedSalesChannelIds.includes(sc.id)
                  return (
                    <button
                      key={`inc-${sc.id}`}
                      type="button"
                      disabled={readOnly}
                      onClick={() => onToggleIncludedSalesChannel(sc.id)}
                      className="focus:outline-none"
                    >
                      <Badge
                        variant={isInc ? 'default' : 'outline'}
                        className="cursor-pointer text-xs px-2.5 py-0.5"
                      >
                        {sc.code} — {sc.name}
                      </Badge>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {onToggleExcludedSalesChannel && (
            <div className="space-y-2">
              <div className="text-xs font-semibold flex items-center gap-1.5 text-destructive">
                <Ban className="h-3.5 w-3.5" />
                {t('scope.excludeSpecificTitle')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {salesChannels.map((sc) => {
                  const isExc = excludedSalesChannelIds.includes(sc.id)
                  return (
                    <button
                      key={`exc-${sc.id}`}
                      type="button"
                      disabled={readOnly}
                      onClick={() => onToggleExcludedSalesChannel(sc.id)}
                      className="focus:outline-none"
                    >
                      <Badge
                        variant={isExc ? 'destructive' : 'outline'}
                        className="cursor-pointer text-xs px-2.5 py-0.5"
                      >
                        {sc.code} — {sc.name}
                      </Badge>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="rounded-md border bg-muted/20 p-3 text-xs space-y-1">
        <div className="font-semibold text-foreground">{t('scope.previewTitle')}</div>
        <div className="text-muted-foreground">
          {t('scope.channelTypesLabel')}{' '}
          <span className="font-medium text-foreground">
            {selectedChannels.length > 0
              ? selectedChannels
                  .map((ch) => t(`channels.${ch}`, { defaultValue: ch }))
                  .join(', ')
              : t('scope.allUnrestricted')}
          </span>
        </div>
        {includedSalesChannelIds.length > 0 && (
          <div className="text-emerald-700 dark:text-emerald-400">
            {t('scope.restrictedCount', { count: includedSalesChannelIds.length })}
          </div>
        )}
        {excludedSalesChannelIds.length > 0 && (
          <div className="text-destructive">
            {t('scope.excludedCount', { count: excludedSalesChannelIds.length })}
          </div>
        )}
      </div>
    </div>
  )
}

