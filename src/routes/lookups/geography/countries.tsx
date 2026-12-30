import React, { useState, useEffect, useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listCountriesServerFn,
  createCountryServerFn,
} from '@/modules/geography/api/geography.server'

export const Route = createFileRoute('/lookups/geography/countries')({
  component: CountriesPage,
})

interface CountryRecord {
  id: number
  iso2: string
  iso3: string
  name: string
  phoneCode?: string | null
  isActive: boolean
}

function CountriesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<CountryRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    iso2: '',
    iso3: '',
    name: '',
    phoneCode: '',
    isActive: true,
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const result = await listCountriesServerFn({})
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
    setFormData({ iso2: '', iso3: '', name: '', phoneCode: '', isActive: true })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      const iso2 = formData.iso2.trim().toUpperCase()
      const iso3 = formData.iso3.trim().toUpperCase()

      if (!/^[A-Z]{2}$/.test(iso2)) {
        throw new Error(t('lookups.pages.countries.errIso2'))
      }
      if (!/^[A-Z]{3}$/.test(iso3)) {
        throw new Error(t('lookups.pages.countries.errIso3'))
      }

      await createCountryServerFn({
        data: {
          iso2,
          iso3,
          name: formData.name.trim(),
          phoneCode: formData.phoneCode ? formData.phoneCode.trim() : null,
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || t('lookups.pages.countries.errCreate'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<CountryRecord>[] = useMemo(() => [
    {
      header: t('lookups.pages.countries.colIso2'),
      accessorKey: 'iso2',
      sortable: true,
      className: 'font-mono font-bold text-amber-600 dark:text-amber-400',
    },
    {
      header: t('lookups.pages.countries.colIso3'),
      accessorKey: 'iso3',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: t('lookups.pages.countries.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.countries.colPhone'),
      accessorKey: 'phoneCode',
      sortable: true,
      cell: (item) => item.phoneCode ? (
        <span className="font-mono text-xs text-muted-foreground">
          {item.phoneCode}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
    },
    {
      header: t('lookups.pages.countries.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ], [t])

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.countries.title')}
        description={t('lookups.pages.countries.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.geography') },
          { label: t('lookups.pages.countries.title') },
        ]}
        actionLabel={t('lookups.pages.countries.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.countries.searchPlaceholder')}
        searchFields={['name', 'iso2', 'iso3', 'phoneCode']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.countries.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.countries.dialogTitle')}
        description={t('lookups.pages.countries.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.countries.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('lookups.pages.countries.iso2Label')} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                maxLength={2}
                placeholder={t('lookups.pages.countries.placeholderCode2')}
                value={formData.iso2}
                onChange={(e) => setFormData({ ...formData, iso2: e.target.value.toUpperCase() })}
                required
                className="font-mono text-xs uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('lookups.pages.countries.iso3Label')} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                maxLength={3}
                placeholder={t('lookups.pages.countries.placeholderCode3')}
                value={formData.iso3}
                onChange={(e) => setFormData({ ...formData, iso3: e.target.value.toUpperCase() })}
                required
                className="font-mono text-xs uppercase"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.countries.nameLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.countries.placeholderName')}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.countries.phoneLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.countries.placeholderPhone')}
              value={formData.phoneCode}
              onChange={(e) => setFormData({ ...formData, phoneCode: e.target.value })}
              className="font-mono text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="c-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-ring"
            />
            <label htmlFor="c-active" className="text-xs text-muted-foreground">
              {t('lookups.pages.countries.activeLabel')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

