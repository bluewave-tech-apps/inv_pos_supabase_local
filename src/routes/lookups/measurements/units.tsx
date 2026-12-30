import { useState, useEffect, useCallback } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Calculator, ArrowRight, Star, RefreshCw, Eye, Edit2 } from 'lucide-react'
import {
  listUnitCategoriesServerFn,
  listUnitsServerFn,
  convertQuantityServerFn,
} from '@/modules/units/api/units.server'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { UnitDetailsDialog } from '@/modules/units/components/UnitDetailsDialog'
import { UnitFormDialog } from '@/modules/units/components/UnitFormDialog'
import { unitKeys } from '@/modules/units/hooks/useUnitsOfMeasure'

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
  const queryClient = useQueryClient()
  const { hasPermission } = useAuthorization()
  const canEdit = hasPermission('system.settings.view')

  const [categories, setCategories] = useState<any[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | undefined>(undefined)
  const [data, setData] = useState<UnitRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [viewingUnitId, setViewingUnitId] = useState<string | null>(null)
  const [isViewOpen, setIsViewOpen] = useState(false)
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create')
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)

  // Interactive Conversion Calculator State
  const [calcSourceUnitId, setCalcSourceUnitId] = useState<string>('')
  const [calcTargetUnitId, setCalcTargetUnitId] = useState<string>('')
  const [calcQuantity, setCalcQuantity] = useState<string>('10')
  const [calcResult, setCalcResult] = useState<string | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)
  const [calcError, setCalcError] = useState<string | null>(null)

  const loadData = useCallback(async (catId?: number) => {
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
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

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
    if (!canEdit) return
    setFormMode('create')
    setEditingUnitId(null)
    setIsFormOpen(true)
  }

  const handleOpenView = (unit: UnitRecord) => {
    setViewingUnitId(unit.id)
    setIsViewOpen(true)
  }

  const handleOpenEdit = (unitId: string) => {
    if (!canEdit) return
    setFormMode('edit')
    setEditingUnitId(unitId)
    setIsFormOpen(true)
  }

  const handleFormSuccess = async () => {
    await Promise.all([
      loadData(selectedCategoryId),
      queryClient.invalidateQueries({ queryKey: unitKeys.all }),
    ])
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
        <span className="text-muted-foreground">—</span>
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
        <span className="font-mono text-xs text-muted-foreground">
          x {item.factorToBase}
        </span>
      ),
    },
    {
      header: t('lookups.pages.units.colPrecision'),
      accessorKey: 'decimalPlaces',
      cell: (item) => (
        <span className="font-mono text-xs text-muted-foreground">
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
        actionLabel={canEdit ? t('lookups.pages.units.actionLabel') : undefined}
        onAction={canEdit ? handleOpenCreate : undefined}
      />

      {/* High-Precision Conversion Calculator Widget */}
      <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              {t('lookups.pages.units.calcTitle')}
            </h3>
          </div>
          <span className="text-[10px] font-mono font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
            {t('lookups.pages.units.calcPrecision')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label
              htmlFor="calc-quantity"
              className="block text-[11px] font-medium text-muted-foreground mb-1"
            >
              {t('lookups.pages.units.calcQuantity')}
            </label>
            <Input
              id="calc-quantity"
              type="number"
              step="any"
              value={calcQuantity}
              onChange={(e) => setCalcQuantity(e.target.value)}
              className="h-8 font-mono text-xs bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="calc-source-unit"
              className="block text-[11px] font-medium text-muted-foreground mb-1"
            >
              {t('lookups.pages.units.calcSource')}
            </label>
            <select
              id="calc-source-unit"
              value={calcSourceUnitId}
              onChange={(e) => setCalcSourceUnitId(e.target.value)}
              className="flex h-8 w-full rounded border border-border bg-white px-2 text-xs"
            >
              {data.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.code}) &bull; {u.categoryName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="calc-target-unit"
              className="block text-[11px] font-medium text-muted-foreground mb-1"
            >
              {t('lookups.pages.units.calcTarget')}
            </label>
            <select
              id="calc-target-unit"
              value={calcTargetUnitId}
              onChange={(e) => setCalcTargetUnitId(e.target.value)}
              className="flex h-8 w-full rounded border border-border bg-white px-2 text-xs"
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
              className="w-full h-8 bg-primary hover:bg-primary-hover text-primary-foreground font-medium text-xs gap-1.5 shadow-xs"
            >
              {isCalculating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
              <span>{t('lookups.pages.units.calcBtn')}</span>
            </Button>
          </div>
        </div>

        {calcResult && (
          <div className="flex items-center gap-2 p-2.5 rounded bg-white border border-amber-500/30 text-xs">
            <span className="text-muted-foreground">{t('lookups.pages.units.calculatedValue')}:</span>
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
      <div className="flex items-center gap-2 bg-card p-3 rounded-lg border border-border shadow-xs">
        <span className="text-xs font-semibold text-muted-foreground">
          {t('lookups.pages.units.filterDimension')}:
        </span>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => handleCategoryFilter(undefined)}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
              selectedCategoryId === undefined
                ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:bg-secondary/80'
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
                  ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                  : 'text-muted-foreground hover:bg-secondary/80'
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
        onCreateNew={canEdit ? handleOpenCreate : undefined}
        createButtonLabel={t('lookups.pages.units.createButton')}
        renderRowActions={(item) => (
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleOpenView(item)}
              title={t('lookups.pages.units.viewTooltip', 'View Unit Details')}
              className="h-7 w-7 text-muted-foreground hover:text-blue-600 dark:hover:text-blue-400 hover:bg-secondary/80"
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={!canEdit}
              onClick={() => handleOpenEdit(item.id)}
              title={
                canEdit
                  ? t('lookups.pages.units.editTooltip', 'Edit Unit')
                  : t('lookups.pages.units.requiresEditPerm', 'Requires settings permission to edit')
              }
              className="h-7 w-7 text-muted-foreground hover:text-primary-text hover:bg-secondary/80 disabled:opacity-40"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </Button>
          </>
        )}
      />

      <UnitDetailsDialog
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        unitId={viewingUnitId}
        canEdit={canEdit}
        onOpenEdit={(unit) => handleOpenEdit(unit.id)}
      />

      <UnitFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        mode={formMode}
        unitId={editingUnitId}
        categories={categories}
        defaultCategoryId={selectedCategoryId}
        onSuccess={handleFormSuccess}
      />
    </div>
  )
}

