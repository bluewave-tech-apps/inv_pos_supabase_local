import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listWarehouseTypesServerFn,
  createWarehouseTypeServerFn,
} from '@/modules/warehouse/api/warehouse.server'

export const Route = createFileRoute('/lookups/warehouse/types')({
  component: WarehouseTypesPage,
})

interface WarehouseTypeRecord {
  id: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
}

function WarehouseTypesPage() {
  const [data, setData] = useState<WarehouseTypeRecord[]>([])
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
      const result = await listWarehouseTypesServerFn({})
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
      await createWarehouseTypeServerFn({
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
      setFormError(err?.message || 'Failed to create warehouse type')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<WarehouseTypeRecord>[] = [
    {
      header: 'Code',
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: 'Warehouse Type Name',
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
        title="Warehouse Types"
        description="Operational classifications for physical facilities (e.g. Distribution Center, Retail Stockroom, Cold Storage)."
        breadcrumbs={[
          { label: 'Lookups', href: '/lookups' },
          { label: 'Warehouse' },
          { label: 'Warehouse Types' },
        ]}
        actionLabel="New Warehouse Type"
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder="Search warehouse types by code or name..."
        searchFields={['code', 'name', 'description']}
        onCreateNew={handleOpenCreate}
        createButtonLabel="Add Warehouse Type"
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title="Create Warehouse Type"
        description="Define a new functional warehouse classification."
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Create Warehouse Type"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Type Code <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. COLD_STORAGE"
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
              placeholder="e.g. Temperature-Controlled Cold Storage"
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
              placeholder="Operational characteristics or restrictions..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="wt-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="wt-active" className="text-xs text-slate-700 dark:text-slate-300">
              Active warehouse type
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

