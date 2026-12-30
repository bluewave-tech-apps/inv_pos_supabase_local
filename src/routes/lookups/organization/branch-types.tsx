import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listBranchTypesServerFn,
  createBranchTypeServerFn,
} from '@/modules/organization/api/organization.server'

export const Route = createFileRoute('/lookups/organization/branch-types')({
  component: BranchTypesPage,
})

interface BranchTypeRecord {
  id: number
  code: string
  name: string
  isActive: boolean
  createdAt?: string
}

function BranchTypesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<BranchTypeRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    isActive: true,
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const result = await listBranchTypesServerFn({})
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
    setFormData({ code: '', name: '', isActive: true })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createBranchTypeServerFn({
        data: {
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || t('lookups.pages.branchTypes.errCreate'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<BranchTypeRecord>[] = [
    {
      header: t('lookups.pages.branchTypes.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: t('lookups.pages.branchTypes.colClassification'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.branchTypes.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.branchTypes.title')}
        description={t('lookups.pages.branchTypes.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.organization') },
          { label: t('lookups.pages.branchTypes.title') },
        ]}
        actionLabel={t('lookups.pages.branchTypes.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.branchTypes.searchPlaceholder')}
        searchFields={['code', 'name']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.branchTypes.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.branchTypes.dialogTitle')}
        description={t('lookups.pages.branchTypes.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.branchTypes.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            {t('lookups.pages.branchTypes.codeLabel')} <span className="text-rose-500">*</span>
          </label>
          <Input
            type="text"
            placeholder={t('lookups.pages.branchTypes.placeholderCode')}
            value={formData.code}
            onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
            required
            className="font-mono text-xs uppercase"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            {t('lookups.pages.branchTypes.nameLabel')} <span className="text-rose-500">*</span>
          </label>
          <Input
            type="text"
            placeholder={t('lookups.pages.branchTypes.placeholderName')}
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            className="text-xs"
          />
        </div>

        <div className="flex items-center gap-2 pt-2">
          <input
            type="checkbox"
            id="bt-active"
            checked={formData.isActive}
            onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
            className="rounded border-slate-300 text-amber-500 focus:ring-ring"
          />
          <label htmlFor="bt-active" className="text-xs text-muted-foreground">
            {t('lookups.pages.branchTypes.activeLabel')}
          </label>
        </div>
      </LookupFormDialog>
    </div>
  )
}

