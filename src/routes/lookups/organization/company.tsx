import { zodResolver } from '@hookform/resolvers/zod'
import { createFileRoute } from '@tanstack/react-router'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Coins,
  Globe,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupStatusBadge } from '@/components/lookups/LookupStatusBadge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  useCompanyLookups,
  useCompanyProfile,
  useSaveCompanyProfile,
} from '@/modules/organization/hooks/useCompanyProfile'
import {
  type CompanyProfileFormValues,
  companyProfileFormSchema,
} from '@/modules/organization/schemas/organization.schema'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { requirePermission } from '@/modules/rbac/utils/route-guards'

export const Route = createFileRoute('/lookups/organization/company')({
  beforeLoad: async () => {
    await requirePermission('organization.company.view', '/lookups/organization/company')
  },
  component: CompanyProfilePage,
})

const EMPTY_FORM_VALUES: CompanyProfileFormValues = {
  code: '',
  legalName: '',
  commercialName: '',
  taxNumber: '',
  registrationNumber: '',
  countryId: 0,
  defaultCurrencyId: 0,
  email: '',
  phone: '',
  website: '',
}

function CompanyProfilePage() {
  const { t } = useTranslation()
  const { hasPermission } = useAuthorization()
  const canUpdate = hasPermission('organization.company.update')
  const canCreate = hasPermission('organization.company.create')

  const {
    data: company,
    isLoading: isCompanyLoading,
    isError: isCompanyError,
    error: companyError,
    refetch: refetchCompany,
  } = useCompanyProfile()

  const {
    countries,
    currencies,
    isLoading: isLookupsLoading,
    isError: isLookupsError,
    error: lookupsError,
    refetch: refetchLookups,
  } = useCompanyLookups()

  const saveMutation = useSaveCompanyProfile()

  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const form = useForm<CompanyProfileFormValues>({
    resolver: zodResolver(companyProfileFormSchema),
    defaultValues: EMPTY_FORM_VALUES,
  })

  useEffect(() => {
    if (company === undefined) return
    if (company) {
      form.reset({
        code: company.code,
        legalName: company.legalName,
        commercialName: company.commercialName ?? '',
        taxNumber: company.taxNumber ?? '',
        registrationNumber: company.registrationNumber ?? '',
        countryId: company.countryId,
        defaultCurrencyId: company.defaultCurrencyId,
        email: company.email ?? '',
        phone: company.phone ?? '',
        website: company.website ?? '',
      })
    } else {
      form.reset(EMPTY_FORM_VALUES)
    }
  }, [company, form])

  const isLoading = isCompanyLoading || isLookupsLoading
  const isLoadError = isCompanyError || isLookupsError
  const loadErrorMessage =
    (companyError instanceof Error ? companyError.message : null) ||
    (lookupsError instanceof Error ? lookupsError.message : null) ||
    t('lookups.pages.company.errLoad')

  const isCreateMode = company === null
  const isReadOnly = isCreateMode ? !canCreate : !canUpdate
  const isIdentityLocked = !isCreateMode
  const isCurrencyLocked = Boolean(company?.isBaseCurrencyLocked)

  const watchedCurrencyId = form.watch('defaultCurrencyId')
  const selectedCurrency = currencies.find((c) => c.id === watchedCurrencyId)

  const handleRetry = () => {
    void Promise.all([refetchCompany(), refetchLookups()])
  }

  const onSubmit = async (values: CompanyProfileFormValues) => {
    if (isReadOnly) return
    setSubmitError(null)
    setSaveSuccessMessage(null)

    const wasCreating = !company?.id

    try {
      await saveMutation.mutateAsync({
        ...(company?.id ? { id: company.id } : {}),
        code: company ? company.code.trim().toUpperCase() : values.code.trim().toUpperCase(),
        legalName: company ? company.legalName.trim() : values.legalName.trim(),
        commercialName: values.commercialName.trim() || null,
        taxNumber: values.taxNumber.trim() || null,
        registrationNumber: values.registrationNumber.trim() || null,
        countryId: values.countryId,
        defaultCurrencyId: values.defaultCurrencyId,
        email: company ? (company.email?.trim() || null) : (values.email.trim() || null),
        phone: values.phone.trim() || null,
        website: values.website.trim() || null,
        isActive: company ? company.isActive : true,
      })

      setSaveSuccessMessage(
        wasCreating
          ? t('lookups.pages.company.createSuccess')
          : t('lookups.pages.company.updateSuccess'),
      )
      setTimeout(() => setSaveSuccessMessage(null), 4000)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('lookups.pages.company.errUpdate')
      setSubmitError(msg)
    }
  }

  const { errors } = form.formState

  return (
    <div className="space-y-6 max-w-4xl">
      <LookupPageHeader
        title={t('lookups.pages.company.title')}
        description={t('lookups.pages.company.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.organization') },
          { label: t('lookups.pages.company.title') },
        ]}
      />

      {/* Constitutional Invariant Badge */}
      <div className="flex items-center gap-3 p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs">
        <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="flex-1">
          <span className="font-semibold">{t('lookups.pages.company.singleCompanyInvariant')}</span>
          {t('lookups.pages.company.singleCompanyDesc')}
        </div>
      </div>

      {isLoadError && (
        <div className="flex items-center justify-between gap-3 p-3.5 text-xs bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-lg">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadErrorMessage}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRetry}
            className="h-7 gap-1.5 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t('lookups.pages.company.retryBtn')}</span>
          </Button>
        </div>
      )}

      {submitError && (
        <div className="flex items-center gap-2 p-3 text-xs bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-md">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {saveSuccessMessage && (
        <div className="flex items-center gap-2 p-3 text-xs bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 rounded-md">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{saveSuccessMessage}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center p-12 text-muted-foreground bg-card rounded-xl border border-border">
          <Loader2 className="h-6 w-6 animate-spin mr-2" />
          <span className="text-xs">{t('lookups.pages.company.loading')}</span>
        </div>
      ) : isLoadError ? null : isCreateMode && !canCreate ? (
        <div className="p-8 bg-card rounded-xl border border-border shadow-xs text-center space-y-2">
          <Building2 className="h-8 w-8 mx-auto text-muted-foreground/70" />
          <h2 className="text-sm font-bold text-foreground">
            {t('lookups.pages.company.noCompanyTitle')}
          </h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {t('lookups.pages.company.noCompanyReadOnlyDesc')}
          </p>
        </div>
      ) : (
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-6 bg-card p-6 rounded-xl border border-border shadow-xs"
        >
          {isCreateMode && (
            <div className="flex items-center gap-2.5 p-3 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300 text-xs">
              <Building2 className="h-4 w-4 shrink-0" />
              <span>{t('lookups.pages.company.noCompanyDesc')}</span>
            </div>
          )}

          {!isCreateMode && isReadOnly && (
            <div className="flex items-center gap-2.5 p-3 rounded-lg border border-border bg-surface-subtle text-muted-foreground text-xs">
              <Lock className="h-4 w-4 shrink-0" />
              <span>{t('lookups.pages.company.readOnlyNotice')}</span>
            </div>
          )}

          {/* Section: Legal Identity */}
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Building2 className="h-4 w-4 text-amber-500" />
                {t('lookups.pages.company.secLegal')}
              </h2>
              <LookupStatusBadge isActive={company ? company.isActive : true} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="company-code"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    {t('lookups.pages.company.codeLabel')} <span className="text-rose-500">*</span>
                  </label>
                  {isIdentityLocked && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-semibold">
                      <Lock className="h-2.5 w-2.5" />
                      {t('lookups.pages.company.fieldLockedBadge')}
                    </span>
                  )}
                </div>
                <Input
                  id="company-code"
                  type="text"
                  disabled={isReadOnly || isIdentityLocked}
                  aria-readonly={isIdentityLocked || undefined}
                  className="font-mono text-xs uppercase"
                  {...form.register('code', {
                    onChange: (e) => {
                      e.target.value = e.target.value.toUpperCase()
                    },
                  })}
                />
                {isIdentityLocked && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t('lookups.pages.company.identityFieldLockedHelp')}
                  </p>
                )}
                {errors.code && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.code.message}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="company-legal-name"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    {t('lookups.pages.company.legalNameLabel')}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  {isIdentityLocked && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-semibold">
                      <Lock className="h-2.5 w-2.5" />
                      {t('lookups.pages.company.fieldLockedBadge')}
                    </span>
                  )}
                </div>
                <Input
                  id="company-legal-name"
                  type="text"
                  disabled={isReadOnly || isIdentityLocked}
                  aria-readonly={isIdentityLocked || undefined}
                  className="text-xs"
                  {...form.register('legalName')}
                />
                {isIdentityLocked && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t('lookups.pages.company.identityFieldLockedHelp')}
                  </p>
                )}
                {errors.legalName && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.legalName.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="company-commercial-name"
                  className="block text-xs font-medium text-muted-foreground mb-1"
                >
                  {t('lookups.pages.company.commercialNameLabel')}
                </label>
                <Input
                  id="company-commercial-name"
                  type="text"
                  disabled={isReadOnly}
                  className="text-xs"
                  {...form.register('commercialName')}
                />
                {errors.commercialName && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.commercialName.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="company-country"
                  className="block text-xs font-medium text-muted-foreground mb-1"
                >
                  {t('lookups.pages.company.countryLabel')} <span className="text-rose-500">*</span>
                </label>
                <Controller
                  control={form.control}
                  name="countryId"
                  render={({ field }) => (
                    <Select
                      value={field.value > 0 ? String(field.value) : ''}
                      onValueChange={(val) => field.onChange(Number(val))}
                      disabled={isReadOnly}
                    >
                      <SelectTrigger id="company-country" error={Boolean(errors.countryId)}>
                        <SelectValue
                          placeholder={t('lookups.pages.company.selectCountryPlaceholder')}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {countries.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {c.name} ({c.iso2})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.countryId && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.countryId.message}</p>
                )}
              </div>
            </div>
          </div>

          {/* Section: Statutory & Currency Locks */}
          <div className="space-y-4 pt-2">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2 border-b border-border pb-2">
              <Coins className="h-4 w-4 text-yellow-500" />
              {t('lookups.pages.company.secStatutory')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="company-tax-number"
                  className="block text-xs font-medium text-muted-foreground mb-1"
                >
                  {t('lookups.pages.company.tinLabel')}
                </label>
                <Input
                  id="company-tax-number"
                  type="text"
                  disabled={isReadOnly}
                  className="font-mono text-xs"
                  {...form.register('taxNumber')}
                />
                {errors.taxNumber && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.taxNumber.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="company-registration-number"
                  className="block text-xs font-medium text-muted-foreground mb-1"
                >
                  {t('lookups.pages.company.crLabel')}
                </label>
                <Input
                  id="company-registration-number"
                  type="text"
                  disabled={isReadOnly}
                  className="font-mono text-xs"
                  {...form.register('registrationNumber')}
                />
                {errors.registrationNumber && (
                  <p className="mt-1 text-[11px] text-rose-500">
                    {errors.registrationNumber.message}
                  </p>
                )}
              </div>

              {/* Base Currency Control */}
              <div className="sm:col-span-2 p-3.5 rounded-lg border border-border bg-surface-subtle space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isCurrencyLocked ? (
                      <Lock className="h-4 w-4 text-amber-500" />
                    ) : (
                      <Unlock className="h-4 w-4 text-emerald-500" />
                    )}
                    <label
                      htmlFor="company-default-currency"
                      className="text-xs font-bold text-foreground"
                    >
                      {t('lookups.pages.company.baseCurrency')}
                    </label>
                  </div>
                  {isCurrencyLocked ? (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-semibold">
                      {t('lookups.pages.company.lockedInUseBadge')}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-semibold">
                      {t('lookups.pages.company.unlockedBadge')}
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-muted-foreground">
                  {isCurrencyLocked
                    ? t('lookups.pages.company.currencyLockNote')
                    : t('lookups.pages.company.unlockedHelp')}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <div className="w-64">
                    <Controller
                      control={form.control}
                      name="defaultCurrencyId"
                      render={({ field }) => (
                        <Select
                          value={field.value > 0 ? String(field.value) : ''}
                          onValueChange={(val) => field.onChange(Number(val))}
                          disabled={isReadOnly || isCurrencyLocked}
                        >
                          <SelectTrigger
                            id="company-default-currency"
                            error={Boolean(errors.defaultCurrencyId)}
                            className="font-bold"
                          >
                            <SelectValue
                              placeholder={t('lookups.pages.company.selectCurrencyPlaceholder')}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {currencies.map((cur) => (
                              <SelectItem key={cur.id} value={String(cur.id)}>
                                {cur.code} - {cur.name} {cur.symbol ? `(${cur.symbol})` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  {selectedCurrency && (
                    <span className="text-xs text-muted-foreground">
                      {t('lookups.pages.company.currencySymbolMeta', {
                        symbol: selectedCurrency.symbol ?? selectedCurrency.code,
                        decimals: selectedCurrency.decimalPlaces,
                      })}
                    </span>
                  )}
                </div>

                {errors.defaultCurrencyId && (
                  <p className="mt-1 text-[11px] text-rose-500">
                    {errors.defaultCurrencyId.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section: Communications & Web */}
          <div className="space-y-4 pt-2">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2 border-b border-border pb-2">
              <Globe className="h-4 w-4 text-sky-500" />
              {t('lookups.pages.company.secContact')}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="company-email"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    {t('lookups.pages.company.emailLabel')}
                  </label>
                  {isIdentityLocked && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-semibold">
                      <Lock className="h-2.5 w-2.5" />
                      {t('lookups.pages.company.fieldLockedBadge')}
                    </span>
                  )}
                </div>
                <Input
                  id="company-email"
                  type="email"
                  disabled={isReadOnly || isIdentityLocked}
                  aria-readonly={isIdentityLocked || undefined}
                  className="text-xs"
                  {...form.register('email')}
                />
                {isIdentityLocked && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t('lookups.pages.company.identityFieldLockedHelp')}
                  </p>
                )}
                {errors.email && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.email.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="company-phone"
                  className="block text-xs font-medium text-muted-foreground mb-1"
                >
                  {t('lookups.pages.company.phoneLabel')}
                </label>
                <Input
                  id="company-phone"
                  type="text"
                  disabled={isReadOnly}
                  className="text-xs"
                  {...form.register('phone')}
                />
                {errors.phone && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.phone.message}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="company-website"
                  className="block text-xs font-medium text-muted-foreground mb-1"
                >
                  {t('lookups.pages.company.websiteLabel')}
                </label>
                <Input
                  id="company-website"
                  type="url"
                  disabled={isReadOnly}
                  className="text-xs"
                  {...form.register('website')}
                />
                {errors.website && (
                  <p className="mt-1 text-[11px] text-rose-500">{errors.website.message}</p>
                )}
              </div>
            </div>
          </div>

          {!isReadOnly && (
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="submit"
                disabled={saveMutation.isPending}
                className="bg-primary hover:bg-primary-hover text-primary-foreground font-medium text-xs sm:text-sm px-6 shadow-sm gap-1.5"
              >
                {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {isCreateMode
                    ? t('lookups.pages.company.createBtn')
                    : t('lookups.pages.company.saveBtn')}
                </span>
              </Button>
            </div>
          )}
        </form>
      )}
    </div>
  )
}
