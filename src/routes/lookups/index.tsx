import { requirePermission } from '@/modules/rbac/utils/route-guards'
import React, { useState, useMemo } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  Globe,
  Building2,
  Warehouse,
  Scale,
  Coins,
  ChevronRight,
  Search,
  CheckCircle2,
  ShieldCheck,
  Layers,
  ArrowRight,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'

export const Route = createFileRoute('/lookups/')({
  beforeLoad: async () => {
    await requirePermission('system.settings.view', '/lookups')
  },
  component: LookupsHubPage,
})

interface DomainEntity {
  name: string
  to: string
  description: string
  badge?: string
}

interface DomainSection {
  id: string
  title: string
  domainCode: string
  description: string
  icon: React.ElementType
  color: string
  entities: DomainEntity[]
}

function LookupsHubPage() {
  const { t } = useTranslation()
  const [filterText, setFilterText] = useState('')

  const domains: DomainSection[] = useMemo(() => [
    {
      id: 'geography',
      title: t('lookups.domains.geography.title'),
      domainCode: t('lookups.domains.geography.code'),
      description: t('lookups.domains.geography.description'),
      icon: Globe,
      color: 'sky',
      entities: [
        { name: t('lookups.domains.geography.entities.countries.name'), to: '/lookups/geography/countries', description: t('lookups.domains.geography.entities.countries.description') },
        { name: t('lookups.domains.geography.entities.regions.name'), to: '/lookups/geography/regions', description: t('lookups.domains.geography.entities.regions.description') },
        { name: t('lookups.domains.geography.entities.addressTypes.name'), to: '/lookups/geography/address-types', description: t('lookups.domains.geography.entities.addressTypes.description') },
        { name: t('lookups.domains.geography.entities.addresses.name'), to: '/lookups/geography/addresses', description: t('lookups.domains.geography.entities.addresses.description') },
      ],
    },
    {
      id: 'organization',
      title: t('lookups.domains.organization.title'),
      domainCode: t('lookups.domains.organization.code'),
      description: t('lookups.domains.organization.description'),
      icon: Building2,
      color: 'emerald',
      entities: [
        { name: t('lookups.domains.organization.entities.company.name'), to: '/lookups/organization/company', description: t('lookups.domains.organization.entities.company.description'), badge: 'Single-Company' },
        { name: t('lookups.domains.organization.entities.branchTypes.name'), to: '/lookups/organization/branch-types', description: t('lookups.domains.organization.entities.branchTypes.description') },
        { name: t('lookups.domains.organization.entities.branches.name'), to: '/lookups/organization/branches', description: t('lookups.domains.organization.entities.branches.description') },
        { name: t('lookups.domains.organization.entities.departments.name'), to: '/lookups/organization/departments', description: t('lookups.domains.organization.entities.departments.description') },
        { name: t('lookups.domains.organization.entities.businessActivities.name'), to: '/lookups/organization/business-activities', description: t('lookups.domains.organization.entities.businessActivities.description') },
      ],
    },
    {
      id: 'warehouse',
      title: t('lookups.domains.warehouse.title'),
      domainCode: t('lookups.domains.warehouse.code'),
      description: t('lookups.domains.warehouse.description'),
      icon: Warehouse,
      color: 'amber',
      entities: [
        { name: t('lookups.domains.warehouse.entities.warehouses.name'), to: '/lookups/warehouse/warehouses', description: t('lookups.domains.warehouse.entities.warehouses.description') },
        { name: t('lookups.domains.warehouse.entities.types.name'), to: '/lookups/warehouse/types', description: t('lookups.domains.warehouse.entities.types.description') },
        { name: t('lookups.domains.warehouse.entities.statuses.name'), to: '/lookups/warehouse/statuses', description: t('lookups.domains.warehouse.entities.statuses.description') },
        { name: t('lookups.domains.warehouse.entities.zones.name'), to: '/lookups/warehouse/zones', description: t('lookups.domains.warehouse.entities.zones.description') },
        { name: t('lookups.domains.warehouse.entities.zoneTypes.name'), to: '/lookups/warehouse/zone-types', description: t('lookups.domains.warehouse.entities.zoneTypes.description') },
        { name: t('lookups.domains.warehouse.entities.locations.name'), to: '/lookups/warehouse/locations', description: t('lookups.domains.warehouse.entities.locations.description'), badge: 'Boundary-Safe' },
        { name: t('lookups.domains.warehouse.entities.locationTypes.name'), to: '/lookups/warehouse/location-types', description: t('lookups.domains.warehouse.entities.locationTypes.description') },
        { name: t('lookups.domains.warehouse.entities.storageConditions.name'), to: '/lookups/warehouse/storage-conditions', description: t('lookups.domains.warehouse.entities.storageConditions.description') },
      ],
    },
    {
      id: 'measurements',
      title: t('lookups.domains.measurements.title'),
      domainCode: t('lookups.domains.measurements.code'),
      description: t('lookups.domains.measurements.description'),
      icon: Scale,
      color: 'purple',
      entities: [
        { name: t('lookups.domains.measurements.entities.units.name'), to: '/lookups/measurements/units', description: t('lookups.domains.measurements.entities.units.description'), badge: '12-Dec Precision' },
        { name: t('lookups.domains.measurements.entities.categories.name'), to: '/lookups/measurements/categories', description: t('lookups.domains.measurements.entities.categories.description') },
      ],
    },
    {
      id: 'financial',
      title: t('lookups.domains.financial.title'),
      domainCode: t('lookups.domains.financial.code'),
      description: t('lookups.domains.financial.description'),
      icon: Coins,
      color: 'yellow',
      entities: [
        { name: t('lookups.domains.financial.entities.currencies.name'), to: '/lookups/financial/currencies', description: t('lookups.domains.financial.entities.currencies.description') },
        { name: t('lookups.domains.financial.entities.exchangeRates.name'), to: '/lookups/financial/exchange-rates', description: t('lookups.domains.financial.entities.exchangeRates.description'), badge: 'GiST Validated' },
        { name: t('lookups.domains.financial.entities.taxJurisdictions.name'), to: '/lookups/financial/tax-jurisdictions', description: t('lookups.domains.financial.entities.taxJurisdictions.description') },
        { name: t('lookups.domains.financial.entities.taxes.name'), to: '/lookups/financial/taxes', description: t('lookups.domains.financial.entities.taxes.description') },
        { name: t('lookups.domains.financial.entities.taxRates.name'), to: '/lookups/financial/tax-rates', description: t('lookups.domains.financial.entities.taxRates.description') },
        { name: t('lookups.domains.financial.entities.taxTypes.name'), to: '/lookups/financial/tax-types', description: t('lookups.domains.financial.entities.taxTypes.description') },
        { name: t('lookups.domains.financial.entities.taxCategories.name'), to: '/lookups/financial/tax-categories', description: t('lookups.domains.financial.entities.taxCategories.description') },
      ],
    },
  ], [t])

  const filteredDomains = domains.map((domain) => {
    if (!filterText.trim()) return domain
    const query = filterText.toLowerCase().trim()
    const matchingEntities = domain.entities.filter(
      (e) =>
        e.name.toLowerCase().includes(query) ||
        e.description.toLowerCase().includes(query) ||
        domain.title.toLowerCase().includes(query)
    )
    return {
      ...domain,
      entities: matchingEntities,
    }
  }).filter((d) => d.entities.length > 0)

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.hub.title')}
        description={t('lookups.hub.description')}
        breadcrumbs={[{ label: t('lookups.hub.breadcrumb') }]}
      />

      {/* Hero KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('lookups.hub.kpis.scopeTitle')}</span>
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t('lookups.hub.kpis.scopeValue')}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {t('lookups.hub.kpis.scopeDesc')}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('lookups.hub.kpis.domainsTitle')}</span>
            <Layers className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t('lookups.hub.kpis.domainsValue')}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {t('lookups.hub.kpis.domainsDesc')}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('lookups.hub.kpis.tablesTitle')}</span>
            <CheckCircle2 className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t('lookups.hub.kpis.tablesValue')}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {t('lookups.hub.kpis.tablesDesc')}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t('lookups.hub.kpis.safetyTitle')}</span>
            <Scale className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t('lookups.hub.kpis.safetyValue')}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {t('lookups.hub.kpis.safetyDesc')}
          </p>
        </div>
      </div>

      {/* Filter / Quick Jump Input */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          type="text"
          placeholder={t('lookups.hub.searchPlaceholder')}
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          className="pl-9 text-xs sm:text-sm bg-white dark:bg-[#121824] border-slate-200 dark:border-slate-800 h-10 shadow-xs"
        />
      </div>

      {/* Domain Cards Grid */}
      <div className="space-y-6">
        {filteredDomains.map((domain) => {
          const Icon = domain.icon
          return (
            <div
              key={domain.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] p-5 shadow-xs transition-all hover:border-slate-300 dark:hover:border-slate-700"
            >
              {/* Domain Header */}
              <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        {domain.domainCode}
                      </span>
                      <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                        {domain.title}
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {domain.description}
                    </p>
                  </div>
                </div>

                <span className="text-xs font-mono font-medium text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/60 px-2 py-0.5 rounded">
                  {t('lookups.hub.itemsCount', { count: domain.entities.length })}
                </span>
              </div>

              {/* Sub-Entity Links Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-4">
                {domain.entities.map((entity) => (
                  <Link
                    key={entity.to}
                    to={entity.to}
                    className="group flex flex-col justify-between p-3 rounded-lg border border-slate-100 dark:border-slate-800/60 bg-slate-50/50 dark:bg-[#161d2c]/40 hover:bg-amber-500/5 hover:border-amber-500/30 dark:hover:bg-amber-500/10 dark:hover:border-amber-400/30 transition-all"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                          {entity.name}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-amber-500 group-hover:translate-x-0.5 transition-all" />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {entity.description}
                      </p>
                    </div>

                    {entity.badge && (
                      <div className="mt-2">
                        <span className="inline-block text-[10px] font-mono font-medium px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                          {entity.badge}
                        </span>
                      </div>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

