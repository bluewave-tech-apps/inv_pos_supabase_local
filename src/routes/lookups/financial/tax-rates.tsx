import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Percent, Search, ShieldCheck, Calendar } from 'lucide-react'
import {
  listTaxesServerFn,
  listTaxRatesServerFn,
  recordTaxRateServerFn,
  getEffectiveTaxRateServerFn,
} from '@/modules/finance/api/tax.server'

export const Route = createFileRoute('/lookups/financial/tax-rates')({
  component: TaxRatesPage,
})

interface TaxRateRecord {
  id: string
  taxId: string
  taxCode: string
  taxName: string
  rate: string
  effectiveFrom: string
  effectiveTo?: string | null
  createdAt?: string
}

function TaxRatesPage() {
  const { t } = useTranslation()
  const [taxes, setTaxes] = useState<any[]>([])
  const [data, setData] = useState<TaxRateRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Point-in-Time Effective Rate Query State
  const [lookupTaxCode, setLookupTaxCode] = useState('EG-VAT-14')
  const [lookupDate, setLookupDate] = useState(() => new Date().toISOString().split('T')[0])
  const [lookupResult, setLookupResult] = useState<any | null>(null)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  // Create Form State
  const [formData, setFormData] = useState({
    taxId: '',
    rate: '14.000000',
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [taxList, ratesList] = await Promise.all([
        listTaxesServerFn({}),
        listTaxRatesServerFn({}),
      ])

      setTaxes(taxList)
      setData(ratesList)

      if (taxList.length > 0 && !formData.taxId) {
        setFormData((prev) => ({ ...prev, taxId: taxList[0].id }))
        setLookupTaxCode(taxList[0].code)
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

  const handleLookupRate = async () => {
    setIsLookingUp(true)
    setLookupError(null)
    setLookupResult(null)
    try {
      const res = await getEffectiveTaxRateServerFn({
        data: {
          taxCode: lookupTaxCode,
          documentDate: lookupDate,
        },
      })
      setLookupResult(res)
    } catch (err: any) {
      setLookupError(err?.message || 'No effective tax rate found for specified date')
    } finally {
      setIsLookingUp(false)
    }
  }

  const handleOpenCreate = () => {
    setFormData({
      taxId: taxes[0]?.id ? String(taxes[0].id) : '',
      rate: '',
      effectiveFrom: new Date().toISOString().split('T')[0],
      effectiveTo: '',
    })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      const r = Number(formData.rate)
      if (isNaN(r) || r < 0.0 || r > 100.0) {
        throw new Error('Tax rate percentage must be between 0.0% and 100.0%')
      }

      await recordTaxRateServerFn({
        data: {
          taxId: formData.taxId,
          rate: formData.rate.trim(),
          effectiveFrom: formData.effectiveFrom,
          effectiveTo: formData.effectiveTo ? formData.effectiveTo : null,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || 'Failed to record tax rate schedule')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<TaxRateRecord>[] = [
    {
      header: t('lookups.pages.taxRates.colTax'),
      sortable: true,
      cell: (item) => (
        <div>
          <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
            {item.taxCode}
          </span>
          <div className="text-xs text-slate-800 dark:text-slate-200">{item.taxName}</div>
        </div>
      ),
    },
    {
      header: t('lookups.pages.taxRates.colRate'),
      accessorKey: 'rate',
      sortable: true,
      cell: (item) => (
        <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
          {item.rate}%
        </span>
      ),
    },
    {
      header: t('lookups.pages.taxRates.colEffectiveFrom'),
      cell: (item) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
          {item.effectiveFrom} &rarr; {item.effectiveTo || t('lookups.pages.taxRates.openEnded')}
        </span>
      ),
    },
    {
      header: t('lookups.pages.taxRates.colCreated'),
      accessorKey: 'createdAt',
      cell: (item) => (
        <span className="font-mono text-[11px] text-slate-400">
          {item.createdAt ? item.createdAt.substring(0, 10) : '—'}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.taxRates.title')}
        description={t('lookups.pages.taxRates.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.financial') },
          { label: t('lookups.pages.taxRates.title') },
        ]}
        actionLabel={t('lookups.pages.taxRates.actionLabel')}
        onAction={handleOpenCreate}
      />

      {/* Point-in-Time Simulator Widget */}
      <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 dark:bg-[#121824] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Percent className="h-4 w-4 text-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {t('lookups.pages.taxRates.simTitle')}
            </h3>
          </div>
          <span className="text-[10px] font-mono font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
            {t('lookups.pages.taxRates.simBadge')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('lookups.pages.taxRates.simSelectTax')}
            </label>
            <select
              value={lookupTaxCode}
              onChange={(e) => setLookupTaxCode(e.target.value)}
              className="flex h-8 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2 text-xs font-mono font-bold"
            >
              {taxes.map((t) => (
                <option key={t.id} value={t.code}>
                  {t.code} - {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('lookups.pages.taxRates.simDocDate')}
            </label>
            <Input
              type="date"
              value={lookupDate}
              onChange={(e) => setLookupDate(e.target.value)}
              className="h-8 font-mono text-xs bg-white dark:bg-[#161d2c]"
            />
          </div>

          <div>
            <Button
              size="sm"
              onClick={handleLookupRate}
              disabled={isLookingUp}
              className="w-full h-8 bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-xs gap-1.5 shadow-xs"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{t('lookups.pages.taxRates.simQueryBtn')}</span>
            </Button>
          </div>
        </div>

        {lookupResult && (
          <div className="flex items-center gap-3 p-3 rounded bg-white dark:bg-[#161d2c] border border-amber-500/30 text-xs">
            <span className="text-slate-500">Effective Tax Rate on {lookupResult.documentDate}:</span>
            <span className="font-mono text-base font-bold text-amber-600 dark:text-amber-400">
              {lookupResult.rate}%
            </span>
            <span className="text-slate-400 text-[11px]">
              ({lookupResult.tax.name} &bull; Jurisdiction {lookupResult.jurisdiction.code})
            </span>
          </div>
        )}

        {lookupError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200">
            {lookupError}
          </div>
        )}
      </div>

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.taxRates.searchPlaceholder')}
        searchFields={['taxCode', 'taxName', 'rate']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.taxRates.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.taxRates.dialogTitle')}
        description={t('lookups.pages.taxRates.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.taxRates.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxRates.fieldTax')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.taxId}
              onChange={(e) => setFormData({ ...formData, taxId: e.target.value })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {taxes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} - {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.taxRates.fieldRate')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="number"
              step="0.000001"
              min="0"
              max="100"
              placeholder="e.g. 14.000000"
              value={formData.rate}
              onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
              required
              className="font-mono text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.taxRates.fieldEffectiveFrom')} <span className="text-rose-500">*</span>
              </label>
              <Input
                type="date"
                value={formData.effectiveFrom}
                onChange={(e) => setFormData({ ...formData, effectiveFrom: e.target.value })}
                required
                className="font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.taxRates.fieldEffectiveTo')}
              </label>
              <Input
                type="date"
                value={formData.effectiveTo}
                onChange={(e) => setFormData({ ...formData, effectiveTo: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

