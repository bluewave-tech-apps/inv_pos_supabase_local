import React from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ConditionGroupInput } from '../schemas/condition.schema'

interface ConditionBuilderProps {
  value: ConditionGroupInput
  onChange: (next: ConditionGroupInput) => void
  readOnly?: boolean
}

export function ConditionBuilder({ value, onChange, readOnly }: ConditionBuilderProps) {
  const { t } = useTranslation('promotions')
  const addCondition = () => {
    onChange({
      ...value,
      conditions: [
        ...value.conditions,
        {
          conditionType: 'CART_SUBTOTAL',
          operator: 'GREATER_THAN_OR_EQUAL',
          numericValue: 100,
          isNegated: false,
          sortOrder: value.conditions.length,
        },
      ],
    })
  }

  const removeCondition = (index: number) => {
    onChange({
      ...value,
      conditions: value.conditions.filter((_, i) => i !== index),
    })
  }

  const updateCondition = (index: number, patch: Record<string, any>) => {
    onChange({
      ...value,
      conditions: value.conditions.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{t('conditions.matchOperator')}</span>
          <select
            disabled={readOnly}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs font-semibold"
            value={value.logicalOperator}
            onChange={(e) =>
              onChange({ ...value, logicalOperator: e.target.value as 'AND' | 'OR' })
            }
          >
            <option value="AND">{t('conditions.operatorAnd')}</option>
            <option value="OR">{t('conditions.operatorOr')}</option>
          </select>
        </div>
        {!readOnly && (
          <Button type="button" variant="outline" size="sm" onClick={addCondition} className="gap-1">
            <Plus className="h-3.5 w-3.5" />
            {t('conditions.addCondition')}
          </Button>
        )}
      </div>

      {value.conditions.length === 0 ? (
        <div className="text-xs text-muted-foreground border border-dashed rounded-md p-4 text-center">
          {t('conditions.emptyHint')}
        </div>
      ) : (
        <div className="space-y-2">
          {value.conditions.map((cond, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center rounded-md border p-2.5 bg-muted/20"
            >
              <select
                disabled={readOnly}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                value={cond.conditionType}
                onChange={(e) =>
                  updateCondition(idx, { conditionType: e.target.value })
                }
              >
                <option value="CART_SUBTOTAL">{t('conditions.subtotalRule')}</option>
                <option value="MIN_QUANTITY">{t('conditions.minQuantityRule')}</option>
                <option value="PRODUCT">{t('conditions.productIdRule')}</option>
                <option value="CATEGORY">{t('conditions.categoryIdRule')}</option>
                <option value="BRAND">{t('conditions.brandIdRule')}</option>
                <option value="CUSTOMER_GROUP">{t('conditions.customerGroupIdRule')}</option>
                <option value="CUSTOMER">{t('conditions.customerIdRule')}</option>
                <option value="PRICE_LIST">{t('conditions.priceListIdRule')}</option>
              </select>

              <select
                disabled={readOnly}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                value={cond.operator}
                onChange={(e) => updateCondition(idx, { operator: e.target.value })}
              >
                <option value="EQUALS">{t('conditions.operatorEquals')}</option>
                <option value="NOT_EQUALS">{t('conditions.operatorNotEquals')}</option>
                <option value="GREATER_THAN_OR_EQUAL">{t('conditions.operatorGte')}</option>
                <option value="LESS_THAN_OR_EQUAL">{t('conditions.operatorLte')}</option>
                <option value="IN">{t('conditions.operatorInList')}</option>
              </select>

              <Input
                disabled={readOnly}
                className="h-8 text-xs"
                placeholder={t('conditions.valuePlaceholder')}
                value={
                  cond.numericValue ??
                  cond.stringValue ??
                  cond.productId ??
                  cond.categoryId ??
                  ''
                }
                onChange={(e) => {
                  const raw = e.target.value
                  if (cond.conditionType === 'PRODUCT') updateCondition(idx, { productId: raw })
                  else if (cond.conditionType === 'CATEGORY')
                    updateCondition(idx, { categoryId: raw })
                  else if (cond.conditionType === 'BRAND') updateCondition(idx, { brandId: raw })
                  else updateCondition(idx, { numericValue: Number(raw) || 0, stringValue: raw })
                }}
              />

              <label className="flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={Boolean(cond.isNegated)}
                  onChange={(e) => updateCondition(idx, { isNegated: e.target.checked })}
                />
                {t('conditions.negateNot')}
              </label>

              {!readOnly && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeCondition(idx)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

