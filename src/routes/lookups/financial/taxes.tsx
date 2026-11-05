import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listTaxesServerFn,
  listTaxJurisdictionsServerFn,
  listTaxTypesServerFn,
  listTaxCategoriesServerFn,
  createTaxServerFn,
} from '@/modules/finance/api/tax.server'

export const Route = createFileRoute('/lookups/financial/taxes')({
  component: TaxesPage,
})

interface TaxRecord {
  id: string
  jurisdictionId: string
  jurisdictionName: string
  taxTypeId: number
  taxTypeName: string
  taxCategoryId: number
  taxCategoryName: string
  code: string
  name: string
  isCompound: boolean
  isActive: boolean
}

function TaxesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<TaxRecord[]>([])
  const [jurisdictions, setJurisdictions] = useState<any[]>([])
  const [taxTypes, setTaxTypes] = useState<any[]>([])
  const [taxCategories, setTaxCategories] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    jurisdictionId: '',
    taxTypeId: 1,
    taxCategoryId: 1,
    code: '',
    name: '',
    isCompound: false,
    isActive: true,
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [taxList, jList, ttList, tcList] = await Promise.all([
        listTaxesServerFn({}),
        listTaxJurisdictionsServerFn({}),
        listTaxTypesServerFn({ data: true }),
        listTaxCategoriesServerFn({ data: true }),
      ])

      setData(taxList)
      setJurisdictions(jList)
      setTaxTypes(ttList)
      setTaxCategories(tcList)

      if (jList.length > 0 && !formData.jurisdictionId) {
        setFormData((prev) => ({
          ...prev,
          jurisdictionId: jList[0].id,
          taxTypeId: ttList[0]?.id ?? 1,
          taxCategoryId: tcList[0]?.id ?? 1,
        }))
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

  const handleOpenCreate = () => {
    setFormData({
      jurisdictionId: jurisdictions[0]?.id ? String(jurisdictions[0].id) : '',
      taxTypeId: taxTypes[0]?.id ?? 1,
      taxCategoryId: taxCategories[0]?.id ?? 1,
      code: '',
      name: '',
      isCompound: false,
      isActive: true,
    })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createTaxServerFn({
        data: {
          jurisdictionId: formData.jurisdictionId,
          taxTypeId: Number(formData.taxTypeId),
          taxCategoryId: Number(formData.taxCategoryId),
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          isCompound: formData.isCompound,
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create statutory tax')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<TaxRecord>[] = [
    {
      header: t('lookups.pages.taxes.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-bold text-amber-600 dark:text-amber-400',
    },
    {
      header: t('lookups.pages.taxes.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.taxes.colJurisdiction'),
      accessorKey: 'jurisdictionName',
      sortable: true,
    },
    {
      header: t('lookups.pages.taxes.colType'),
      accessorKey: 'taxTypeName',
      sortable: true,
      cell: (item) => (
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {item.taxTypeName}
        </span>
      ),
    },
    {
      header: t('lookups.pages.taxes.colCategory'),
      accessorKey: 'taxCategoryName',
      sortable: true,
    },
    {
      header: t('lookups.pages.taxes.colCompounding'),
      cell: (item) => item.isCompound ? (
        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/15 text-purple-700 dark:text-purple-400 border border-purple-500/30">
          {t('lookups.pages.taxes.compoundBadge')}
        </span>
      ) : (
        <span className="text-slate-400 text-xs">{t('lookups.pages.taxes.simpleBadge')}</span>
      ),
    },
    {
      header: t('lookups.pages.taxes.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.taxes.title')}
        description={t('lookups.pages.taxes.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.financial') },
          { label: t('lookups.pages.taxes.title') },
        ]}
        actionLabel={t('lookups.pages.taxes.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.taxes.searchPlaceholder')}
        searchFields={['code', 'name', 'jurisdictionName', 'taxTypeName', 'taxCategoryName']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.taxes.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.taxes.dialogTitle')}
        description={t('lookups.pages.taxes.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.taxes.submitLabel')}
        maxWidth="lg"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxes.fieldJurisdiction')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.jurisdictionId}
              onChange={(e) => setFormData({ ...formData, jurisdictionId: e.target.value })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {jurisdictions.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} ({j.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxes.fieldType')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.taxTypeId}
              onChange={(e) => setFormData({ ...formData, taxTypeId: Number(e.target.value) })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {taxTypes.map((tt) => (
                <option key={tt.id} value={tt.id}>
                  {tt.name} ({tt.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxes.fieldCategory')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.taxCategoryId}
              onChange={(e) => setFormData({ ...formData, taxCategoryId: Number(e.target.value) })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {taxCategories.map((tc) => (
                <option key={tc.id} value={tc.id}>
                  {tc.name} ({tc.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxes.fieldCode')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. VAT_STANDARD"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxes.fieldName')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Value Added Tax (Standard 14%)"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="tax-compound"
              checked={formData.isCompound}
              onChange={(e) => setFormData({ ...formData, isCompound: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="tax-compound" className="text-xs text-slate-700 dark:text-slate-300">
              {t('lookups.pages.taxes.fieldCompound')}
            </label>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="tax-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="tax-active" className="text-xs text-slate-700 dark:text-slate-300">
              {t('lookups.pages.taxes.fieldActive')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

