import React, { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Building2,
  Briefcase,
  Star,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Globe,
  Coins,
  ShieldCheck,
  Plus,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  createCompanyWithActivitiesServerFn,
  listBusinessActivitiesServerFn,
} from '@/modules/organization/api/organization.server'
import { listCountriesServerFn } from '@/modules/geography/api/geography.server'
import { listCurrenciesServerFn } from '@/modules/finance/api/currency.server'

interface CreateCompanyDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: (newCompany: any) => void
}

export function CreateCompanyDialog({ open, onOpenChange, onSuccess }: CreateCompanyDialogProps) {
  const [code, setCode] = useState('')
  const [legalName, setLegalName] = useState('')
  const [commercialName, setCommercialName] = useState('')
  const [taxNumber, setTaxNumber] = useState('')
  const [registrationNumber, setRegistrationNumber] = useState('')
  const [countryId, setCountryId] = useState<number | ''>('')
  const [defaultCurrencyId, setDefaultCurrencyId] = useState<number | ''>('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [website, setWebsite] = useState('')
  const [isActive, setIsActive] = useState(true)

  const [selectedActivityIds, setSelectedActivityIds] = useState<number[]>([])
  const [primaryActivityId, setPrimaryActivityId] = useState<number | null>(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // 1. Fetch countries lookup
  const { data: countries = [], isLoading: isCountriesLoading } = useQuery({
    queryKey: ['admin', 'lookup-countries'],
    queryFn: async () => {
      const res = await listCountriesServerFn({ data: true })
      return (res as any[]) || []
    },
    enabled: open,
  })

  // 2. Fetch currencies lookup
  const { data: currencies = [], isLoading: isCurrenciesLoading } = useQuery({
    queryKey: ['admin', 'lookup-currencies'],
    queryFn: async () => {
      const res = await listCurrenciesServerFn({ data: true })
      return (res as any[]) || []
    },
    enabled: open,
  })

  // 3. Fetch business activities from business_activities model
  const { data: businessActivities = [], isLoading: isActivitiesLoading } = useQuery({
    queryKey: ['admin', 'lookup-business-activities'],
    queryFn: async () => {
      const res = await listBusinessActivitiesServerFn({ data: true })
      return (res as any[]) || []
    },
    enabled: open,
  })

  // Set default country & currency when loaded
  useEffect(() => {
    if (countries.length > 0 && countryId === '') {
      setCountryId(countries[0].id)
    }
  }, [countries, countryId])

  useEffect(() => {
    if (currencies.length > 0 && defaultCurrencyId === '') {
      setDefaultCurrencyId(currencies[0].id)
    }
  }, [currencies, defaultCurrencyId])

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      setFormError(null)
    }
  }, [open])

  const handleToggleActivity = (actId: number) => {
    if (selectedActivityIds.includes(actId)) {
      const next = selectedActivityIds.filter((id) => id !== actId)
      setSelectedActivityIds(next)
      if (primaryActivityId === actId) {
        setPrimaryActivityId(next.length > 0 ? next[0] : null)
      }
    } else {
      const next = [...selectedActivityIds, actId]
      setSelectedActivityIds(next)
      if (primaryActivityId === null) {
        setPrimaryActivityId(actId)
      }
    }
  }

  const handleSetPrimary = (e: React.MouseEvent, actId: number) => {
    e.stopPropagation()
    if (!selectedActivityIds.includes(actId)) {
      setSelectedActivityIds((prev) => [...prev, actId])
    }
    setPrimaryActivityId(actId)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    // Validations
    const cleanCode = code.trim().toUpperCase()
    if (!cleanCode || cleanCode.length < 2) {
      setFormError('Company code must be at least 2 characters.')
      return
    }
    if (!/^[A-Z0-9_-]+$/.test(cleanCode)) {
      setFormError('Company code must be alphanumeric (letters, numbers, hyphens, underscores).')
      return
    }

    const cleanLegalName = legalName.trim()
    if (!cleanLegalName || cleanLegalName.length < 2) {
      setFormError('Legal company name must be at least 2 characters.')
      return
    }

    if (!countryId || typeof countryId !== 'number') {
      setFormError('Please select a country.')
      return
    }

    if (!defaultCurrencyId || typeof defaultCurrencyId !== 'number') {
      setFormError('Please select a default accounting currency.')
      return
    }

    if (selectedActivityIds.length === 0) {
      setFormError('Please select at least one Business Activity for this company.')
      return
    }

    if (!primaryActivityId || !selectedActivityIds.includes(primaryActivityId)) {
      setFormError('Please designate exactly one primary Business Activity.')
      return
    }

    setIsSubmitting(true)
    try {
      const payload = {
        code: cleanCode,
        legalName: cleanLegalName,
        commercialName: commercialName.trim() || null,
        taxNumber: taxNumber.trim() || null,
        registrationNumber: registrationNumber.trim() || null,
        countryId,
        defaultCurrencyId,
        email: email.trim() || null,
        phone: phone.trim() || null,
        website: website.trim() || null,
        isActive,
        activityIds: selectedActivityIds,
        primaryActivityId,
      }

      const newCompany = await createCompanyWithActivitiesServerFn({ data: payload })

      // Reset form
      setCode('')
      setLegalName('')
      setCommercialName('')
      setTaxNumber('')
      setRegistrationNumber('')
      setEmail('')
      setPhone('')
      setWebsite('')
      setSelectedActivityIds([])
      setPrimaryActivityId(null)
      setIsActive(true)

      onSuccess(newCompany)
      onOpenChange(false)
    } catch (err: any) {
      console.error('Error creating company:', err)
      setFormError(err?.message || 'Failed to create enterprise company.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const isLoadingLookups = isCountriesLoading || isCurrenciesLoading || isActivitiesLoading

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#0f1420] p-0 shadow-2xl">
        <DialogHeader className="p-5 pb-3 border-b border-slate-100 dark:border-[#1e2638]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 shadow-xs">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                Add Enterprise Company
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
                Register a new corporate legal entity, establish base accounting currency, and assign business activities.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {formError && (
            <div className="flex items-start gap-2 p-3 text-xs bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-md">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-500" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Legal Identity & Identification */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-amber-500" />
              Corporate Identity
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Company Code <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="text"
                  placeholder="e.g. CORP-EGY-02"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  required
                  className="font-mono text-xs uppercase"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block font-mono">
                  Unique enterprise code identifier
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Legal Registered Name <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="text"
                  placeholder="e.g. Acme Global Egypt S.A.E"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  required
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Commercial / Brand Name
                </label>
                <Input
                  type="text"
                  placeholder="e.g. Acme Logistics Egypt"
                  value={commercialName}
                  onChange={(e) => setCommercialName(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tax Number / VAT ID
                </label>
                <Input
                  type="text"
                  placeholder="e.g. EG-TAX-98234710"
                  value={taxNumber}
                  onChange={(e) => setTaxNumber(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Commercial Registration #
                </label>
                <Input
                  type="text"
                  placeholder="e.g. CR-CAIRO-84920"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Country <span className="text-rose-500">*</span>
                </label>
                <select
                  value={countryId}
                  onChange={(e) => setCountryId(Number(e.target.value))}
                  disabled={isLoadingLookups}
                  className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
                >
                  {countries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.iso2})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Default Accounting Currency <span className="text-rose-500">*</span>
                </label>
                <select
                  value={defaultCurrencyId}
                  onChange={(e) => setDefaultCurrencyId(Number(e.target.value))}
                  disabled={isLoadingLookups}
                  className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs font-mono"
                >
                  {currencies.map((curr) => (
                    <option key={curr.id} value={curr.id}>
                      {curr.code} — {curr.name} ({curr.symbol})
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 block font-mono">
                  Locked base currency for financial ledgers
                </span>
              </div>
            </div>
          </div>

          {/* Section 2: Contact & Website */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#1e2638]">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Corporate Contact Details
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Official Email
                </label>
                <Input
                  type="email"
                  placeholder="info@acmeglobal.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Phone
                </label>
                <Input
                  type="text"
                  placeholder="+20 2 2795 4000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Website URL
                </label>
                <Input
                  type="url"
                  placeholder="https://acmeglobal.com"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Business Activities Selection from business_activities */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#1e2638]">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5 text-sky-500" />
                  Business Activities <span className="text-rose-500">*</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select the commercial license activities from model <code className="font-mono text-amber-500">business_activities</code> and designate one as Primary.
                </p>
              </div>

              <div className="text-right">
                <span className="text-[11px] font-mono text-slate-500">
                  {selectedActivityIds.length} Selected
                </span>
              </div>
            </div>

            {isActivitiesLoading ? (
              <div className="flex items-center justify-center p-6 border rounded-lg border-slate-200 dark:border-[#222d42]">
                <Loader2 className="h-5 w-5 animate-spin text-amber-500 mr-2" />
                <span className="text-xs text-slate-400">Loading business activities...</span>
              </div>
            ) : businessActivities.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 border border-dashed rounded-lg">
                No active business activities found in the master catalog.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto p-1">
                {businessActivities.map((act: any) => {
                  const isSelected = selectedActivityIds.includes(act.id)
                  const isPrimary = primaryActivityId === act.id

                  return (
                    <div
                      key={act.id}
                      onClick={() => handleToggleActivity(act.id)}
                      className={`flex items-start justify-between p-2.5 rounded-lg border cursor-pointer transition-all ${
                        isSelected
                          ? isPrimary
                            ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs'
                            : 'border-sky-500/50 bg-sky-50/30 dark:bg-sky-950/10'
                          : 'border-slate-200 dark:border-[#222d42] bg-slate-50/50 dark:bg-[#0b0e14]/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}} // handled by parent div
                          className="mt-0.5 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                        />
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                            {act.name}
                          </p>
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 block">
                            CODE: {act.code}
                          </span>
                          {act.description && (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                              {act.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Primary Selector Button */}
                      <button
                        type="button"
                        onClick={(e) => handleSetPrimary(e, act.id)}
                        title={isPrimary ? 'Designated Primary Activity' : 'Click to make Primary'}
                        className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold transition-all ${
                          isPrimary
                            ? 'bg-amber-500 text-slate-950 shadow-xs font-bold'
                            : isSelected
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-500/20 hover:text-amber-600'
                              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 opacity-60'
                        }`}
                      >
                        <Star className={`h-3 w-3 ${isPrimary ? 'fill-current' : ''}`} />
                        <span>{isPrimary ? 'PRIMARY' : 'Set Primary'}</span>
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Section 4: Status Checkbox */}
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#1e2638]">
            <input
              type="checkbox"
              id="company-active"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="company-active" className="text-xs text-slate-700 dark:text-slate-300 font-medium">
              Activate enterprise company immediately upon creation
            </label>
          </div>

          {/* Actions Bar */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-[#1e2638]">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="h-9 text-xs border-slate-200 dark:border-[#222d42]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isLoadingLookups}
              className="h-9 text-xs bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold gap-1.5 shadow-xs"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Creating Company...
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  Create Enterprise Company
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
