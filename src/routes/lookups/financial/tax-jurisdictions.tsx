import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listTaxJurisdictionsServerFn,
  createTaxJurisdictionServerFn,
} from '@/modules/finance/api/tax.server'
import { listCountriesServerFn } from '@/modules/geography/api/geography.server'

export const Route = createFileRoute('/lookups/financial/tax-jurisdictions')({
  component: TaxJurisdictionsPage,
})

interface TaxJurisdictionRecord {
  id: string
  countryId: number
  code: string
  name: string
  isActive: boolean
  country?: {
    id: number
    name: string
    iso2: string
  }
}

function TaxJurisdictionsPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<TaxJurisdictionRecord[]>([])
  const [countries, setCountries] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    countryId: 1,
    code: '',
    name: '',
    isActive: true,
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [jurisdictions, countriesList] = await Promise.all([
        listTaxJurisdictionsServerFn({}),
        listCountriesServerFn({ data: true }),
      ])

      setData(jurisdictions)
      setCountries(countriesList)
      if (countriesList.length > 0 && !formData.countryId) {
        setFormData((prev) => ({ ...prev, countryId: countriesList[0].id }))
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
      countryId: countries[0]?.id ?? 1,
      code: '',
      name: '',
      isActive: true,
    })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createTaxJurisdictionServerFn({
        data: {
          countryId: Number(formData.countryId),
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || t('lookups.pages.taxJurisdictions.errCreate'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<TaxJurisdictionRecord>[] = [
    {
      header: t('lookups.pages.taxJurisdictions.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-bold text-amber-600 dark:text-amber-400',
    },
    {
      header: t('lookups.pages.taxJurisdictions.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.taxJurisdictions.colCountry'),
      cell: (item) => item.country ? (
        <span className="font-semibold text-foreground">
          {item.country.name} ({item.country.iso2})
        </span>
      ) : (
        <span className="text-muted-foreground">
          {t('lookups.pages.taxJurisdictions.countryIdLabel', { id: item.countryId })}
        </span>
      ),
    },
    {
      header: t('lookups.pages.taxJurisdictions.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.taxJurisdictions.title')}
        description={t('lookups.pages.taxJurisdictions.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.financial') },
          { label: t('lookups.pages.taxJurisdictions.title') },
        ]}
        actionLabel={t('lookups.pages.taxJurisdictions.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.taxJurisdictions.searchPlaceholder')}
        searchFields={['code', 'name']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.taxJurisdictions.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.taxJurisdictions.dialogTitle')}
        description={t('lookups.pages.taxJurisdictions.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.taxJurisdictions.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.taxJurisdictions.countryLabel')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.countryId}
              onChange={(e) => setFormData({ ...formData, countryId: Number(e.target.value) })}
              className="flex h-9 w-full rounded-md border border-border bg-white px-3 py-1 text-xs text-foreground shadow-xs"
            >
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.iso2})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.taxJurisdictions.codeLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.taxJurisdictions.placeholderCode')}
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.taxJurisdictions.nameLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.taxJurisdictions.placeholderName')}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="tj-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-ring"
            />
            <label htmlFor="tj-active" className="text-xs text-muted-foreground">
              {t('lookups.pages.taxJurisdictions.activeLabel')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

