import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Loader2, Lock } from 'lucide-react'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { createUnitOfMeasureServerFn } from '../api/units.server'
import { useUnitDetail, useUpdateUnitOfMeasure } from '../hooks/useUnitsOfMeasure'

export interface UnitCategoryOption {
  id: number
  code: string
  name: string
}

interface UnitFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'edit'
  unitId?: string | null
  categories: UnitCategoryOption[]
  defaultCategoryId?: number
  onSuccess: () => void | Promise<void>
}

export const UnitFormDialog: React.FC<UnitFormDialogProps> = ({
  open,
  onOpenChange,
  mode,
  unitId = null,
  categories,
  defaultCategoryId,
  onSuccess,
}) => {
  const { t } = useTranslation()
  const updateMutation = useUpdateUnitOfMeasure()

  const { data: unitDetail, isLoading: isDetailLoading } = useUnitDetail(
    unitId,
    open && mode === 'edit'
  )

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    categoryId: defaultCategoryId || categories[0]?.id || 1,
    code: '',
    name: '',
    symbol: '',
    isBaseUnit: false,
    factorToBase: '1.0',
    decimalPlaces: 2,
    isActive: true,
  })

  useEffect(() => {
    if (!open) return
    setFormError(null)

    if (mode === 'create') {
      setFormData({
        categoryId: defaultCategoryId || (categories[0]?.id ?? 1),
        code: '',
        name: '',
        symbol: '',
        isBaseUnit: false,
        factorToBase: '1.0',
        decimalPlaces: 2,
        isActive: true,
      })
    } else if (unitDetail) {
      setFormData({
        categoryId: unitDetail.categoryId,
        code: unitDetail.code,
        name: unitDetail.name,
        symbol: unitDetail.symbol ?? '',
        isBaseUnit: unitDetail.isBaseUnit,
        factorToBase: unitDetail.factorToBase,
        decimalPlaces: unitDetail.decimalPlaces,
        isActive: unitDetail.isActive,
      })
    }
  }, [open, mode, unitDetail, defaultCategoryId, categories])

  const isStructurallyLocked = mode === 'edit' && Boolean(unitDetail?.usage.isUsed)

  const handleSubmit = async () => {
    if (mode === 'edit' && !unitDetail) return
    setIsSubmitting(true)
    setFormError(null)

    try {
      const payload = {
        categoryId: isStructurallyLocked ? unitDetail!.categoryId : Number(formData.categoryId),
        code: isStructurallyLocked ? unitDetail!.code : formData.code.trim().toUpperCase(),
        name: formData.name.trim(),
        symbol: formData.symbol.trim() ? formData.symbol.trim() : null,
        isBaseUnit: isStructurallyLocked ? unitDetail!.isBaseUnit : formData.isBaseUnit,
        factorToBase: isStructurallyLocked
          ? unitDetail!.factorToBase
          : formData.isBaseUnit
            ? '1.0'
            : formData.factorToBase.trim(),
        decimalPlaces: Number(formData.decimalPlaces),
        isActive: formData.isActive,
      }

      if (mode === 'create') {
        await createUnitOfMeasureServerFn({ data: payload })
        toast.success(t('lookups.pages.units.createSuccess', 'Unit of measure created'))
      } else {
        await updateMutation.mutateAsync({
          unitId: unitDetail!.id,
          ...payload,
        })
        toast.success(t('lookups.pages.units.updateSuccess', 'Unit of measure updated'))
      }

      onOpenChange(false)
      await Promise.resolve(onSuccess())
    } catch (err: any) {
      setFormError(
        err?.message ||
          (mode === 'edit'
            ? t('lookups.pages.units.errUpdate', 'Failed to update unit of measure')
            : t('lookups.pages.units.errCreate', 'Failed to create unit of measure'))
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <LookupFormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        mode === 'edit'
          ? t('lookups.pages.units.editDialogTitle', 'Edit Unit of Measure')
          : t('lookups.pages.units.dialogTitle', 'Create Unit of Measure')
      }
      description={
        mode === 'edit'
          ? t(
              'lookups.pages.units.editDialogDesc',
              'Update unit metadata, precision, or availability. Structural fields lock automatically once referenced.'
            )
          : t(
              'lookups.pages.units.dialogDesc',
              'Define a measurement unit. Exactly one Base Unit is enforced per category with conversion factor = 1.0.'
            )
      }
      onSubmit={handleSubmit}
      isSubmitting={isSubmitting || (mode === 'edit' && isDetailLoading)}
      submitLabel={
        mode === 'edit'
          ? t('lookups.pages.units.saveChanges', 'Save Changes')
          : t('lookups.pages.units.submitLabel', 'Create Unit')
      }
    >
      {mode === 'edit' && isDetailLoading ? (
        <div className="flex items-center justify-center py-8 text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-primary-text" />
          <span className="text-xs">{t('common.loading', 'Loading...')}</span>
        </div>
      ) : (
        <div className="space-y-3.5">
          {formError && (
            <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
              {formError}
            </div>
          )}

          {isStructurallyLocked && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px]">
              <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                {t(
                  'lookups.pages.units.usageLockedNotice',
                  'This unit is actively referenced in {{count}} ERP record(s). Category, code, base unit flag, and conversion factor are locked when editing to preserve historical accuracy.',
                  { count: unitDetail?.usage.totalReferences ?? 0 }
                )}
              </span>
            </div>
          )}

          <div>
            <label
              htmlFor="uom-category"
              className="block text-xs font-medium text-muted-foreground mb-1"
            >
              {t('lookups.pages.units.fieldCategory')} <span className="text-rose-500">*</span>
            </label>
            <select
              id="uom-category"
              disabled={isStructurallyLocked}
              value={formData.categoryId}
              onChange={(e) => setFormData({ ...formData, categoryId: Number(e.target.value) })}
              className="flex h-9 w-full rounded-md border border-border bg-white dark:bg-zinc-900 px-3 py-1 text-xs text-foreground shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="uom-code"
                className="block text-xs font-medium text-muted-foreground mb-1"
              >
                {t('lookups.pages.units.fieldCode')} <span className="text-rose-500">*</span>
              </label>
              <Input
                id="uom-code"
                type="text"
                disabled={isStructurallyLocked}
                placeholder={t('lookups.pages.units.placeholderCode')}
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                required
                className="font-mono text-xs uppercase"
              />
            </div>

            <div>
              <label
                htmlFor="uom-symbol"
                className="block text-xs font-medium text-muted-foreground mb-1"
              >
                {t('lookups.pages.units.fieldSymbol')}
              </label>
              <Input
                id="uom-symbol"
                type="text"
                placeholder={t('lookups.pages.units.placeholderSymbol')}
                value={formData.symbol}
                onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="uom-name"
              className="block text-xs font-medium text-muted-foreground mb-1"
            >
              {t('lookups.pages.units.fieldName')} <span className="text-rose-500">*</span>
            </label>
            <Input
              id="uom-name"
              type="text"
              placeholder={t('lookups.pages.units.placeholderName')}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          {/* Base Unit Designation */}
          <div className="p-3 rounded-lg border border-border bg-surface-subtle space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is-base-unit"
                disabled={isStructurallyLocked}
                checked={formData.isBaseUnit}
                onChange={(e) => {
                  const checked = e.target.checked
                  setFormData({
                    ...formData,
                    isBaseUnit: checked,
                    factorToBase: checked ? '1.0' : formData.factorToBase,
                  })
                }}
                className="rounded border-slate-300 text-amber-500 focus:ring-ring disabled:opacity-60"
              />
              <label htmlFor="is-base-unit" className="text-xs font-bold text-foreground">
                {t('lookups.pages.units.fieldBaseUnit')}
              </label>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {t('lookups.pages.units.fieldBaseUnitHelp')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="uom-factor"
                className="block text-xs font-medium text-muted-foreground mb-1"
              >
                {t('lookups.pages.units.fieldFactor')} <span className="text-rose-500">*</span>
              </label>
              <Input
                id="uom-factor"
                type="text"
                disabled={formData.isBaseUnit || isStructurallyLocked}
                placeholder={t('lookups.pages.units.placeholderFactor')}
                value={formData.isBaseUnit ? '1.0' : formData.factorToBase}
                onChange={(e) => setFormData({ ...formData, factorToBase: e.target.value })}
                required
                className="font-mono text-xs"
              />
            </div>

            <div>
              <label
                htmlFor="uom-precision"
                className="block text-xs font-medium text-muted-foreground mb-1"
              >
                {t('lookups.pages.units.fieldPrecision')}
              </label>
              <Input
                id="uom-precision"
                type="number"
                min="0"
                max="6"
                value={formData.decimalPlaces}
                onChange={(e) =>
                  setFormData({ ...formData, decimalPlaces: Number(e.target.value) })
                }
                required
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="uom-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-ring"
            />
            <label htmlFor="uom-active" className="text-xs text-muted-foreground">
              {t('lookups.pages.units.fieldActive')}
            </label>
          </div>
        </div>
      )}
    </LookupFormDialog>
  )
}
