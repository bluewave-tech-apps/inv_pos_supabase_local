import React from 'react'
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
          <span className="text-sm font-medium">Match operator:</span>
          <select
            disabled={readOnly}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs font-semibold"
            value={value.logicalOperator}
            onChange={(e) =>
              onChange({ ...value, logicalOperator: e.target.value as 'AND' | 'OR' })
            }
          >
            <option value="AND">ALL conditions (AND)</option>
            <option value="OR">ANY condition (OR)</option>
          </select>
        </div>
        {!readOnly && (
          <Button type="button" variant="outline" size="sm" onClick={addCondition} className="gap-1">
            <Plus className="h-3.5 w-3.5" />
            Add Condition
          </Button>
        )}
      </div>

      {value.conditions.length === 0 ? (
        <div className="text-xs text-muted-foreground border border-dashed rounded-md p-4 text-center">
          No conditions defined (applies to all qualifying carts inside scope/channel).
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
                <option value="CART_SUBTOTAL">Cart Subtotal</option>
                <option value="MIN_QUANTITY">Min Quantity</option>
                <option value="PRODUCT">Product ID</option>
                <option value="CATEGORY">Category ID</option>
                <option value="BRAND">Brand ID</option>
                <option value="CUSTOMER_GROUP">Customer Group ID</option>
                <option value="CUSTOMER">Customer ID</option>
                <option value="PRICE_LIST">Price List ID</option>
              </select>

              <select
                disabled={readOnly}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                value={cond.operator}
                onChange={(e) => updateCondition(idx, { operator: e.target.value })}
              >
                <option value="EQUALS">Equals</option>
                <option value="NOT_EQUALS">Not Equals</option>
                <option value="GREATER_THAN_OR_EQUAL">&gt;=</option>
                <option value="LESS_THAN_OR_EQUAL">&lt;=</option>
                <option value="IN">In List</option>
              </select>

              <Input
                disabled={readOnly}
                className="h-8 text-xs"
                placeholder="Value / ID"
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
                Negate (NOT)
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

