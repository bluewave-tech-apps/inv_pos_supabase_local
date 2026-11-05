import React, { useState, useEffect, useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { MapPin, ListTree, Table as TableIcon } from 'lucide-react'
import {
  listCountriesServerFn,
  getRegionTreeServerFn,
  createRegionServerFn,
} from '@/modules/geography/api/geography.server'

export const Route = createFileRoute('/lookups/geography/regions')({
  component: RegionsPage,
})

interface RegionRecord {
  id: string
  countryId: number
  countryName?: string
  parentRegionId?: string | null
  parentRegionName?: string | null
  code: string
  name: string
  regionType: string
  isActive: boolean
}

function RegionsPage() {
  const { t } = useTranslation()
  const [countries, setCountries] = useState<any[]>([])
  const [selectedCountryId, setSelectedCountryId] = useState<number>(1)
  const [treeData, setTreeData] = useState<any[]>([])
  const [flatData, setFlatData] = useState<RegionRecord[]>([])
  const [viewMode, setViewMode] = useState<'table' | 'tree'>('table')
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    countryId: 1,
    parentRegionId: '',
    code: '',
    name: '',
    regionType: 'Governorate',
    isActive: true,
  })

  // Flattens tree node hierarchy into table rows with parent info
  const flattenRegions = (nodes: any[], parentName: string | null = null): RegionRecord[] => {
    let result: RegionRecord[] = []
    for (const node of nodes) {
      result.push({
        id: node.id,
        countryId: node.countryId,
        parentRegionId: node.parentRegionId,
        parentRegionName: parentName,
        code: node.code,
        name: node.name,
        regionType: node.regionType,
        isActive: node.isActive,
      })
      if (node.children && node.children.length > 0) {
        result = result.concat(flattenRegions(node.children, node.name))
      }
    }
    return result
  }

  const loadData = async (cId?: number) => {
    setIsLoading(true)
    try {
      const countriesList = await listCountriesServerFn({ data: true })
      setCountries(countriesList)

      const targetCId = cId || (countriesList.length > 0 ? countriesList[0].id : 1)
      setSelectedCountryId(targetCId)

      const tree = await getRegionTreeServerFn({ data: targetCId })
      setTreeData(tree)
      setFlatData(flattenRegions(tree))
    } catch (err: any) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCountryFilterChange = async (cId: number) => {
    setSelectedCountryId(cId)
    setIsLoading(true)
    try {
      const tree = await getRegionTreeServerFn({ data: cId })
      setTreeData(tree)
      setFlatData(flattenRegions(tree))
    } catch (err) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleOpenCreate = () => {
    setFormData({
      countryId: selectedCountryId,
      parentRegionId: '',
      code: '',
      name: '',
      regionType: 'Governorate',
      isActive: true,
    })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createRegionServerFn({
        data: {
          countryId: Number(formData.countryId),
          parentRegionId: formData.parentRegionId ? formData.parentRegionId : null,
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          regionType: formData.regionType.trim(),
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData(formData.countryId)
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create region')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<RegionRecord>[] = useMemo(() => [
    {
      header: t('lookups.pages.regions.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-bold text-amber-600 dark:text-amber-400',
    },
    {
      header: t('lookups.pages.regions.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: 'Type',
      accessorKey: 'regionType',
      sortable: true,
    },
    {
      header: t('lookups.pages.regions.colParent'),
      accessorKey: 'parentRegionName',
      cell: (item) => item.parentRegionName ? (
        <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
          <MapPin className="h-3 w-3 text-amber-500" />
          {item.parentRegionName}
        </span>
      ) : (
        <span className="text-slate-400 italic">None (Top-Level)</span>
      ),
    },
    {
      header: t('lookups.pages.regions.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ], [t])

  const renderTreeNodes = (nodes: any[], depth = 0) => {
    return (
      <div className="space-y-1">
        {nodes.map((node) => (
          <div key={node.id} className="space-y-1">
            <div
              className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-[#161d2c] transition-colors"
              style={{ marginLeft: `${depth * 24}px` }}
            >
              <div className="flex items-center gap-2.5">
                <MapPin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                  {node.code}
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {node.name}
                </span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                  {node.regionType}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                ID: {node.id}
              </span>
            </div>
            {node.children && node.children.length > 0 && renderTreeNodes(node.children, depth + 1)}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.regions.title')}
        description={t('lookups.pages.regions.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.geography') },
          { label: t('lookups.pages.regions.title') },
        ]}
        actionLabel={t('lookups.pages.regions.actionLabel')}
        onAction={handleOpenCreate}
      >
        <div className="flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-[#161d2c] text-xs">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
              viewMode === 'table'
                ? 'bg-white dark:bg-[#20293a] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <TableIcon className="h-3.5 w-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('tree')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
              viewMode === 'tree'
                ? 'bg-white dark:bg-[#20293a] text-amber-600 dark:text-amber-400 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <ListTree className="h-3.5 w-3.5" />
            Hierarchy Tree
          </button>
        </div>
      </LookupPageHeader>

      {/* Country Selector Filter */}
      <div className="flex items-center gap-3 bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t('lookups.pages.regions.countryLabel')}:
        </label>
        <select
          value={selectedCountryId}
          onChange={(e) => handleCountryFilterChange(Number(e.target.value))}
          className="flex h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs min-w-56"
        >
          {countries.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.iso2})
            </option>
          ))}
        </select>
        <span className="text-[11px] text-slate-400 italic">
          (Regions enforce same-country parent validation with zero circular loops)
        </span>
      </div>

      {viewMode === 'table' ? (
        <LookupDataTable
          columns={columns}
          data={flatData}
          isLoading={isLoading}
          searchPlaceholder={t('lookups.pages.regions.searchPlaceholder')}
          searchFields={['code', 'name', 'regionType']}
          onCreateNew={handleOpenCreate}
          createButtonLabel={t('lookups.pages.regions.createButton')}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1420] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
            <ListTree className="h-4 w-4 text-amber-500" />
            Administrative Hierarchy Tree
          </h3>
          {treeData.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No regional divisions defined for this country</p>
          ) : (
            renderTreeNodes(treeData)
          )}
        </div>
      )}

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.regions.dialogTitle')}
        description={t('lookups.pages.regions.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.regions.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.regions.countryLabel')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.countryId}
              onChange={(e) => setFormData({ ...formData, countryId: Number(e.target.value), parentRegionId: '' })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.iso2})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.regions.parentLabel')}
            </label>
            <select
              value={formData.parentRegionId}
              onChange={(e) => setFormData({ ...formData, parentRegionId: e.target.value })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              <option value="">None (Top-Level Province / Governorate)</option>
              {flatData.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.regions.codeLabel')} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. EG-C"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                required
                className="font-mono text-xs uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Region Type <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. Governorate / State"
                value={formData.regionType}
                onChange={(e) => setFormData({ ...formData, regionType: e.target.value })}
                required
                className="text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.regions.nameLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Cairo"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="region-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="region-active" className="text-xs text-slate-700 dark:text-slate-300">
              {t('lookups.pages.regions.activeLabel')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

