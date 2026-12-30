import React from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { RewardInput } from '../schemas/reward.schema'

interface RewardBuilderProps {
  rewards: RewardInput[]
  onChange: (next: RewardInput[]) => void
  readOnly?: boolean
}

export function RewardBuilder({ rewards, onChange, readOnly }: RewardBuilderProps) {
  const { t } = useTranslation('promotions')
  const addReward = () => {
    onChange([
      ...rewards,
      {
        rewardType: 'PERCENTAGE',
        targetType: 'ENTIRE_CART',
        discountPercent: 10,
        sortOrder: rewards.length,
      },
    ])
  }

  const updateAt = (index: number, patch: Partial<RewardInput>) => {
    onChange(rewards.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  }

  const removeAt = (index: number) => {
    onChange(rewards.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{t('rewards.sectionTitle')}</span>
        {!readOnly && (
          <Button type="button" variant="outline" size="sm" onClick={addReward} className="gap-1">
            <Plus className="h-3.5 w-3.5" />
            {t('rewards.addReward')}
          </Button>
        )}
      </div>

      {rewards.map((reward, idx) => (
        <div key={idx} className="rounded-lg border p-3 space-y-3 bg-muted/20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('rewards.rewardType')}</label>
              <select
                disabled={readOnly}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
                value={reward.rewardType}
                onChange={(e) => updateAt(idx, { rewardType: e.target.value as any })}
              >
                <option value="PERCENTAGE">{t('rewards.percentageDiscount')}</option>
                <option value="FIXED_AMOUNT">{t('rewards.fixedDiscount')}</option>
                <option value="FIXED_UNIT_PRICE">{t('rewards.typeFixedUnitPrice')}</option>
                <option value="BUY_X_GET_Y_FREE">{t('rewards.bogoFreeItem')}</option>
                <option value="BUY_X_GET_PERCENT_OFF">{t('rewards.typeBuyXGetPercentOff')}</option>
                <option value="VOLUME_TIER">{t('rewards.typeVolumeTier')}</option>
                <option value="FREE_GIFT_ITEM">{t('rewards.typeFreeGiftItem')}</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">{t('rewards.targetScope')}</label>
              <select
                disabled={readOnly}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
                value={reward.targetType}
                onChange={(e) => updateAt(idx, { targetType: e.target.value as any })}
              >
                <option value="ENTIRE_CART">{t('rewards.scopeEntireCart')}</option>
                <option value="MATCHING_CONDITION_ITEMS">{t('rewards.scopeMatchingItems')}</option>
                <option value="SPECIFIC_PRODUCTS">{t('rewards.scopeSpecificProducts')}</option>
                <option value="SPECIFIC_CATEGORIES">{t('rewards.scopeSpecificCategories')}</option>
                <option value="SPECIFIC_BRANDS">{t('rewards.scopeSpecificBrands')}</option>
                <option value="CHEAPEST_ITEM">{t('rewards.scopeCheapestItem')}</option>
                <option value="MOST_EXPENSIVE_ITEM">{t('rewards.scopeMostExpensiveItem')}</option>
              </select>
            </div>

            {(reward.rewardType === 'PERCENTAGE' ||
              reward.rewardType === 'BUY_X_GET_PERCENT_OFF') && (
              <div>
                <label className="text-xs font-medium text-muted-foreground">{t('rewards.discountPercentLabel')}</label>
                <Input
                  type="number"
                  step="0.01"
                  disabled={readOnly}
                  className="mt-1"
                  value={reward.discountPercent ?? ''}
                  onChange={(e) =>
                    updateAt(idx, { discountPercent: Number(e.target.value) })
                  }
                />
              </div>
            )}

            {reward.rewardType === 'FIXED_AMOUNT' && (
              <div>
                <label className="text-xs font-medium text-muted-foreground">{t('rewards.amountLabel')}</label>
                <Input
                  type="number"
                  step="0.01"
                  disabled={readOnly}
                  className="mt-1"
                  value={reward.discountAmount ?? ''}
                  onChange={(e) =>
                    updateAt(idx, { discountAmount: Number(e.target.value) })
                  }
                />
              </div>
            )}

            {(reward.rewardType === 'BUY_X_GET_Y_FREE' ||
              reward.rewardType === 'BUY_X_GET_PERCENT_OFF') && (
              <>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">{t('rewards.buyQtyLabel')}</label>
                  <Input
                    type="number"
                    disabled={readOnly}
                    className="mt-1"
                    value={reward.buyQuantity ?? 2}
                    onChange={(e) => updateAt(idx, { buyQuantity: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">{t('rewards.getQtyLabel')}</label>
                  <Input
                    type="number"
                    disabled={readOnly}
                    className="mt-1"
                    value={reward.getQuantity ?? 1}
                    onChange={(e) => updateAt(idx, { getQuantity: Number(e.target.value) })}
                  />
                </div>
              </>
            )}

            {reward.rewardType === 'FREE_GIFT_ITEM' && (
              <>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    {t('rewards.giftInventoryItemIdLabel')}
                  </label>
                  <Input
                    disabled={readOnly}
                    className="mt-1"
                    value={reward.giftInventoryItemId ?? ''}
                    onChange={(e) =>
                      updateAt(idx, { giftInventoryItemId: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">{t('rewards.giftQtyLabel')}</label>
                  <Input
                    type="number"
                    disabled={readOnly}
                    className="mt-1"
                    value={reward.giftQuantity ?? 1}
                    onChange={(e) => updateAt(idx, { giftQuantity: Number(e.target.value) })}
                  />
                </div>
              </>
            )}
          </div>

          {!readOnly && rewards.length > 1 && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive gap-1"
                onClick={() => removeAt(idx)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t('rewards.removeReward')}
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

