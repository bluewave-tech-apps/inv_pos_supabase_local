import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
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
      setFormError(err?.message || 'Failed to create tax category')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<TaxCategoryRecord>[] = [
    {
      header: 'Code',
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: 'Tax Category Name',
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: 'Description',
      accessorKey: 'description',
      cell: (item) => item.description || <span className="text-slate-400">—</span>,
    },
    {
      header: 'Status',
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title="Tax Categories"
        description="Rating categories applicable to goods and services (Standard Rated, Reduced, Zero-Rated, Tax Exempt, Out of Scope)."
        breadcrumbs={[
          { label: 'Lookups', href: '/lookups' },
          { label: 'Financial' },
          { label: 'Tax Categories' },
        ]}
        actionLabel="New Category"
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder="Search tax categories by code or name..."
        searchFields={['code', 'name', 'description']}
        onCreateNew={handleOpenCreate}
        createButtonLabel="Add Category"
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title="Create Tax Category"
        description="Define a tax applicability classification for item catalogs and transaction lines."
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Create Tax Category"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category Code <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. REVERSE_CHARGE"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Display Name <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Reverse Charge Mechanism (B2B Import)"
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
              placeholder="Rules governing application on invoice line items..."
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
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="tc-active" className="text-xs text-slate-700 dark:text-slate-300">
              Active tax category
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

