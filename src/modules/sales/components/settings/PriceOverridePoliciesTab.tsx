import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Loader2, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n'
import {
  createPriceOverridePolicyServerFn,
  deactivatePriceOverridePolicyServerFn,
  getEffectiveOverrideLimitPreviewServerFn,
  listPriceOverridePoliciesServerFn,
} from '@/modules/pricing/api/price-override-policy.api'
import { updateSalesSettingsSectionServerFn } from '../../api/sales-settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function PriceOverridePoliciesTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const { t, i18n } = useTranslation('sales')
  const qc = useQueryClient()
  const [scopeType, setScopeType] = useState<'COMPANY' | 'SALES_CHANNEL' | 'ROLE'>('COMPANY')
  const [salesChannelId, setSalesChannelId] = useState<string>('ALL')
  const [roleId, setRoleId] = useState<string>('')
  const [maxDiscountPercent, setMaxDiscountPercent] = useState('5')
  const [isHardCap, setIsHardCap] = useState(false)
  const [requireReason, setRequireReason] = useState(true)
  const [allowPriceIncrease, setAllowPriceIncrease] = useState(true)

  const { data: policies = [], isLoading } = useQuery({
    queryKey: ['price-override-policies'],
    queryFn: () => listPriceOverridePoliciesServerFn(),
  })

  const { data: preview } = useQuery({
    queryKey: ['effective-override-preview', salesChannelId],
    queryFn: () =>
      getEffectiveOverrideLimitPreviewServerFn({
        data: { salesChannelId: salesChannelId === 'ALL' ? null : salesChannelId },
      }),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      createPriceOverridePolicyServerFn({
        data: {
          scopeType,
          salesChannelId: scopeType === 'SALES_CHANNEL' && salesChannelId !== 'ALL' ? salesChannelId : null,
          roleId: scopeType === 'ROLE' && roleId ? roleId : null,
          maxDiscountPercent,
          isHardCap,
          requireReason,
          allowPriceIncrease,
          allowPriceDecrease: true,
          requireApprovalAboveLimit: true,
          isActive: true,
        },
      }),
    onSuccess: () => {
      toast.success(t('settings.overrideTab.toastCreated'))
      void qc.invalidateQueries({ queryKey: ['price-override-policies'] })
      void qc.invalidateQueries({ queryKey: ['effective-override-preview'] })
    },
    onError: (err: any) => toast.error(err?.message || t('settings.overrideTab.toastCreateError')),
  })

  const deactivateMutation = useMutation({
    mutationFn: (policyId: string) => deactivatePriceOverridePolicyServerFn({ data: { policyId } }),
    onSuccess: () => {
      toast.success(t('settings.overrideTab.toastDeactivated'))
      void qc.invalidateQueries({ queryKey: ['price-override-policies'] })
    },
    onError: (err: any) =>
      toast.error(err?.message || t('settings.overrideTab.toastDeactivateError')),
  })

  const toggleOverrideMutation = useMutation({
    mutationFn: (allowPriceOverride: boolean) =>
      updateSalesSettingsSectionServerFn({
        data: {
          section: 'PRICE_OVERRIDE',
          settings: { allowPriceOverride },
        },
      }),
    onSuccess: () => {
      toast.success(t('settings.overrideTab.toastToggleUpdated'))
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
  })

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {t('settings.overrideTab.title')}
          </CardTitle>
          <CardDescription>
            {t('settings.overrideTab.description')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border bg-muted/20 p-3 text-xs">
            <div>
              <div className="font-semibold">{t('settings.overrideTab.previewTitle')}</div>
              <div className="text-muted-foreground">
                {t('settings.overrideTab.previewDetails', {
                  maxDiscount: preview?.effectiveMaxDiscountPercent ?? '—',
                  increaseStatus: preview?.allowPriceIncrease
                    ? t('settings.overrideTab.increaseAllowed')
                    : t('settings.overrideTab.increaseApprovalReq'),
                  reasonRequired: preview?.requireReason ? t('common.yes') : t('common.no'),
                })}
              </div>
            </div>
            <PermissionGate permission="sales.settings.price_override.manage">
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={hub.pricingSettings.allowPriceOverride}
                  onCheckedChange={(v) => toggleOverrideMutation.mutate(Boolean(v))}
                />
                <span>{t('settings.overrideTab.allowManualToggle')}</span>
              </label>
            </PermissionGate>
          </div>

          <PermissionGate permission="sales.settings.price_override.manage">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end border rounded-md p-3">
              <div className="space-y-1">
                <Label className="text-xs">{t('settings.overrideTab.scopeLabel')}</Label>
                <Select value={scopeType} onValueChange={(v: any) => setScopeType(v)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="COMPANY">
                      {translateSalesEnum(t, 'overridePolicyScope', 'COMPANY')}
                    </SelectItem>
                    <SelectItem value="SALES_CHANNEL">
                      {translateSalesEnum(t, 'overridePolicyScope', 'SALES_CHANNEL')}
                    </SelectItem>
                    <SelectItem value="ROLE">
                      {translateSalesEnum(t, 'overridePolicyScope', 'ROLE')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {scopeType === 'SALES_CHANNEL' && (
                <div className="space-y-1">
                  <Label className="text-xs">{t('settings.overrideTab.channelLabel')}</Label>
                  <Select value={salesChannelId} onValueChange={setSalesChannelId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">{t('settings.overrideTab.selectChannel')}</SelectItem>
                      {hub.salesChannels.map((ch) => (
                        <SelectItem key={ch.id} value={ch.id}>
                          {ch.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {scopeType === 'ROLE' && (
                <div className="space-y-1">
                  <Label className="text-xs">{t('settings.overrideTab.roleLabel')}</Label>
                  <Select value={roleId} onValueChange={setRoleId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={t('settings.overrideTab.chooseRole')} />
                    </SelectTrigger>
                    <SelectContent>
                      {hub.roles.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs">{t('settings.overrideTab.maxUnapprovedLabel')}</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={maxDiscountPercent}
                  onChange={(e) => setMaxDiscountPercent(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="flex flex-col gap-1 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox checked={isHardCap} onCheckedChange={(v) => setIsHardCap(Boolean(v))} />
                  <span>{t('settings.overrideTab.hardCapLabel')}</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={allowPriceIncrease}
                    onCheckedChange={(v) => setAllowPriceIncrease(Boolean(v))}
                  />
                  <span>{t('settings.overrideTab.allowIncreaseLabel')}</span>
                </label>
              </div>

              <div>
                <Button
                  size="sm"
                  className="h-8 text-xs w-full"
                  disabled={createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                >
                  {createMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 me-1 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5 me-1" />
                  )}
                  {t('settings.overrideTab.addPolicyButton')}
                </Button>
              </div>
            </div>
          </PermissionGate>

          {isLoading ? (
            <div className="text-xs text-muted-foreground py-3">
              {t('settings.overrideTab.loadingPolicies')}
            </div>
          ) : (
            <div className="space-y-2">
              {policies.map((pol) => (
                <div
                  key={pol.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">
                      {translateSalesEnum(t, 'overridePolicyScope', pol.scopeType)}
                    </Badge>
                    <span className="font-mono font-bold">
                      {t('settings.overrideTab.maxBadge', {
                        percent: formatLocaleNumber(pol.maxDiscountPercent, i18n.language),
                      })}
                    </span>
                    {pol.isHardCap && (
                      <Badge variant="destructive">{t('settings.overrideTab.hardCapBadge')}</Badge>
                    )}
                    {pol.requireReason && (
                      <Badge variant="secondary">
                        {t('settings.overrideTab.reasonReqBadge')}
                      </Badge>
                    )}
                    {!pol.isActive && (
                      <Badge variant="secondary">{t('settings.overrideTab.inactiveBadge')}</Badge>
                    )}
                  </div>
                  <PermissionGate permission="sales.settings.price_override.manage">
                    {pol.isActive && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t('settings.overrideTab.deactivateAria')}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={deactivateMutation.isPending}
                        onClick={() => deactivateMutation.mutate(pol.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </PermissionGate>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
