import React, { useEffect, useState } from 'react'
import { RotateCcw, Save, Settings } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { formatLocaleDateTime } from '@/lib/i18n/format'
import type { PromotionSettingsDto } from '../types/promotions.types'

interface PromotionSettingsFormProps {
  settings: PromotionSettingsDto | null
  history?: any[]
  onSave: (patch: Record<string, any>) => Promise<void>
  onResetDefaults: () => Promise<void>
}

export function PromotionSettingsForm({
  settings,
  history = [],
  onSave,
  onResetDefaults,
}: PromotionSettingsFormProps) {
  const { t, i18n } = useTranslation('promotions')
  const [form, setForm] = useState<Record<string, any>>({})
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  useEffect(() => {
    if (settings) {
      setForm({
        maxStackingDepth: settings.maxStackingDepth,
        maxCombinedDiscountPercent: Number(settings.maxCombinedDiscountPercent),
        allowManualDiscountWithPromo: settings.allowManualDiscountWithPromo,
        manualDiscountRequiresApproval: settings.manualDiscountRequiresApproval,
        maxManualDiscountPercent: Number(settings.maxManualDiscountPercent),
        couponReservationTtlMinutes: settings.couponReservationTtlMinutes,
        couponValidationRateLimitPerMin: settings.couponValidationRateLimitPerMin,
        giftOutOfStockBehavior: settings.giftOutOfStockBehavior,
        defaultReturnPolicy: settings.defaultReturnPolicy,
        fallbackCalculationBehavior: settings.fallbackCalculationBehavior,
        requirePromotionApproval: settings.requirePromotionApproval,
        autoExpireEnabled: settings.autoExpireEnabled,
      })
    }
  }, [settings])

  if (!settings) {
    return <div className="p-6 text-sm text-muted-foreground">{t('settings.loading')}</div>
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setSavedMsg(null)
    try {
      await onSave(form)
      setSavedMsg(t('settings.savedMsg'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Settings className="w-4 h-4" /> {t('settings.generalCardTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <label className="flex items-center justify-between gap-2">
              <span>{t('settings.requireApprovalLabel')}</span>
              <input
                type="checkbox"
                checked={Boolean(form.requirePromotionApproval)}
                onChange={(e) => setForm({ ...form, requirePromotionApproval: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-2">
              <span>{t('settings.autoExpireLabel')}</span>
              <input
                type="checkbox"
                checked={Boolean(form.autoExpireEnabled)}
                onChange={(e) => setForm({ ...form, autoExpireEnabled: e.target.checked })}
              />
            </label>
            <div>
              <label className="text-xs font-medium block mb-1">{t('settings.fallbackPolicyLabel')}</label>
              <select
                value={form.fallbackCalculationBehavior}
                onChange={(e) => setForm({ ...form, fallbackCalculationBehavior: e.target.value })}
                className="w-full h-9 rounded-md border bg-background px-2 text-xs"
              >
                <option value="USE_LAST_SYNCED_SNAPSHOT">{t('offlinePolicies.USE_LAST_SYNCED_SNAPSHOT')}</option>
                <option value="ALLOW_MANUAL_SUPERVISOR">{t('offlinePolicies.ALLOW_MANUAL_SUPERVISOR')}</option>
                <option value="BLOCK_PROMOTION">{t('offlinePolicies.BLOCK_PROMOTION')}</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('settings.stackingCardTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">{t('settings.maxStackingDepthLabel')}</label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={form.maxStackingDepth ?? 3}
                  onChange={(e) => setForm({ ...form, maxStackingDepth: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">{t('settings.maxCombinedDiscountLabel')}</label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={form.maxCombinedDiscountPercent ?? 50}
                  onChange={(e) =>
                    setForm({ ...form, maxCombinedDiscountPercent: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium block mb-1">{t('settings.maxManualDiscountLabel')}</label>
              <Input
                type="number"
                min={0}
                max={100}
                value={form.maxManualDiscountPercent ?? 20}
                onChange={(e) =>
                  setForm({ ...form, maxManualDiscountPercent: Number(e.target.value) })
                }
              />
            </div>

            <label className="flex items-center justify-between gap-2">
              <span>{t('settings.allowManualWithPromoLabel')}</span>
              <input
                type="checkbox"
                checked={Boolean(form.allowManualDiscountWithPromo)}
                onChange={(e) =>
                  setForm({ ...form, allowManualDiscountWithPromo: e.target.checked })
                }
              />
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('settings.couponCardTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <label className="text-xs font-medium block mb-1">{t('settings.reservationTtlLabel')}</label>
              <Input
                type="number"
                min={1}
                value={form.couponReservationTtlMinutes ?? 15}
                onChange={(e) =>
                  setForm({ ...form, couponReservationTtlMinutes: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">{t('settings.rateLimitLabel')}</label>
              <Input
                type="number"
                min={1}
                value={form.couponValidationRateLimitPerMin ?? 30}
                onChange={(e) =>
                  setForm({ ...form, couponValidationRateLimitPerMin: Number(e.target.value) })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('settings.giftReturnCardTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <label className="text-xs font-medium block mb-1">{t('settings.giftOutOfStockLabel')}</label>
              <select
                value={form.giftOutOfStockBehavior}
                onChange={(e) => setForm({ ...form, giftOutOfStockBehavior: e.target.value })}
                className="w-full h-9 rounded-md border bg-background px-2 text-xs"
              >
                <option value="SKIP_GIFT">{t('giftPolicies.SKIP_GIFT')}</option>
                <option value="BLOCK_PROMOTION">{t('giftPolicies.BLOCK_PROMOTION')}</option>
                <option value="SUBSTITUTE">{t('giftPolicies.SUBSTITUTE')}</option>
                <option value="ASK_CASHIER">{t('giftPolicies.ASK_CASHIER')}</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">{t('settings.defaultReturnPolicyLabel')}</label>
              <select
                value={form.defaultReturnPolicy}
                onChange={(e) => setForm({ ...form, defaultReturnPolicy: e.target.value })}
                className="w-full h-9 rounded-md border bg-background px-2 text-xs"
              >
                <option value="RETURN_ALL">{t('returnPolicies.RETURN_ALL')}</option>
                <option value="RECALCULATE_ELIGIBILITY">{t('returnPolicies.RECALCULATE_ELIGIBILITY')}</option>
                <option value="KEEP_GIFT">{t('returnPolicies.KEEP_GIFT')}</option>
                <option value="DEDUCT_GIFT_VALUE">{t('returnPolicies.DEDUCT_GIFT_VALUE')}</option>
              </select>
            </div>
          </CardContent>
        </Card>
      </div>

      {savedMsg && <p className="text-sm text-emerald-600 font-medium">{savedMsg}</p>}

      <PermissionGate permission="promotions.settings.manage">
        <div className="flex items-center justify-between">
          <Button type="button" variant="outline" onClick={onResetDefaults} disabled={saving}>
            <RotateCcw className="w-4 h-4 me-1.5" /> {t('settings.resetDefaultsBtn')}
          </Button>
          <Button type="submit" disabled={saving}>
            <Save className="w-4 h-4 me-1.5" /> {t('settings.saveSettingsBtn')}
          </Button>
        </div>
      </PermissionGate>

      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t('settings.historyCardTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs font-mono">
            {history.map((h) => (
              <div key={String(h.id)} className="border-b py-1 flex justify-between">
                <span>{h.action}</span>
                <span>{formatLocaleDateTime(h.createdAt, i18n.language)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </form>
  )
}

