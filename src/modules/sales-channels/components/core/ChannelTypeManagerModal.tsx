import React, { useState } from 'react'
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
            Extensible Sales Channel Types
          </DialogTitle>
          <DialogDescription>
            System types are immutable. Register custom channel classifications without database schema changes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-md border border-slate-200 dark:border-[#1e2638] divide-y divide-slate-200 dark:divide-[#1e2638] max-h-60 overflow-y-auto">
            {channelTypes.map((ct) => (
              <div
                key={ct.id}
                className="flex items-center justify-between px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-medium flex items-center gap-2">
                    <span className="font-mono font-semibold">{ct.code}</span>
                    <span>— {ct.name}</span>
                  </div>
                  {ct.description && (
                    <div className="text-muted-foreground mt-0.5">{ct.description}</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline">
                    {ct.defaultIsInternal ? 'Internal' : 'External'}
                  </Badge>
                  {ct.isSystem ? (
                    <Badge variant="secondary" className="gap-1">
                      <Lock className="h-3 w-3" />
                      System
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-amber-500 text-amber-600">
                      Custom
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>

          <PermissionGate permission="sales_channels.settings.update">
            <div className="rounded-lg border border-slate-200 dark:border-[#1e2638] p-4 space-y-3">
              <div className="text-sm font-medium">Register Custom Channel Type</div>
              {error && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="ct-code" className="text-xs">
                    Code
                  </Label>
                  <Input
                    id="ct-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="KIOSK_SHOWROOM"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ct-name" className="text-xs">
                    Name (EN)
                  </Label>
                  <Input
                    id="ct-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Showroom Kiosk"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ct-name-ar" className="text-xs">
                    Name (AR)
                  </Label>
                  <Input
                    id="ct-name-ar"
                    dir="rtl"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder="كشك العرض"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ct-promo-map" className="text-xs">
                    Promotions Channel Mapping
                  </Label>
                  <select
                    id="ct-promo-map"
                    value={promotionChannelMap}
                    onChange={(e) =>
                      setPromotionChannelMap(e.target.value as PromotionChannelMap)
                    }
                    className="h-8 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-2 text-xs"
                  >
                    <option value="ALL">ALL</option>
                    <option value="POS">POS</option>
                    <option value="ONLINE_STORE">ONLINE_STORE</option>
                    <option value="MOBILE_APP">MOBILE_APP</option>
                    <option value="DIRECT_SALES">DIRECT_SALES</option>
                    <option value="B2B_WHOLESALE">B2B_WHOLESALE</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2 text-xs">
                  <Switch
                    checked={defaultIsInternal}
                    onCheckedChange={setDefaultIsInternal}
                  />
                  <span>Default as Internal Enterprise Channel</span>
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
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  {isSubmitting ? 'Adding...' : 'Add Type'}
                </Button>
              </div>
            </div>
          </PermissionGate>
        </div>
      </DialogContent>
    </Dialog>
  )
}

