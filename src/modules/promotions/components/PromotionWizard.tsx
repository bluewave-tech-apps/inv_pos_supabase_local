import React, { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { usePromotionWizardStore } from '../stores/promotion-wizard.store'
import { ConditionBuilder } from './ConditionBuilder'
import { RewardBuilder } from './RewardBuilder'
import { ScopeChannelSelector } from './ScopeChannelSelector'
import { StackingConfigForm } from './StackingConfigForm'
import { getCustomerPricingLookupsServerFn } from '@/modules/pricing/api/customer-pricing.api'
import {
  createPromotionServerFn,
  getPromotionDetailServerFn,
  savePromotionVersionRulesServerFn,
} from '../api/promotions.api'

const STEPS = [
  '1. Identity & Type',
  '2. Schedule & Budgets',
  '3. Conditions',
  '4. Rewards',
  '5. Channels & Scope',
  '6. Stacking & Returns',
  '7. Review & Save Draft',
]

export function PromotionWizard() {
  const navigate = useNavigate()
  const store = usePromotionWizardStore()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: lookups } = useQuery({
    queryKey: ['promotion-sales-channel-lookups'],
    queryFn: () => getCustomerPricingLookupsServerFn(),
  })

  const handleCreate = async () => {
    setError(null)
    setSubmitting(true)
    try {
      const promo = await createPromotionServerFn({
        data: {
          companyId: '1',
          code: store.code.trim(),
          name: store.name.trim(),
          description: store.description || null,
          promotionType: store.promotionType,
          priority: store.priority,
          stackingGroup: store.stackingGroup || null,
          isStackable: store.isStackable,
          isExclusive: store.isExclusive,
          validFrom: new Date(store.validFrom).toISOString(),
          validTo: new Date(store.validTo).toISOString(),
          timezone: 'UTC',
          maxTotalUses: store.maxTotalUses ? Number(store.maxTotalUses) : null,
          maxUsesPerCustomer: store.maxUsesPerCustomer
            ? Number(store.maxUsesPerCustomer)
            : null,
          maxTotalDiscountBudget: store.maxTotalDiscountBudget
            ? Number(store.maxTotalDiscountBudget)
            : null,
          returnPolicy: store.returnPolicy,
          allocationType: store.allocationType,
          discountCapAmount: store.discountCapAmount
            ? Number(store.discountCapAmount)
            : null,
          applyOncePerOrder: false,
        },
      })

      const detail = await getPromotionDetailServerFn({
        data: { companyId: '1', promotionId: promo.id },
      })
      const versionId = detail.versions?.[0]?.id
      if (versionId) {
        const scopes = [
          ...store.includedSalesChannelIds.map((id) => ({
            scopeType: 'SALES_CHANNEL',
            salesChannelId: id,
            isExcluded: false,
          })),
          ...store.excludedSalesChannelIds.map((id) => ({
            scopeType: 'SALES_CHANNEL',
            salesChannelId: id,
            isExcluded: true,
          })),
        ]
        await savePromotionVersionRulesServerFn({
          data: {
            companyId: '1',
            promotionId: promo.id,
            versionId: String(versionId),
            conditionGroup: store.conditionGroup,
            rewards: store.rewards,
            channels: store.channels,
            ...(scopes.length > 0 ? { scopes } : {}),
          },
        })
      }

      store.reset()
      await navigate({ to: '/promotions/$promotionId', params: { promotionId: promo.id } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create promotion')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="max-w-5xl mx-auto">
      <CardHeader>
        <CardTitle className="text-2xl">Create Commercial Promotion</CardTitle>
        <div className="flex flex-wrap gap-2 pt-3">
          {STEPS.map((label, idx) => {
            const num = idx + 1
            return (
              <button
                key={label}
                type="button"
                onClick={() => store.setField('step', num)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium border transition ${
                  store.step === num
                    ? 'bg-primary text-primary-foreground border-primary'
                    : store.step > num
                      ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30'
                      : 'bg-muted/40 text-muted-foreground'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {error && (
          <div className="p-3 rounded-md border border-destructive/40 bg-destructive/10 text-sm text-destructive">
            {error}
          </div>
        )}

        <motion.div
          key={store.step}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-4"
        >
          {store.step === 1 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Promotion Code *</label>
                <Input
                  className="mt-1 font-mono uppercase"
                  placeholder="SUMMER20"
                  value={store.code}
                  onChange={(e) => store.setField('code', e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Promotion Name *</label>
                <Input
                  className="mt-1"
                  placeholder="Summer 20% Off Footwear"
                  value={store.name}
                  onChange={(e) => store.setField('name', e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Promotion Type</label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
                  value={store.promotionType}
                  onChange={(e) => store.setField('promotionType', e.target.value as any)}
                >
                  <option value="PERCENTAGE_DISCOUNT">Percentage Discount</option>
                  <option value="FIXED_DISCOUNT">Fixed Discount</option>
                  <option value="BUY_X_GET_Y">Buy X Get Y</option>
                  <option value="BUY_X_GET_DISCOUNT">Buy X Get Discount</option>
                  <option value="BUNDLE_DEAL">Bundle Deal</option>
                  <option value="SPEND_X_GET_DISCOUNT">Spend X Get Discount</option>
                  <option value="VOLUME_TIER_DISCOUNT">Volume Tier Discount</option>
                  <option value="FREE_GIFT">Free Physical Gift</option>
                  <option value="COUPON_BASED">Coupon-Based Offer</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Description</label>
                <Input
                  className="mt-1"
                  placeholder="Commercial terms summary..."
                  value={store.description}
                  onChange={(e) => store.setField('description', e.target.value)}
                />
              </div>
            </div>
          )}

          {store.step === 2 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Valid From</label>
                <Input
                  type="datetime-local"
                  className="mt-1"
                  value={store.validFrom}
                  onChange={(e) => store.setField('validFrom', e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Valid To</label>
                <Input
                  type="datetime-local"
                  className="mt-1"
                  value={store.validTo}
                  onChange={(e) => store.setField('validTo', e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Max Total Uses</label>
                <Input
                  type="number"
                  className="mt-1"
                  placeholder="Unlimited"
                  value={store.maxTotalUses}
                  onChange={(e) => store.setField('maxTotalUses', e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Max Uses Per Customer</label>
                <Input
                  type="number"
                  className="mt-1"
                  placeholder="Unlimited"
                  value={store.maxUsesPerCustomer}
                  onChange={(e) => store.setField('maxUsesPerCustomer', e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Max Discount Budget ($)</label>
                <Input
                  type="number"
                  step="0.01"
                  className="mt-1"
                  placeholder="Unlimited"
                  value={store.maxTotalDiscountBudget}
                  onChange={(e) => store.setField('maxTotalDiscountBudget', e.target.value)}
                />
              </div>
            </div>
          )}

          {store.step === 3 && (
            <ConditionBuilder
              value={store.conditionGroup}
              onChange={(next) => store.setField('conditionGroup', next)}
            />
          )}

          {store.step === 4 && (
            <RewardBuilder
              rewards={store.rewards}
              onChange={(next) => store.setField('rewards', next)}
            />
          )}

          {store.step === 5 && (
            <ScopeChannelSelector
              selectedChannels={store.channels}
              onToggleChannel={store.toggleChannel}
              salesChannels={lookups?.channels ?? []}
              includedSalesChannelIds={store.includedSalesChannelIds}
              excludedSalesChannelIds={store.excludedSalesChannelIds}
              onToggleIncludedSalesChannel={store.toggleIncludedSalesChannel}
              onToggleExcludedSalesChannel={store.toggleExcludedSalesChannel}
            />
          )}

          {store.step === 6 && (
            <StackingConfigForm
              priority={store.priority}
              isStackable={store.isStackable}
              isExclusive={store.isExclusive}
              stackingGroup={store.stackingGroup}
              allocationType={store.allocationType}
              discountCapAmount={store.discountCapAmount}
              returnPolicy={store.returnPolicy}
              onChange={(patch) =>
                Object.entries(patch).forEach(([k, v]) =>
                  store.setField(k as any, v as any)
                )
              }
            />
          )}

          {store.step === 7 && (
            <div className="rounded-lg border p-4 space-y-2 text-sm bg-muted/20">
              <div>Code: <strong className="font-mono">{store.code}</strong></div>
              <div>Name: <strong>{store.name}</strong></div>
              <div>Type: <strong>{store.promotionType}</strong></div>
              <div>Priority: <strong>{store.priority}</strong> • Stackable: <strong>{String(store.isStackable)}</strong></div>
              <div>Channels: <strong>{store.channels.join(', ') || 'ALL'}</strong></div>
              <div>Conditions: <strong>{store.conditionGroup.conditions.length} rule(s)</strong></div>
              <div>Rewards: <strong>{store.rewards.length} reward(s)</strong></div>
            </div>
          )}
        </motion.div>

        <div className="flex items-center justify-between pt-4 border-t">
          <Button
            type="button"
            variant="outline"
            disabled={store.step <= 1}
            onClick={() => store.setField('step', store.step - 1)}
            className="gap-1"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>

          {store.step < 7 ? (
            <Button
              type="button"
              onClick={() => store.setField('step', store.step + 1)}
              className="gap-1"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              type="button"
              disabled={submitting || !store.code.trim() || !store.name.trim()}
              onClick={handleCreate}
              className="gap-1.5"
            >
              {submitting ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
              {submitting ? 'Creating Draft...' : 'Save Promotion Draft'}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

