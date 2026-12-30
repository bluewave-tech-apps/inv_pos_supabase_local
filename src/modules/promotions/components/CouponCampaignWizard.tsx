import React, { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  createCouponCampaignServerFn,
  generateBulkCouponsServerFn,
} from '../api/coupons.api'

export function CouponCampaignWizard({ promotions }: { promotions: any[] }) {
  const { t } = useTranslation('promotions')
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [promotionId, setPromotionId] = useState(promotions[0]?.id ?? '')
  const [campaignType, setCampaignType] = useState('UNIQUE_BULK_CODES')
  const [codePrefix, setCodePrefix] = useState('SAVE')
  const [count, setCount] = useState(50)
  const [maxUsesPerCoupon, setMaxUsesPerCoupon] = useState(1)
  const [validFrom, setValidFrom] = useState(new Date().toISOString().slice(0, 16))
  const [validTo, setValidTo] = useState(
    new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 16)
  )
  const [isPrivate, setIsPrivate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const camp = await createCouponCampaignServerFn({
        data: {
          companyId: '1',
          promotionId: String(promotionId),
          name: name.trim(),
          campaignType: campaignType as any,
          codePrefix: codePrefix.trim() || null,
          codeLength: 8,
          maxUsesPerCoupon,
          maxUsesPerCustomer: 1,
          validFrom: new Date(validFrom).toISOString(),
          validTo: new Date(validTo).toISOString(),
          isPrivate,
        },
      })
      await generateBulkCouponsServerFn({
        data: {
          companyId: '1',
          campaignId: camp.id,
          count,
        },
      })
      await navigate({ to: '/promotions/coupon-campaigns' })
    } catch (err) {
      setError(err instanceof Error ? err.message : t('campaigns.errCreateFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="text-xl">{t('campaigns.wizardTitle')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-md border border-destructive/40 bg-destructive/10 text-sm text-destructive">
              {error}
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-muted-foreground">{t('campaigns.campaignNameRequired')}</label>
            <Input
              required
              className="mt-1"
              placeholder={t('campaigns.campaignNameExamplePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('campaigns.linkedPromotionRequired')}</label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
                value={promotionId}
                onChange={(e) => setPromotionId(e.target.value)}
              >
                {promotions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('campaigns.campaignType')}</label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
                value={campaignType}
                onChange={(e) => setCampaignType(e.target.value)}
              >
                <option value="UNIQUE_BULK_CODES">{t('campaigns.typeUniqueBulkOption')}</option>
                <option value="SINGLE_SHARED_CODE">{t('campaigns.typeSingleSharedOption')}</option>
                <option value="CUSTOMER_SPECIFIC">{t('campaigns.typeCustomerSpecificOption')}</option>
                <option value="POS_INSTANT_COUPON">{t('campaigns.typePosInstantOption')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('campaigns.codePrefixLabel')}</label>
              <Input
                className="mt-1 font-mono uppercase"
                value={codePrefix}
                onChange={(e) => setCodePrefix(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('campaigns.codesToGenerateLabel')}</label>
              <Input
                type="number"
                min={1}
                max={10000}
                className="mt-1"
                value={count}
                onChange={(e) => setCount(Number(e.target.value) || 1)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('campaigns.maxUsesPerCouponLabel')}</label>
              <Input
                type="number"
                min={1}
                className="mt-1"
                value={maxUsesPerCoupon}
                onChange={(e) => setMaxUsesPerCoupon(Number(e.target.value) || 1)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('campaigns.validFromLabel')}</label>
              <Input
                type="datetime-local"
                className="mt-1"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('campaigns.validToLabel')}</label>
              <Input
                type="datetime-local"
                className="mt-1"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
            />
            {t('campaigns.privateCampaignLabel')}
          </label>

          <Button type="submit" disabled={busy || !promotionId} className="gap-1.5">
            <Sparkles className="h-4 w-4" />
            {busy ? t('campaigns.generating') : t('campaigns.submitCreateAndGenerate')}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

