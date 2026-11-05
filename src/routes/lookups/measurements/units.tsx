import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Scale, Calculator, ArrowRight, Star, RefreshCw } from 'lucide-react'
import {
  listUnitCategoriesServerFn,
  listUnitsServerFn,
  createUnitOfMeasureServerFn,
  convertQuantityServerFn,
} from '@/modules/units/api/units.server'

export const Route = createFileRoute('/lookups/measurements/units')({
  component: UnitsOfMeasurePage,
})

interface UnitRecord {
  id: string
  categoryId: number
  categoryName: string
  code: string
  name: string
  symbol: string | null
  isBaseUnit: boolean
  factorToBase: string
  decimalPlaces: number
  isActive: boolean
  createdAt?: string
}

function UnitsOfMeasurePage() {
  const { t } = useTranslation()
  const [categories, setCategories] = useState<any[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | undefined>(undefined)
  const [data, setData] = useState<UnitRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Interactive Conversion Calculator State
  const [calcSourceUnitId, setCalcSourceUnitId] = useState<string>('')
  const [calcTargetUnitId, setCalcTargetUnitId] = useState<string>('')
  const [calcQuantity, setCalcQuantity] = useState<string>('10')
  const [calcResult, setCalcResult] = useState<string | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)
  const [calcError, setCalcError] = useState<string | null>(null)

  // Create Form State
  const [formData, setFormData] = useState({
    categoryId: 1,
    code: '',
    name: '',
    symbol: '',
    isBaseUnit: false,
    factorToBase: '1.0',
    decimalPlaces: 2,
    isActive: true,
  })

  const loadData = async (catId?: number) => {
    setIsLoading(true)
    try {
      const [cats, unitsList] = await Promise.all([
        listUnitCategoriesServerFn({ data: true }),
        listUnitsServerFn({ data: catId }),
      ])

      setCategories(cats)
      setData(unitsList)

      if (unitsList.length >= 2) {
        setCalcSourceUnitId(unitsList[0].id)
        setCalcTargetUnitId(unitsList[1].id)
      }
    } catch (err: any) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCategoryFilter = async (catId?: number) => {
    setSelectedCategoryId(catId)
    setIsLoading(true)
    try {
      const unitsList = await listUnitsServerFn({ data: catId })
      setData(unitsList)
      if (unitsList.length >= 2) {
        setCalcSourceUnitId(unitsList[0].id)
        setCalcTargetUnitId(unitsList[1].id)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleRunConversion = async () => {
    if (!calcSourceUnitId || !calcTargetUnitId || !calcQuantity) return
    setIsCalculating(true)
    setCalcError(null)
    setCalcResult(null)
    try {
      const res = await convertQuantityServerFn({
        data: {
          sourceUnitId: calcSourceUnitId,
          targetUnitId: calcTargetUnitId,
          quantity: calcQuantity,
        },
      })
      setCalcResult(res.convertedQuantity)
    } catch (err: any) {
      setCalcError(err?.message || 'Conversion calculation failed')
    } finally {
      setIsCalculating(false)
    }
  }

  const handleOpenCreate = () => {
    setFormData({
      categoryId: selectedCategoryId || (categories[0]?.id ?? 1),
      code: '',
      name: '',
      symbol: '',
      isBaseUnit: false,
      factorToBase: '1.0',
      decimalPlaces: 2,
      isActive: true,
    })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createUnitOfMeasureServerFn({
        data: {
          categoryId: Number(formData.categoryId),
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          symbol: formData.symbol ? formData.symbol.trim() : null,
          isBaseUnit: formData.isBaseUnit,
          factorToBase: formData.isBaseUnit ? '1.0' : formData.factorToBase.trim(),
          decimalPlaces: Number(formData.decimalPlaces),
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData(selectedCategoryId)
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create unit of measure')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<UnitRecord>[] = [
    {
      header: t('lookups.pages.units.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-bold text-amber-600 dark:text-amber-400',
    },
    {
      header: t('lookups.pages.units.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.units.colSymbol'),
      accessorKey: 'symbol',
      cell: (item) => item.symbol ? (
        <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
          {item.symbol}
        </span>
      ) : (
        <span className="text-slate-400">—</span>
      ),
    },
    {
      header: t('lookups.pages.units.colCategory'),
      accessorKey: 'categoryName',
      sortable: true,
    },
    {
      header: t('lookups.pages.units.colFactor'),
      cell: (item) => item.isBaseUnit ? (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
          <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
          {t('lookups.pages.units.baseUnitBadge')}
        </span>
      ) : (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
          x {item.factorToBase}
        </span>
      ),
    },
    {
      header: t('lookups.pages.units.colPrecision'),
      accessorKey: 'decimalPlaces',
      cell: (item) => (
        <span className="font-mono text-xs text-slate-500">
          {item.decimalPlaces} {t('lookups.pages.units.decimals')}
        </span>
      ),
    },
    {
      header: t('lookups.pages.units.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.units.title')}
        description={t('lookups.pages.units.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.measurements') },
          { label: t('lookups.pages.units.title') },
        ]}
        actionLabel={t('lookups.pages.units.actionLabel')}
        onAction={handleOpenCreate}
      />

      {/* High-Precision Conversion Calculator Widget */}
      <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 dark:bg-[#121824] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {t('lookups.pages.units.calcTitle')}
            </h3>
          </div>
          <span className="text-[10px] font-mono font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
            {t('lookups.pages.units.calcPrecision')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('lookups.pages.units.calcQuantity')}
            </label>
            <Input
              type="number"
              step="any"
              value={calcQuantity}
              onChange={(e) => setCalcQuantity(e.target.value)}
              className="h-8 font-mono text-xs bg-white dark:bg-[#161d2c]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('lookups.pages.units.calcSource')}
            </label>
            <select
              value={calcSourceUnitId}
              onChange={(e) => setCalcSourceUnitId(e.target.value)}
              className="flex h-8 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2 text-xs"
            >
              {data.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.code}) &bull; {u.categoryName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('lookups.pages.units.calcTarget')}
            </label>
            <select
              value={calcTargetUnitId}
              onChange={(e) => setCalcTargetUnitId(e.target.value)}
              className="flex h-8 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2 text-xs"
            >
              {data.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.code}) &bull; {u.categoryName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Button
              size="sm"
              onClick={handleRunConversion}
              disabled={isCalculating}
              className="w-full h-8 bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-xs gap-1.5 shadow-xs"
            >
              {isCalculating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
              <span>{t('lookups.pages.units.calcBtn')}</span>
            </Button>
          </div>
        </div>

        {calcResult && (
          <div className="flex items-center gap-2 p-2.5 rounded bg-white dark:bg-[#161d2c] border border-amber-500/30 text-xs">
            <span className="text-slate-500">{t('lookups.pages.units.calculatedValue')}:</span>
            <span className="font-mono text-base font-bold text-amber-600 dark:text-amber-400">
              {calcResult}
            </span>
          </div>
        )}

        {calcError && (
          <div className="p-2 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200">
            {calcError}
          </div>
        )}
      </div>

      {/* Category Segmented Filter */}
      <div className="flex items-center gap-2 bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t('lookups.pages.units.filterDimension')}:
        </label>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => handleCategoryFilter(undefined)}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              selectedCategoryId === undefined
                ? 'bg-amber-500 text-slate-950 font-semibold shadow-xs'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t('lookups.pages.units.allDimensions')}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => handleCategoryFilter(c.id)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                selectedCategoryId === c.id
                  ? 'bg-amber-500 text-slate-950 font-semibold shadow-xs'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.units.searchPlaceholder')}
        searchFields={['code', 'name', 'symbol', 'categoryName']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.units.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.units.dialogTitle')}
        description={t('lookups.pages.units.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.units.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.units.fieldCategory')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.categoryId}
              onChange={(e) => setFormData({ ...formData, categoryId: Number(e.target.value) })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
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
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.units.fieldCode')} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. KG / LTR / PCS"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                required
                className="font-mono text-xs uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.units.fieldSymbol')}
              </label>
              <Input
                type="text"
                placeholder="e.g. kg / L / pcs"
                value={formData.symbol}
                onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.units.fieldName')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Kilogram / Liter / Box of 24"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          {/* Base Unit Designation */}
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161d2c] space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is-base-unit"
                checked={formData.isBaseUnit}
                onChange={(e) => {
                  const checked = e.target.checked
                  setFormData({
                    ...formData,
                    isBaseUnit: checked,
                    factorToBase: checked ? '1.0' : formData.factorToBase,
                  })
                }}
                className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
              />
              <label htmlFor="is-base-unit" className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {t('lookups.pages.units.fieldBaseUnit')}
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              {t('lookups.pages.units.fieldBaseUnitHelp')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.units.fieldFactor')} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                disabled={formData.isBaseUnit}
                placeholder="e.g. 0.001 (for Gram -> KG)"
                value={formData.isBaseUnit ? '1.0' : formData.factorToBase}
                onChange={(e) => setFormData({ ...formData, factorToBase: e.target.value })}
                required
                className="font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.units.fieldPrecision')}
              </label>
              <Input
                type="number"
                min="0"
                max="6"
                value={formData.decimalPlaces}
                onChange={(e) => setFormData({ ...formData, decimalPlaces: Number(e.target.value) })}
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
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="uom-active" className="text-xs text-slate-700 dark:text-slate-300">
              {t('lookups.pages.units.fieldActive')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

