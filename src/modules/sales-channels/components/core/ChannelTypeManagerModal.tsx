import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Lock, Plus, Tag } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type { PromotionChannelMap, SalesChannelTypeDto } from '../../types/sales-channels.types'
import { getLocalizedChannelName } from '../../utils/sales-channels-i18n'

interface ChannelTypeManagerModalProps {
  open: boolean
  channelTypes: SalesChannelTypeDto[]
  isSubmitting: boolean
  error?: string | null
  onClose: () => void
  onCreateType: (payload: {
    code: string
    name: string
    nameAr?: string | null
    defaultIsInternal: boolean
    promotionChannelMap?: PromotionChannelMap | null
  }) => Promise<void>
}

export function ChannelTypeManagerModal({
  open,
  channelTypes,
  isSubmitting,
  error,
  onClose,
  onCreateType,
}: ChannelTypeManagerModalProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [nameAr, setNameAr] = useState('')
  const [defaultIsInternal, setDefaultIsInternal] = useState(true)
  const [promotionChannelMap, setPromotionChannelMap] =
    useState<PromotionChannelMap>('ALL')

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-amber-500" />
            {t('core.typesModal.title')}
          </DialogTitle>
          <DialogDescription>
            {t('core.typesModal.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-md border border-border divide-y divide-slate-200 dark:divide-border max-h-60 overflow-y-auto">
            {channelTypes.map((ct) => (
              <div
                key={ct.id}
                className="flex items-center justify-between px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-medium flex items-center gap-2">
                    <span className="font-mono font-semibold">{ct.code}</span>
                    <span>— {getLocalizedChannelName(ct, i18n.language)}</span>
                  </div>
                  {ct.description && (
                    <div className="text-muted-foreground mt-0.5">{ct.description}</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline">
                    {ct.defaultIsInternal
                      ? t('core.labels.internal')
                      : t('core.labels.external')}
                  </Badge>
                  {ct.isSystem ? (
                    <Badge variant="secondary" className="gap-1">
                      <Lock className="h-3 w-3" />
                      {t('core.typesModal.systemBadge')}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-amber-500 text-amber-600">
                      {t('core.typesModal.customBadge')}
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>

          <PermissionGate permission="sales_channels.settings.update">
            <div className="rounded-lg border border-border p-4 space-y-3">
              <div className="text-sm font-medium">
                {t('core.typesModal.registerHeading')}
              </div>
              {error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="ct-code" className="text-xs">
                    {t('core.typesModal.fields.code')}
                  </Label>
                  <Input
                    id="ct-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder={t('core.typesModal.placeholders.code')}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ct-name" className="text-xs">
                    {t('core.typesModal.fields.nameEn')}
                  </Label>
                  <Input
                    id="ct-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('core.typesModal.placeholders.nameEn')}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ct-name-ar" className="text-xs">
                    {t('core.typesModal.fields.nameAr')}
                  </Label>
                  <Input
                    id="ct-name-ar"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder={t('core.typesModal.placeholders.nameAr')}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ct-promo-map" className="text-xs">
                    {t('core.typesModal.fields.promotionMap')}
                  </Label>
                  <select
                    id="ct-promo-map"
                    value={promotionChannelMap}
                    onChange={(e) =>
                      setPromotionChannelMap(e.target.value as PromotionChannelMap)
                    }
                    className="h-8 w-full rounded-md border border-border bg-card px-2 text-xs"
                  >
                    <option value="ALL">{t('core.promotionMaps.ALL')}</option>
                    <option value="POS">{t('core.promotionMaps.POS')}</option>
                    <option value="ONLINE_STORE">{t('core.promotionMaps.ONLINE_STORE')}</option>
                    <option value="MOBILE_APP">{t('core.promotionMaps.MOBILE_APP')}</option>
                    <option value="DIRECT_SALES">{t('core.promotionMaps.DIRECT_SALES')}</option>
                    <option value="B2B_WHOLESALE">{t('core.promotionMaps.B2B_WHOLESALE')}</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2 text-xs">
                  <Switch
                    checked={defaultIsInternal}
                    onCheckedChange={setDefaultIsInternal}
                  />
                  <span>{t('core.typesModal.fields.defaultIsInternal')}</span>
                </div>
                <Button
                  size="sm"
                  disabled={isSubmitting || code.trim().length < 2 || name.trim().length < 2}
                  onClick={async () => {
                    await onCreateType({
                      code: code.trim(),
                      name: name.trim(),
                      nameAr: nameAr.trim() || null,
                      defaultIsInternal,
                      promotionChannelMap,
                    })
                    setCode('')
                    setName('')
                    setNameAr('')
                  }}
                >
                  <Plus className="h-3.5 w-3.5 me-1" />
                  {isSubmitting ? t('core.typesModal.adding') : t('core.typesModal.addType')}
                </Button>
              </div>
            </div>
          </PermissionGate>
        </div>
      </DialogContent>
    </Dialog>
  )
}

