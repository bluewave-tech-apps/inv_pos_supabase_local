import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listTaxCategoriesServerFn,
  createTaxCategoryServerFn,
} from '@/modules/finance/api/tax.server'

export const Route = createFileRoute('/lookups/financial/tax-categories')({
  component: TaxCategoriesPage,
})

interface TaxCategoryRecord {
  id: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
}

function TaxCategoriesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<TaxCategoryRecord[]>([])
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
      const result = await listTaxCategoriesServerFn({})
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
      await createTaxCategoryServerFn({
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
      setFormError(err?.message || t('lookups.pages.taxCategories.errCreate'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<TaxCategoryRecord>[] = [
    {
      header: t('lookups.pages.taxCategories.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: t('lookups.pages.taxCategories.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.taxCategories.colDescription'),
      accessorKey: 'description',
      cell: (item) => item.description || <span className="text-muted-foreground">—</span>,
    },
    {
      header: t('lookups.pages.taxCategories.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.taxCategories.title')}
        description={t('lookups.pages.taxCategories.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.financial') },
          { label: t('lookups.pages.taxCategories.title') },
        ]}
        actionLabel={t('lookups.pages.taxCategories.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.taxCategories.searchPlaceholder')}
        searchFields={['code', 'name', 'description']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.taxCategories.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.taxCategories.dialogTitle')}
        description={t('lookups.pages.taxCategories.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.taxCategories.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.taxCategories.codeLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.taxCategories.placeholderCode')}
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.taxCategories.nameLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.taxCategories.placeholderName')}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.taxCategories.descLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.taxCategories.placeholderDesc')}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="tc-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-ring"
            />
            <label htmlFor="tc-active" className="text-xs text-muted-foreground">
              {t('lookups.pages.taxCategories.activeLabel')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

