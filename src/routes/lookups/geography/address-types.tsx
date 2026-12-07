import React, { useState, useEffect, useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listAddressTypesServerFn,
  createAddressTypeServerFn,
} from '@/modules/geography/api/geography.server'

export const Route = createFileRoute('/lookups/geography/address-types')({
  component: AddressTypesPage,
})

interface AddressTypeRecord {
  id: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
}

function AddressTypesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<AddressTypeRecord[]>([])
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
      const result = await listAddressTypesServerFn({})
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
      await createAddressTypeServerFn({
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
      setFormError(err?.message || t('lookups.pages.addressTypes.errCreate'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<AddressTypeRecord>[] = useMemo(() => [
    {
      header: t('lookups.pages.addressTypes.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: t('lookups.pages.addressTypes.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.addressTypes.colDescription'),
      accessorKey: 'description',
      cell: (item) => item.description || <span className="text-muted-foreground">—</span>,
    },
    {
      header: t('lookups.pages.addressTypes.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ], [t])

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.addressTypes.title')}
        description={t('lookups.pages.addressTypes.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.geography') },
          { label: t('lookups.pages.addressTypes.title') },
        ]}
        actionLabel={t('lookups.pages.addressTypes.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.addressTypes.searchPlaceholder')}
        searchFields={['code', 'name', 'description']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.addressTypes.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.addressTypes.dialogTitle')}
        description={t('lookups.pages.addressTypes.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.addressTypes.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addressTypes.codeLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addressTypes.placeholderCode')}
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addressTypes.nameLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addressTypes.placeholderName')}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.addressTypes.descLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.addressTypes.placeholderDesc')}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="at-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-ring"
            />
            <label htmlFor="at-active" className="text-xs text-muted-foreground">
              {t('lookups.pages.addressTypes.activeLabel')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

