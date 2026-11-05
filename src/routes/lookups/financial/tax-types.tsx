import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listTaxTypesServerFn,
  createTaxTypeServerFn,
} from '@/modules/finance/api/tax.server'

export const Route = createFileRoute('/lookups/financial/tax-types')({
  component: TaxTypesPage,
})

interface TaxTypeRecord {
  id: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
}

function TaxTypesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<TaxTypeRecord[]>([])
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
      const result = await listTaxTypesServerFn({})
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
      await createTaxTypeServerFn({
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
      setFormError(err?.message || 'Failed to create tax type')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<TaxTypeRecord>[] = [
    {
      header: t('lookups.pages.taxTypes.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: t('lookups.pages.taxTypes.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.taxTypes.colDescription'),
      accessorKey: 'description',
      cell: (item) => item.description || <span className="text-slate-400">—</span>,
    },
    {
      header: t('lookups.pages.taxTypes.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.taxTypes.title')}
        description={t('lookups.pages.taxTypes.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.financial') },
          { label: t('lookups.pages.taxTypes.title') },
        ]}
        actionLabel={t('lookups.pages.taxTypes.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.taxTypes.searchPlaceholder')}
        searchFields={['code', 'name', 'description']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.taxTypes.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.taxTypes.dialogTitle')}
        description={t('lookups.pages.taxTypes.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.taxTypes.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxTypes.codeLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. EXCISE"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxTypes.nameLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Special Excise Duty"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxTypes.descLabel')}
            </label>
            <Input
              type="text"
              placeholder="Statutory law reference, taxable basis, or applicability..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="tt-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="tt-active" className="text-xs text-slate-700 dark:text-slate-300">
              {t('lookups.pages.taxTypes.activeLabel')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

