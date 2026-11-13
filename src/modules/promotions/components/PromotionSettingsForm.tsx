import React, { useEffect, useState } from 'react'
import { RotateCcw, Save, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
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
    return <div className="p-6 text-sm text-muted-foreground">Loading settings...</div>
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setSavedMsg(null)
    try {
      await onSave(form)
      setSavedMsg('Governance policies saved and audited.')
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
              <Settings className="w-4 h-4" /> General & Approval Governance
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <label className="flex items-center justify-between gap-2">
              <span>Require Promotion Approval Workflow</span>
              <input
                type="checkbox"
                checked={Boolean(form.requirePromotionApproval)}
                onChange={(e) => setForm({ ...form, requirePromotionApproval: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-2">
              <span>Auto-Expire Ended Promotions</span>
              <input
                type="checkbox"
                checked={Boolean(form.autoExpireEnabled)}
                onChange={(e) => setForm({ ...form, autoExpireEnabled: e.target.checked })}
              />
            </label>
            <div>
              <label className="text-xs font-medium block mb-1">Engine Outage Fallback Policy</label>
              <select
                value={form.fallbackCalculationBehavior}
                onChange={(e) => setForm({ ...form, fallbackCalculationBehavior: e.target.value })}
                className="w-full h-9 rounded-md border bg-background px-2 text-xs"
              >
                <option value="USE_LAST_SYNCED_SNAPSHOT">USE_LAST_SYNCED_SNAPSHOT</option>
                <option value="ALLOW_MANUAL_SUPERVISOR">ALLOW_MANUAL_SUPERVISOR</option>
                <option value="BLOCK_PROMOTION">BLOCK_PROMOTION</option>
              </select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Discount & Stacking Limits</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Max Stacking Depth</label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={form.maxStackingDepth ?? 3}
                  onChange={(e) => setForm({ ...form, maxStackingDepth: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Max Combined Discount (%)</label>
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
              <label className="text-xs font-medium block mb-1">Max Unapproved Manual Discount (%)</label>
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
              <span>Allow Manual Discount With Promotions</span>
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
            <CardTitle className="text-sm">Coupon Policies</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <label className="text-xs font-medium block mb-1">Reservation TTL (minutes)</label>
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
              <label className="text-xs font-medium block mb-1">Rate Limit / Minute</label>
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
            <CardTitle className="text-sm">Gift & Return Policies</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <label className="text-xs font-medium block mb-1">Gift Out-of-Stock Behavior</label>
              <select
                value={form.giftOutOfStockBehavior}
                onChange={(e) => setForm({ ...form, giftOutOfStockBehavior: e.target.value })}
                className="w-full h-9 rounded-md border bg-background px-2 text-xs"
              >
                <option value="SKIP_GIFT">SKIP_GIFT</option>
                <option value="BLOCK_PROMOTION">BLOCK_PROMOTION</option>
                <option value="SUBSTITUTE">SUBSTITUTE</option>
                <option value="ASK_CASHIER">ASK_CASHIER</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Default Return Policy</label>
              <select
                value={form.defaultReturnPolicy}
                onChange={(e) => setForm({ ...form, defaultReturnPolicy: e.target.value })}
                className="w-full h-9 rounded-md border bg-background px-2 text-xs"
              >
                <option value="RETURN_ALL">RETURN_ALL</option>
                <option value="RECALCULATE_ELIGIBILITY">RECALCULATE_ELIGIBILITY</option>
                <option value="KEEP_GIFT">KEEP_GIFT</option>
                <option value="DEDUCT_GIFT_VALUE">DEDUCT_GIFT_VALUE</option>
              </select>
            </div>
          </CardContent>
        </Card>
      </div>

      {savedMsg && <p className="text-sm text-emerald-600 font-medium">{savedMsg}</p>}

      <PermissionGate permission="promotions.settings.manage">
        <div className="flex items-center justify-between">
          <Button type="button" variant="outline" onClick={onResetDefaults} disabled={saving}>
            <RotateCcw className="w-4 h-4 mr-1.5" /> Reset to Factory Defaults
          </Button>
          <Button type="submit" disabled={saving}>
            <Save className="w-4 h-4 mr-1.5" /> Save Governance Settings
          </Button>
        </div>
      </PermissionGate>

      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Settings Change History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs font-mono">
            {history.map((h) => (
              <div key={String(h.id)} className="border-b py-1 flex justify-between">
                <span>{h.action}</span>
                <span>{new Date(h.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </form>
  )
}

