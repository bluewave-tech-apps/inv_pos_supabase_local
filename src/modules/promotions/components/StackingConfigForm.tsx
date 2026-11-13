import React from 'react'
import { Input } from '@/components/ui/input'
import type { PromotionDiscountAllocationType, PromotionReturnPolicy } from '../types/promotions.types'

interface StackingConfigFormProps {
  priority: number
  isStackable: boolean
  isExclusive: boolean
  stackingGroup: string
  allocationType: PromotionDiscountAllocationType
  discountCapAmount: string
  returnPolicy: PromotionReturnPolicy
  onChange: (patch: Record<string, any>) => void
  readOnly?: boolean
}

export function StackingConfigForm({
  priority,
  isStackable,
  isExclusive,
  stackingGroup,
  allocationType,
  discountCapAmount,
  returnPolicy,
  onChange,
  readOnly,
}: StackingConfigFormProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label className="text-xs font-medium text-muted-foreground">
          Priority (lower = evaluates earlier)
        </label>
        <Input
          type="number"
          disabled={readOnly}
          className="mt-1"
          value={priority}
          onChange={(e) => onChange({ priority: Number(e.target.value) || 100 })}
        />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">Stacking Group</label>
        <Input
          disabled={readOnly}
          className="mt-1"
          placeholder="e.g. SEASONAL, LOYALTY"
          value={stackingGroup}
          onChange={(e) => onChange({ stackingGroup: e.target.value })}
        />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">Allocation Method</label>
        <select
          disabled={readOnly}
          className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
          value={allocationType}
          onChange={(e) => onChange({ allocationType: e.target.value })}
        >
          <option value="PROPORTIONAL_INVOICE">Proportional Across Eligible Lines</option>
          <option value="PER_LINE">Per Matching Line</option>
          <option value="HIGHEST_PRICE_ITEM">Highest Price Item</option>
          <option value="LOWEST_PRICE_ITEM">Lowest Price Item</option>
        </select>
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">Discount Cap Amount ($)</label>
        <Input
          type="number"
          step="0.01"
          disabled={readOnly}
          className="mt-1"
          placeholder="Optional max discount cap"
          value={discountCapAmount}
          onChange={(e) => onChange({ discountCapAmount: e.target.value })}
        />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">Return Clawback Policy</label>
        <select
          disabled={readOnly}
          className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
          value={returnPolicy}
          onChange={(e) => onChange({ returnPolicy: e.target.value })}
        >
          <option value="RECALCULATE_ELIGIBILITY">Recalculate Eligibility</option>
          <option value="RETURN_ALL">Prorate / Return All</option>
          <option value="KEEP_GIFT">Keep Gift</option>
          <option value="DEDUCT_GIFT_VALUE">Deduct Gift Value</option>
        </select>
      </div>
      <div className="flex items-center gap-6 pt-5">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={readOnly}
            checked={isStackable}
            onChange={(e) => onChange({ isStackable: e.target.checked })}
          />
          Stackable with other promos
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={readOnly}
            checked={isExclusive}
            onChange={(e) => onChange({ isExclusive: e.target.checked })}
          />
          Exclusive (stops further promos)
        </label>
      </div>
    </div>
  )
}

