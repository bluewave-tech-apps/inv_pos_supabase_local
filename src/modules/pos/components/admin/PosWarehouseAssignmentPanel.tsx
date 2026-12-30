import React, { useState } from 'react'
import { Check, Plus, Star, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import type { PosTerminalDto, PosTerminalWarehouseDto } from '../../types/pos.types'

export interface WarehouseRowDraft {
  warehouseId: string
  warehouseName: string
  warehouseCode?: string | null
  isDefault: boolean
  canSell: boolean
  canReturn: boolean
  priority: number
  isActive: boolean
}

export function PosWarehouseAssignmentPanel({
  terminal,
  eligibleWarehouses,
  isSaving = false,
  errorMessage,
  onSave,
}: {
  terminal: PosTerminalDto
  eligibleWarehouses: Array<{ id: string; code: string; name: string }>
  isSaving?: boolean
  errorMessage?: string | null
  onSave: (
    rows: Array<{
      warehouseId: string
      isDefault: boolean
      canSell: boolean
      canReturn: boolean
      priority: number
      isActive: boolean
    }>
  ) => Promise<void>
}) {
  const { t } = useTranslation('pos')
  const initialDrafts: WarehouseRowDraft[] = (terminal.warehouses ?? [])
    .filter((w) => w.isActive)
    .map((w: PosTerminalWarehouseDto) => ({
      warehouseId: w.warehouseId,
      warehouseName: w.warehouseName ?? t('adminExt.warehouseAssignment.warehouseFallback', { id: w.warehouseId }),
      warehouseCode: w.warehouseCode,
      isDefault: w.isDefault,
      canSell: w.canSell,
      canReturn: w.canReturn,
      priority: w.priority,
      isActive: w.isActive,
    }))

  const [rows, setRows] = useState<WarehouseRowDraft[]>(initialDrafts)
  const [selectedAddId, setSelectedAddId] = useState('')

  const availableToAdd = eligibleWarehouses.filter(
    (ew) => !rows.some((r) => r.warehouseId === ew.id)
  )

  const handleAddWarehouse = () => {
    const wh = eligibleWarehouses.find((w) => w.id === selectedAddId)
    if (!wh) return
    setRows((prev) => [
      ...prev,
      {
        warehouseId: wh.id,
        warehouseName: wh.name,
        warehouseCode: wh.code,
        isDefault: prev.length === 0,
        canSell: true,
        canReturn: true,
        priority: prev.length + 1,
        isActive: true,
      },
    ])
    setSelectedAddId('')
  }

  const handleMakeDefault = (warehouseId: string) => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        isDefault: r.warehouseId === warehouseId,
      }))
    )
  }

  const handleRemove = (warehouseId: string) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.warehouseId !== warehouseId)
      if (next.length > 0 && !next.some((r) => r.isDefault)) {
        next[0] = { ...next[0], isDefault: true }
      }
      return next
    })
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base">{t('adminExt.warehouseAssignment.title')}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('adminExt.warehouseAssignment.terminalPolicy')}:{' '}
            <span className="font-medium">
              {t(`adminExt.terminalForm.warehousePolicies.${terminal.warehouseSelectionPolicy}.label`, {
                defaultValue: terminal.warehouseSelectionPolicy,
              })}
            </span>
            {' | '}
            {t('adminExt.warehouseAssignment.returnPolicy')}:{' '}
            <span className="font-medium">
              {t(`adminExt.terminalForm.returnPolicies.${terminal.returnWarehousePolicy}.label`, {
                defaultValue: terminal.returnWarehousePolicy,
              })}
            </span>
          </p>
        </div>
        <Button
          size="sm"
          disabled={isSaving || rows.length === 0}
          onClick={() =>
            void onSave(
              rows.map((r) => ({
                warehouseId: r.warehouseId,
                isDefault: r.isDefault,
                canSell: r.canSell,
                canReturn: r.canReturn,
                priority: Number(r.priority) || 1,
                isActive: true,
              }))
            )
          }
        >
          <Check className="me-1.5 h-4 w-4" />
          {t('adminExt.warehouseAssignment.saveRules')}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMessage && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-300">
            {errorMessage}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <select
            className="flex h-9 min-w-[240px] flex-1 rounded-md border border-input bg-background px-3 py-1 text-sm"
            value={selectedAddId}
            onChange={(e) => setSelectedAddId(e.target.value)}
          >
            <option value="">{t('adminExt.warehouseAssignment.selectPlaceholder')}</option>
            {availableToAdd.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!selectedAddId}
            onClick={handleAddWarehouse}
          >
            <Plus className="me-1 h-4 w-4" />
            {t('adminExt.warehouseAssignment.addWarehouse')}
          </Button>
        </div>

        <div className="space-y-2">
          {rows.map((row) => (
            <div
              key={row.warehouseId}
              className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border px-4 py-3"
            >
              <div className="min-w-[180px]">
                <div className="flex items-center gap-2 font-medium">
                  {row.warehouseName}
                  {row.isDefault && (
                    <Badge variant="outline" className="border-amber-500/50 text-amber-300">
                      {t('adminExt.warehouseAssignment.defaultBadge')}
                    </Badge>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">
                  {row.warehouseCode || `WH-${row.warehouseId}`}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <span>{t('adminExt.warehouseAssignment.sell')}</span>
                  <Switch
                    checked={row.canSell}
                    onCheckedChange={(v) =>
                      setRows((prev) =>
                        prev.map((r) =>
                          r.warehouseId === row.warehouseId ? { ...r, canSell: v } : r
                        )
                      )
                    }
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>{t('adminExt.warehouseAssignment.return')}</span>
                  <Switch
                    checked={row.canReturn}
                    onCheckedChange={(v) =>
                      setRows((prev) =>
                        prev.map((r) =>
                          r.warehouseId === row.warehouseId ? { ...r, canReturn: v } : r
                        )
                      )
                    }
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span>{t('adminExt.warehouseAssignment.priority')}</span>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    className="h-7 w-16 text-xs"
                    value={row.priority}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((r) =>
                          r.warehouseId === row.warehouseId
                            ? { ...r, priority: Number(e.target.value) || 1 }
                            : r
                        )
                      )
                    }
                  />
                </label>
              </div>

              <div className="flex items-center gap-1">
                {!row.isDefault && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleMakeDefault(row.warehouseId)}
                  >
                    <Star className="me-1 h-3.5 w-3.5" />
                    {t('adminExt.warehouseAssignment.setDefault')}
                  </Button>
                )}
                {rows.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-rose-400"
                    onClick={() => handleRemove(row.warehouseId)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

