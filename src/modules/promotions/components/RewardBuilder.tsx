import React from 'react'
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
        <span className="text-sm font-medium">Promotion Rewards</span>
        {!readOnly && (
          <Button type="button" variant="outline" size="sm" onClick={addReward} className="gap-1">
            <Plus className="h-3.5 w-3.5" />
            Add Reward
          </Button>
        )}
      </div>

      {rewards.map((reward, idx) => (
        <div key={idx} className="rounded-lg border p-3 space-y-3 bg-muted/20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Reward Type</label>
              <select
                disabled={readOnly}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
                value={reward.rewardType}
                onChange={(e) => updateAt(idx, { rewardType: e.target.value as any })}
              >
                <option value="PERCENTAGE">Percentage Discount (%)</option>
                <option value="FIXED_AMOUNT">Fixed Amount Discount ($)</option>
                <option value="FIXED_UNIT_PRICE">Fixed Promotional Unit Price</option>
                <option value="BUY_X_GET_Y_FREE">Buy X Get Y Free</option>
                <option value="BUY_X_GET_PERCENT_OFF">Buy X Get % Off</option>
                <option value="VOLUME_TIER">Volume Tier</option>
                <option value="FREE_GIFT_ITEM">Free Physical Gift Item</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Target Scope</label>
              <select
                disabled={readOnly}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
                value={reward.targetType}
                onChange={(e) => updateAt(idx, { targetType: e.target.value as any })}
              >
                <option value="ENTIRE_CART">Entire Cart</option>
                <option value="MATCHING_CONDITION_ITEMS">Matching Condition Items</option>
                <option value="SPECIFIC_PRODUCTS">Specific Product</option>
                <option value="SPECIFIC_CATEGORIES">Specific Category</option>
                <option value="SPECIFIC_BRANDS">Specific Brand</option>
                <option value="CHEAPEST_ITEM">Cheapest Item</option>
                <option value="MOST_EXPENSIVE_ITEM">Most Expensive Item</option>
              </select>
            </div>

            {(reward.rewardType === 'PERCENTAGE' ||
              reward.rewardType === 'BUY_X_GET_PERCENT_OFF') && (
              <div>
                <label className="text-xs font-medium text-muted-foreground">Discount %</label>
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
                <label className="text-xs font-medium text-muted-foreground">Amount ($)</label>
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
                  <label className="text-xs font-medium text-muted-foreground">Buy Qty</label>
                  <Input
                    type="number"
                    disabled={readOnly}
                    className="mt-1"
                    value={reward.buyQuantity ?? 2}
                    onChange={(e) => updateAt(idx, { buyQuantity: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Get Qty</label>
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
                    Gift Inventory Item ID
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
                  <label className="text-xs font-medium text-muted-foreground">Gift Qty</label>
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
                Remove Reward
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

