import React, { useState, useEffect, useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listUnitCategoriesServerFn,
  createUnitCategoryServerFn,
} from '@/modules/units/api/units.server'

export const Route = createFileRoute('/lookups/measurements/categories')({
  component: UnitCategoriesPage,
})

interface UnitCategoryRecord {
  id: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
  units?: any[]
}

function UnitCategoriesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<UnitCategoryRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    isActive: true,
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const result = await listUnitCategoriesServerFn({ data: true })
      setData(result)
    } catch (err: any) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleOpenCreate = () => {
    setFormData({ code: '', name: '', description: '', isActive: true })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createUnitCategoryServerFn({
        data: {
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          description: formData.description ? formData.description.trim() : null,
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create unit category')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<UnitCategoryRecord>[] = useMemo(() => [
    {
      header: t('lookups.pages.unitCategories.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-bold text-amber-600 dark:text-amber-400',
    },
    {
      header: t('lookups.pages.unitCategories.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: 'Units Count',
      cell: (item) => (
        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
          {item.units ? item.units.length : 0} units
        </span>
      ),
    },
    {
      header: t('lookups.pages.unitCategories.colDescription'),
      accessorKey: 'description',
      cell: (item) => item.description || <span className="text-slate-400">—</span>,
    },
    {
      header: t('lookups.pages.unitCategories.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ], [t])

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.unitCategories.title')}
        description={t('lookups.pages.unitCategories.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.measurements') },
          { label: t('lookups.pages.unitCategories.title') },
        ]}
        actionLabel={t('lookups.pages.unitCategories.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.unitCategories.searchPlaceholder')}
        searchFields={['code', 'name', 'description']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.unitCategories.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.unitCategories.dialogTitle')}
        description={t('lookups.pages.unitCategories.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.unitCategories.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Dimension Code <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. TIME_DURATION"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category Name <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Time & Duration"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <Input
              type="text"
              placeholder="e.g. Standard temporal intervals for shift durations and batch aging"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="uc-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="uc-active" className="text-xs text-slate-700 dark:text-slate-300">
              Active measurement dimension
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

