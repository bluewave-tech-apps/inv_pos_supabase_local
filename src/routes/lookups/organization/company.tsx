import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { LookupStatusBadge } from '@/components/lookups/LookupStatusBadge'
import {
  Building2,
  Lock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Globe,
  Coins,
} from 'lucide-react'
import {
  getCompanyProfileServerFn,
  upsertCompanyServerFn,
} from '@/modules/organization/api/organization.server'
import { listCountriesServerFn } from '@/modules/geography/api/geography.server'
import { listCurrenciesServerFn } from '@/modules/finance/api/currency.server'

export const Route = createFileRoute('/lookups/organization/company')({
  component: CompanyProfilePage,
})

function CompanyProfilePage() {
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [countries, setCountries] = useState<any[]>([])
  const [currencies, setCurrencies] = useState<any[]>([])

  const [formData, setFormData] = useState({
    code: 'CORP-HQ-01',
    legalName: 'Acme Global Operations S.A.E',
    commercialName: 'Acme Supply Chain & Logistics',
    taxNumber: 'EG-TAX-98234710',
    registrationNumber: 'CR-CAIRO-84920',
    countryId: 1,
    defaultCurrencyId: 1,
    email: 'operations@acmeglobal.com',
    phone: '+20 2 2795 4000',
    website: 'https://acmeglobal.com',
    isActive: true,
  })

  useEffect(() => {
    async function loadData() {
      setIsLoading(true)
      try {
        const [companyData, countriesList, currenciesList] = await Promise.all([
          getCompanyProfileServerFn({ data: 'CORP-HQ-01' }).catch(() => null),
          listCountriesServerFn({ data: true }).catch(() => []),
          listCurrenciesServerFn({ data: true }).catch(() => []),
        ])

        if (countriesList) setCountries(countriesList)
        if (currenciesList) setCurrencies(currenciesList)

        if (companyData) {
          setFormData({
            code: companyData.code,
            legalName: companyData.legalName,
            commercialName: companyData.commercialName ?? '',
            taxNumber: companyData.taxNumber ?? '',
            registrationNumber: companyData.registrationNumber ?? '',
            countryId: companyData.countryId,
            defaultCurrencyId: companyData.defaultCurrencyId,
            email: companyData.email ?? '',
            phone: companyData.phone ?? '',
            website: companyData.website ?? '',
            isActive: companyData.isActive,
          })
        }
      } catch (err: any) {
        setErrorMessage(err?.message || 'Failed to load enterprise profile')
      } finally {
        setIsLoading(false)
      }
    }
    loadData()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setErrorMessage(null)
    setSaveSuccess(false)

    try {
      await upsertCompanyServerFn({
        data: {
          code: formData.code,
          legalName: formData.legalName,
          commercialName: formData.commercialName || null,
          taxNumber: formData.taxNumber || null,
          registrationNumber: formData.registrationNumber || null,
          countryId: Number(formData.countryId),
          defaultCurrencyId: Number(formData.defaultCurrencyId),
          email: formData.email || null,
          phone: formData.phone || null,
          website: formData.website || null,
          isActive: formData.isActive,
        },
      })
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 4000)
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to update company profile')
    } finally {
      setIsSaving(false)
    }
  }

  const selectedCurrency = currencies.find((c) => c.id === formData.defaultCurrencyId)

  return (
    <div className="space-y-6 max-w-4xl">
      <LookupPageHeader
        title="Enterprise Company Profile"
        description="Single-company enterprise legal identity, primary tax registration, and locked base accounting currency."
        breadcrumbs={[
          { label: 'Lookups', href: '/lookups' },
          { label: 'Organization' },
          { label: 'Company Profile' },
        ]}
      />

      {/* Constitutional Invariant Badge */}
      <div className="flex items-center gap-3 p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs">
        <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="flex-1">
          <span className="font-semibold">Single-Company Invariant: </span>
          The system operates under a single consolidated legal identity. Multi-tenant columns (tenant_id) are strictly prohibited.
        </div>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 p-3 text-xs bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-md">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="flex items-center gap-2 p-3 text-xs bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 rounded-md">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Company profile updated successfully!</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center p-12 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin mr-2" />
          <span className="text-xs">Loading enterprise profile...</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6 bg-white dark:bg-[#121824] p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          {/* Section: Legal Identity */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Building2 className="h-4 w-4 text-amber-500" />
                Legal & Commercial Identity
              </h2>
              <LookupStatusBadge isActive={formData.isActive} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Company Code <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="text"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  required
                  className="font-mono text-xs uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Legal Registered Name <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="text"
                  value={formData.legalName}
                  onChange={(e) => setFormData({ ...formData, legalName: e.target.value })}
                  required
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Commercial Trade Name
                </label>
                <Input
                  type="text"
                  value={formData.commercialName}
                  onChange={(e) => setFormData({ ...formData, commercialName: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Country of Registration <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formData.countryId}
                  onChange={(e) => setFormData({ ...formData, countryId: Number(e.target.value) })}
                  className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
                >
                  {countries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.iso2})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section: Statutory & Currency Locks */}
          <div className="space-y-4 pt-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
              <Coins className="h-4 w-4 text-yellow-500" />
              Statutory Identifiers & Accounting Currency
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tax Identification Number (TIN/VAT)
                </label>
                <Input
                  type="text"
                  value={formData.taxNumber}
                  onChange={(e) => setFormData({ ...formData, taxNumber: e.target.value })}
                  className="font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Commercial Registry Number (CR)
                </label>
                <Input
                  type="text"
                  value={formData.registrationNumber}
                  onChange={(e) => setFormData({ ...formData, registrationNumber: e.target.value })}
                  className="font-mono text-xs"
                />
              </div>

              {/* Locked Base Currency Control */}
              <div className="sm:col-span-2 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161d2c] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-amber-500" />
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Base Accounting Currency
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-semibold">
                    LOCKED ON SETUP
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  All ledger valuations, exchange rate triangulation, and tax filings settle against this currency.
                </p>
                <div className="flex items-center gap-3 pt-1">
                  <select
                    value={formData.defaultCurrencyId}
                    onChange={(e) => setFormData({ ...formData, defaultCurrencyId: Number(e.target.value) })}
                    className="flex h-9 w-60 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121824] px-3 py-1 text-xs font-bold text-slate-900 dark:text-slate-100 shadow-xs"
                  >
                    {currencies.map((cur) => (
                      <option key={cur.id} value={cur.id}>
                        {cur.code} - {cur.name} ({cur.symbol})
                      </option>
                    ))}
                  </select>
                  {selectedCurrency && (
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      Symbol: <strong className="font-mono">{selectedCurrency.symbol}</strong> ({selectedCurrency.decimalPlaces} decimal places)
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Section: Communications & Web */}
          <div className="space-y-4 pt-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
              <Globe className="h-4 w-4 text-sky-500" />
              Corporate Contact & Communications
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Corporate Email
                </label>
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Main Phone
                </label>
                <Input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Official Website URL
                </label>
                <Input
                  type="url"
                  value={formData.website}
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  className="text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Button
              type="submit"
              disabled={isSaving}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-xs sm:text-sm px-6 shadow-sm gap-1.5"
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Save Enterprise Profile</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

