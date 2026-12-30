import React from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation('promotions')
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label className="text-xs font-medium text-muted-foreground">
          {t('stacking.priorityLabel')}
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
        <label className="text-xs font-medium text-muted-foreground">{t('stacking.stackingGroupLabel')}</label>
        <Input
          disabled={readOnly}
          className="mt-1"
          placeholder={t('stacking.stackingGroupPlaceholder')}
          value={stackingGroup}
          onChange={(e) => onChange({ stackingGroup: e.target.value })}
        />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">{t('stacking.allocationMethodLabel')}</label>
        <select
          disabled={readOnly}
          className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
          value={allocationType}
          onChange={(e) => onChange({ allocationType: e.target.value })}
        >
          <option value="PROPORTIONAL_INVOICE">{t('allocationMethods.PROPORTIONAL_INVOICE')}</option>
          <option value="PER_LINE">{t('allocationMethods.PER_LINE')}</option>
          <option value="HIGHEST_PRICE_ITEM">{t('allocationMethods.HIGHEST_PRICE_ITEM')}</option>
          <option value="LOWEST_PRICE_ITEM">{t('allocationMethods.LOWEST_PRICE_ITEM')}</option>
        </select>
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">{t('stacking.discountCapLabel')}</label>
        <Input
          type="number"
          step="0.01"
          disabled={readOnly}
          className="mt-1"
          placeholder={t('stacking.discountCapPlaceholder')}
          value={discountCapAmount}
          onChange={(e) => onChange({ discountCapAmount: e.target.value })}
        />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">{t('stacking.returnPolicyLabel')}</label>
        <select
          disabled={readOnly}
          className="w-full h-9 rounded-md border border-input bg-background px-2 text-sm mt-1"
          value={returnPolicy}
          onChange={(e) => onChange({ returnPolicy: e.target.value })}
        >
          <option value="RECALCULATE_ELIGIBILITY">{t('returnPolicies.RECALCULATE_ELIGIBILITY')}</option>
          <option value="RETURN_ALL">{t('returnPolicies.RETURN_ALL')}</option>
          <option value="KEEP_GIFT">{t('returnPolicies.KEEP_GIFT')}</option>
          <option value="DEDUCT_GIFT_VALUE">{t('returnPolicies.DEDUCT_GIFT_VALUE')}</option>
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
          {t('stacking.stackableCheckbox')}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={readOnly}
            checked={isExclusive}
            onChange={(e) => onChange({ isExclusive: e.target.checked })}
          />
          {t('stacking.exclusiveCheckbox')}
        </label>
      </div>
    </div>
  )
}

