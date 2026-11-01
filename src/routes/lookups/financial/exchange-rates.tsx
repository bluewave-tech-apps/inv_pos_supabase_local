import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Coins, ArrowRight, ShieldCheck, Search, Calendar } from 'lucide-react'
import {
  listCurrenciesServerFn,
  listCurrencyRatesServerFn,
  recordCurrencyRateServerFn,
  getEffectiveExchangeRateServerFn,
} from '@/modules/finance/api/currency.server'

export const Route = createFileRoute('/lookups/financial/exchange-rates')({
  component: ExchangeRatesPage,
})

interface CurrencyRateRecord {
  id: string
  fromCurrencyId: number
  fromCurrencyCode: string
  toCurrencyId: number
  toCurrencyCode: string
  rate: string
  rateType: string
  source?: string | null
  effectiveFrom: string
  effectiveTo?: string | null
  createdAt?: string
}

function ExchangeRatesPage() {
  const [currencies, setCurrencies] = useState<any[]>([])
  const [data, setData] = useState<CurrencyRateRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Point-in-Time Rate Lookup State
  const [lookupFrom, setLookupFrom] = useState('USD')
  const [lookupTo, setLookupTo] = useState('EGP')
  const [lookupDate, setLookupDate] = useState(() => new Date().toISOString().split('T')[0])
  const [lookupRateType, setLookupRateType] = useState<'SPOT' | 'CASH' | 'ACCOUNTING' | 'MANUAL'>('SPOT')
  const [lookupResult, setLookupResult] = useState<any | null>(null)
  const [isLookingUp, setIsLookingUp] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  // Create Form State
  const [formData, setFormData] = useState({
    fromCurrencyId: 1,
    toCurrencyId: 2,
    rate: '50.25',
    rateType: 'SPOT' as 'SPOT' | 'CASH' | 'ACCOUNTING' | 'MANUAL',
    source: 'Central Bank Daily Bulletin',
    effectiveFrom: new Date().toISOString().split('T')[0],
    effectiveTo: '',
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [curList, ratesList] = await Promise.all([
        listCurrenciesServerFn({ data: true }),
        listCurrencyRatesServerFn({}),
      ])

      setCurrencies(curList)
      setData(ratesList)

      if (curList.length >= 2) {
        setFormData((prev) => ({
          ...prev,
          fromCurrencyId: curList[0].id,
          toCurrencyId: curList[1].id,
        }))
        setLookupFrom(curList[0].code)
        setLookupTo(curList[1].code)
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
      const res = await getEffectiveExchangeRateServerFn({
        data: {
          fromCurrencyCode: lookupFrom,
          toCurrencyCode: lookupTo,
          documentDate: lookupDate,
          rateType: lookupRateType,
        },
      })
      setLookupResult(res)
    } catch (err: any) {
      setLookupError(err?.message || 'No effective exchange rate found for specified date and rate type')
    } finally {
      setIsLookingUp(false)
    }
  }

  const handleOpenCreate = () => {
    setFormData({
      fromCurrencyId: currencies[0]?.id ?? 1,
      toCurrencyId: currencies[1]?.id ?? 2,
      rate: '',
      rateType: 'SPOT',
      source: 'Central Bank Daily Fix',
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
      if (formData.fromCurrencyId === formData.toCurrencyId) {
        throw new Error('From currency and To currency must be distinct')
      }
      const numRate = Number(formData.rate)
      if (isNaN(numRate) || numRate <= 0) {
        throw new Error('Rate must be a strictly positive numeric factor')
      }

      await recordCurrencyRateServerFn({
        data: {
          fromCurrencyId: Number(formData.fromCurrencyId),
          toCurrencyId: Number(formData.toCurrencyId),
          rate: formData.rate.trim(),
          rateType: formData.rateType,
          source: formData.source ? formData.source.trim() : null,
          effectiveFrom: formData.effectiveFrom,
          effectiveTo: formData.effectiveTo ? formData.effectiveTo : null,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || 'Failed to record currency rate')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<CurrencyRateRecord>[] = [
    {
      header: 'Currency Pair',
      sortable: true,
      cell: (item) => (
        <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
          <span className="text-amber-600 dark:text-amber-400">{item.fromCurrencyCode}</span>
          <ArrowRight className="h-3 w-3 text-slate-400" />
          <span className="text-sky-600 dark:text-sky-400">{item.toCurrencyCode}</span>
        </span>
      ),
    },
    {
      header: 'Exchange Rate',
      accessorKey: 'rate',
      sortable: true,
      cell: (item) => (
        <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
          {item.rate}
        </span>
      ),
    },
    {
      header: 'Rate Type',
      accessorKey: 'rateType',
      sortable: true,
      cell: (item) => (
        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
          {item.rateType}
        </span>
      ),
    },
    {
      header: 'Effective Period',
      cell: (item) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
          {item.effectiveFrom} &rarr; {item.effectiveTo || 'Open-Ended'}
        </span>
      ),
    },
    {
      header: 'Source / Author',
      accessorKey: 'source',
      cell: (item) => item.source || <span className="text-slate-400">—</span>,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title="Historical Currency Exchange Rates"
        description="Date-effective exchange schedules with PostgreSQL GiST exclusion constraints guaranteeing zero overlapping intervals."
        breadcrumbs={[
          { label: 'Lookups', href: '/lookups' },
          { label: 'Financial' },
          { label: 'Exchange Rates' },
        ]}
        actionLabel="New Exchange Rate"
        onAction={handleOpenCreate}
      />

      {/* Point-in-Time Rate Lookup Simulator */}
      <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 dark:bg-[#121824] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Point-in-Time Historical Rate Simulator
            </h3>
          </div>
          <span className="text-[10px] font-mono font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
            GiST TEMPORAL EXCLUSION
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              From Currency
            </label>
            <select
              value={lookupFrom}
              onChange={(e) => setLookupFrom(e.target.value)}
              className="flex h-8 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2 text-xs font-mono font-bold"
            >
              {currencies.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} ({c.name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              To Currency
            </label>
            <select
              value={lookupTo}
              onChange={(e) => setLookupTo(e.target.value)}
              className="flex h-8 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2 text-xs font-mono font-bold"
            >
              {currencies.map((c) => (
                <option key={c.id} value={c.code}>
                  {c.code} ({c.name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Document Posting Date
            </label>
            <Input
              type="date"
              value={lookupDate}
              onChange={(e) => setLookupDate(e.target.value)}
              className="h-8 font-mono text-xs bg-white dark:bg-[#161d2c]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Rate Type
            </label>
            <select
              value={lookupRateType}
              onChange={(e) => setLookupRateType(e.target.value as any)}
              className="flex h-8 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2 text-xs"
            >
              <option value="SPOT">SPOT (Spot Market)</option>
              <option value="CASH">CASH (Physical Notes)</option>
              <option value="ACCOUNTING">ACCOUNTING (Bookkeeping)</option>
              <option value="MANUAL">MANUAL (Custom Override)</option>
            </select>
          </div>

          <div>
            <Button
              size="sm"
              onClick={handleLookupRate}
              disabled={isLookingUp}
              className="w-full h-8 bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-xs gap-1.5 shadow-xs"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Query Rate</span>
            </Button>
          </div>
        </div>

        {lookupResult && (
          <div className="flex items-center gap-3 p-3 rounded bg-white dark:bg-[#161d2c] border border-amber-500/30 text-xs">
            <span className="text-slate-500">Effective Rate for {lookupResult.documentDate}:</span>
            <span className="font-mono text-base font-bold text-amber-600 dark:text-amber-400">
              1 {lookupResult.fromCurrency.code} = {lookupResult.rate} {lookupResult.toCurrency.code}
            </span>
            <span className="text-slate-400 text-[11px]">
              (Valid {lookupResult.effectiveFrom} &rarr; {lookupResult.effectiveTo || 'Active'})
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
        searchPlaceholder="Search exchange rates by currency pair or source..."
        searchFields={['fromCurrencyCode', 'toCurrencyCode', 'source', 'rateType']}
        onCreateNew={handleOpenCreate}
        createButtonLabel="Add Rate"
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title="Record Currency Exchange Rate"
        description="Establish an effective-dated exchange rate bracket. Overlapping date intervals for the same currency pair are strictly rejected by PostgreSQL btree_gist."
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Record Rate"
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
                From Currency <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.fromCurrencyId}
                onChange={(e) => setFormData({ ...formData, fromCurrencyId: Number(e.target.value) })}
                className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
              >
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                To Currency <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.toCurrencyId}
                onChange={(e) => setFormData({ ...formData, toCurrencyId: Number(e.target.value) })}
                className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
              >
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.name})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Exchange Rate <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. 50.250000000000"
                value={formData.rate}
                onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
                required
                className="font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Rate Type <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.rateType}
                onChange={(e) => setFormData({ ...formData, rateType: e.target.value as any })}
                className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
              >
                <option value="SPOT">SPOT (Spot Market)</option>
                <option value="CASH">CASH (Physical Notes)</option>
                <option value="ACCOUNTING">ACCOUNTING (Bookkeeping)</option>
                <option value="MANUAL">MANUAL (Custom Override)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Effective From <span className="text-rose-500">*</span>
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
                Effective To (Optional)
              </label>
              <Input
                type="date"
                value={formData.effectiveTo}
                onChange={(e) => setFormData({ ...formData, effectiveTo: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Source / Quotation Reference
            </label>
            <Input
              type="text"
              placeholder="e.g. Central Bank Official Fixing"
              value={formData.source}
              onChange={(e) => setFormData({ ...formData, source: e.target.value })}
              className="text-xs"
            />
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

