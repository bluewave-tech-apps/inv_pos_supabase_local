import { requirePermission } from '@/modules/rbac/utils/route-guards'
import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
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

const DOMAINS: DomainSection[] = [
  {
    id: 'geography',
    title: 'Geography & Addresses',
    domainCode: 'Domain A',
    description: 'ISO standardized countries, administrative regional trees, address classifications, and normalized GPS coordinates.',
    icon: Globe,
    color: 'sky',
    entities: [
      { name: 'Countries', to: '/lookups/geography/countries', description: 'ISO 3166-1 alpha-2/3 country codes & phone prefixes' },
      { name: 'Administrative Regions', to: '/lookups/geography/regions', description: 'Hierarchical states, provinces, and governates' },
      { name: 'Address Types', to: '/lookups/geography/address-types', description: 'HQ, branch, billing, shipping address classifications' },
      { name: 'Addresses Catalog', to: '/lookups/geography/addresses', description: 'Normalized postal addresses with GPS coordinates' },
    ],
  },
  {
    id: 'organization',
    title: 'Organization & Branches',
    domainCode: 'Domain B',
    description: 'Single-company enterprise profile, locked base currency, branch hierarchies, and department structures.',
    icon: Building2,
    color: 'emerald',
    entities: [
      { name: 'Company Profile', to: '/lookups/organization/company', description: 'Single enterprise identity & locked base currency', badge: 'Single-Company' },
      { name: 'Branch Types', to: '/lookups/organization/branch-types', description: 'Corporate HQ, retail, distribution, showroom classifications' },
      { name: 'Branches & Sites', to: '/lookups/organization/branches', description: 'Operational branch network and parent-child hierarchy' },
      { name: 'Departments', to: '/lookups/organization/departments', description: 'Functional branch departments and sub-units' },
      { name: 'Business Activities', to: '/lookups/organization/business-activities', description: 'Commercial licenses, ISIC codes, and primary activity' },
    ],
  },
  {
    id: 'warehouse',
    title: 'Warehouse Foundation',
    domainCode: 'Domain C',
    description: 'Warehouses under branches, functional zones, multi-tier physical locations (Aisle/Rack/Shelf/Bin), and environmental thresholds.',
    icon: Warehouse,
    color: 'amber',
    entities: [
      { name: 'Warehouses', to: '/lookups/warehouse/warehouses', description: 'Physical facilities with negative stock policies & status' },
      { name: 'Warehouse Types', to: '/lookups/warehouse/types', description: 'Distribution centers, retail stockrooms, cold storage' },
      { name: 'Warehouse Statuses', to: '/lookups/warehouse/statuses', description: 'Operational lifecycle (Draft, Active, Inactive, Closed)' },
      { name: 'Warehouse Zones', to: '/lookups/warehouse/zones', description: 'Receiving, storage, picking, packing, shipping zones' },
      { name: 'Zone Types', to: '/lookups/warehouse/zone-types', description: 'Functional area classifications' },
      { name: 'Storage Locations', to: '/lookups/warehouse/locations', description: 'Hierarchical bins, racks, shelves with capacity limits', badge: 'Boundary-Safe' },
      { name: 'Location Types', to: '/lookups/warehouse/location-types', description: 'Pallet position, flow rack, bin, bulk floor area' },
      { name: 'Storage Conditions', to: '/lookups/warehouse/storage-conditions', description: 'Temperature and humidity threshold constraints' },
    ],
  },
  {
    id: 'measurements',
    title: 'Units & Measurements',
    domainCode: 'Domain D',
    description: 'Measurement categories, single base unit enforcement, and exact 12-decimal linear conversion factors.',
    icon: Scale,
    color: 'purple',
    entities: [
      { name: 'Units of Measure', to: '/lookups/measurements/units', description: 'Standard units, symbols, base unit indicators & conversion calculator', badge: '12-Dec Precision' },
      { name: 'Unit Categories', to: '/lookups/measurements/categories', description: 'Weight, volume, count, length, surface area categories' },
    ],
  },
  {
    id: 'financial',
    title: 'Currencies & Taxes',
    domainCode: 'Domain E',
    description: 'ISO 4217 multi-currency definitions, non-overlapping exchange rates, statutory taxes, and date-bracketed tax schedules.',
    icon: Coins,
    color: 'yellow',
    entities: [
      { name: 'Currencies', to: '/lookups/financial/currencies', description: 'ISO 4217 currencies and decimal precision' },
      { name: 'Exchange Rates', to: '/lookups/financial/exchange-rates', description: 'Historical rate schedules with GiST non-overlap constraints', badge: 'GiST Validated' },
      { name: 'Tax Jurisdictions', to: '/lookups/financial/tax-jurisdictions', description: 'Territorial tax authorities linked to countries' },
      { name: 'Statutory Taxes', to: '/lookups/financial/taxes', description: 'VAT, sales tax, excise tax, and withholding tax items' },
      { name: 'Tax Rates Schedule', to: '/lookups/financial/tax-rates', description: 'Point-in-time date effective tax percentages [0-100%]' },
      { name: 'Tax Types', to: '/lookups/financial/tax-types', description: 'Statutory tax classifications' },
      { name: 'Tax Categories', to: '/lookups/financial/tax-categories', description: 'Standard, zero-rated, exempt categories' },
    ],
  },
]

function LookupsHubPage() {
  const [filterText, setFilterText] = useState('')

  const filteredDomains = DOMAINS.map((domain) => {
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
        title="Foundational Master Data & Lookups"
        description="Unified registry for system-wide reference data, enterprise organizational structure, warehouse topology, units of measure, and financial schedules."
        breadcrumbs={[{ label: 'Lookups Hub' }]}
      />

      {/* Hero KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Enterprise Scope</span>
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            Single-Company
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Strict 3NF &bull; Zero multi-tenant complexity
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Functional Domains</span>
            <Layers className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            5 Domains (A–E)
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Geography, Org, Warehouses, Units, Finance
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Reference Tables</span>
            <CheckCircle2 className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            25 Master Screens
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Standardized search, sort & safe deactivation
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Temporal & Boundary Safety</span>
            <Scale className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100">
            GiST + 12-Dec
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Non-overlapping rates & zero conversion drift
          </p>
        </div>
      </div>

      {/* Filter / Quick Jump Input */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          type="text"
          placeholder="Filter lookups by name, domain, or description..."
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
                  {domain.entities.length} items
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

