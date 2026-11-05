import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Coins, Lock, Star } from 'lucide-react'
import {
  listCurrenciesServerFn,
  createCurrencyServerFn,
} from '@/modules/finance/api/currency.server'
import { getCompanyProfileServerFn } from '@/modules/organization/api/organization.server'

export const Route = createFileRoute('/lookups/financial/currencies')({
  component: CurrenciesPage,
})

interface CurrencyRecord {
  id: number
  code: string
  name: string
  symbol: string | null
  decimalPlaces: number
  isActive: boolean
}

function CurrenciesPage() {
  const { t } = useTranslation()
  const [data, setData] = useState<CurrencyRecord[]>([])
  const [baseCurrencyId, setBaseCurrencyId] = useState<number>(1)
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    symbol: '',
    decimalPlaces: 2,
    isActive: true,
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [currencies, company] = await Promise.all([
        listCurrenciesServerFn({ data: true }),
        getCompanyProfileServerFn({ data: 'CORP-HQ-01' }).catch(() => null),
      ])

      setData(currencies)
      if (company?.defaultCurrencyId) {
        setBaseCurrencyId(company.defaultCurrencyId)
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
    setFormData({ code: '', name: '', symbol: '', decimalPlaces: 2, isActive: true })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      const code = formData.code.trim().toUpperCase()
      if (!/^[A-Z]{3}$/.test(code)) {
        throw new Error('Currency code must be exactly 3 uppercase letters (ISO 4217)')
      }

      await createCurrencyServerFn({
        data: {
          code,
          name: formData.name.trim(),
          symbol: formData.symbol ? formData.symbol.trim() : null,
          decimalPlaces: Number(formData.decimalPlaces),
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create currency')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<CurrencyRecord>[] = [
    {
      header: t('lookups.pages.currencies.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-bold text-amber-600 dark:text-amber-400',
    },
    {
      header: t('lookups.pages.currencies.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.currencies.colSymbol'),
      accessorKey: 'symbol',
      cell: (item) => item.symbol ? (
        <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
          {item.symbol}
        </span>
      ) : (
        <span className="text-slate-400">—</span>
      ),
    },
    {
      header: t('lookups.pages.currencies.colBaseCurrency'),
      cell: (item) => item.id === baseCurrencyId ? (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
          <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
          {t('lookups.pages.currencies.baseAccountingCurrency')}
        </span>
      ) : (
        <span className="text-xs text-slate-500">{t('lookups.pages.currencies.foreignCurrency')}</span>
      ),
    },
    {
      header: t('lookups.pages.currencies.colDecimals'),
      accessorKey: 'decimalPlaces',
      cell: (item) => (
        <span className="font-mono text-xs text-slate-500">
          {item.decimalPlaces}
        </span>
      ),
    },
    {
      header: t('lookups.pages.currencies.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.currencies.title')}
        description={t('lookups.pages.currencies.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.financial') },
          { label: t('lookups.pages.currencies.title') },
        ]}
        actionLabel={t('lookups.pages.currencies.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.currencies.searchPlaceholder')}
        searchFields={['code', 'name', 'symbol']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.currencies.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.currencies.dialogTitle')}
        description={t('lookups.pages.currencies.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.currencies.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.currencies.codeLabel')} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                maxLength={3}
                placeholder="e.g. USD / EUR / SAR"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                required
                className="font-mono text-xs uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.currencies.symbolLabel')}
              </label>
              <Input
                type="text"
                placeholder="e.g. $ / € / ﷼"
                value={formData.symbol}
                onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.currencies.nameLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. United States Dollar"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.currencies.decimalsLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="number"
              min="0"
              max="6"
              value={formData.decimalPlaces}
              onChange={(e) => setFormData({ ...formData, decimalPlaces: Number(e.target.value) })}
              required
              className="font-mono text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="cur-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="cur-active" className="text-xs text-slate-700 dark:text-slate-300">
              {t('lookups.pages.currencies.activeLabel')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

