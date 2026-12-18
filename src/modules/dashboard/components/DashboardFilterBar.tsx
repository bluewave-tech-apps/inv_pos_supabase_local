import { Download, Lock, RotateCcw, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDebouncedValue } from '../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../types/dashboard.types'

const WIDGET_CUSTOMIZATION_ITEMS = [
  { key: 'overview.kpis', en: 'Overview KPI Strip', ar: 'شريط مؤشرات النظرة العامة' },
  { key: 'overview.attention', en: 'Attention Alerts', ar: 'تنبيهات المتابعة' },
  { key: 'overview.activity', en: 'Recent Activity Feed', ar: 'سجل النشاط الأخير' },
  { key: 'overview.trends', en: 'Operational Trends', ar: 'اتجاهات العمليات' },
]

export function DashboardFilterBar({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
  const { isRtl } = useLanguage()
  const {
    branchId,
    warehouseId,
    dateFrom,
    dateTo,
    search,
    hiddenWidgets,
    setBranchId,
    setWarehouseId,
    setDateFrom,
    setDateTo,
    setSearch,
    toggleWidget,
    setExportDialogOpen,
    resetFilters,
  } = useDashboardFilterStore()

  const canFilter = authMeta.permissions['dashboard.filters.use']
  const canCustomize = authMeta.permissions['dashboard.customize']
  const canExport = authMeta.permissions['dashboard.export']

  const [searchInput, setSearchInput] = useState(search)
  const debouncedSearch = useDebouncedValue(searchInput, 350)

  useEffect(() => {
    if (debouncedSearch !== search) {
      setSearch(debouncedSearch)
    }
  }, [debouncedSearch, search, setSearch])

  useEffect(() => {
    if (search === '') {
      setSearchInput('')
    }
  }, [search])

  const visibleWarehouses = branchId
    ? authMeta.scope.allowed_warehouses.filter((w) => w.branch_id === branchId)
    : authMeta.scope.allowed_warehouses

  return (
    <div className="flex flex-col gap-3 rounded-[18px] border border-border bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
      {canFilter ? (
        <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <Select
            value={branchId || '__all__'}
            onValueChange={(v) => setBranchId(v === '__all__' ? '' : v)}
          >
            <SelectTrigger
              aria-label={isRtl ? 'تصفية حسب الفرع' : 'Filter by branch'}
              className="text-xs"
            >
              <SelectValue placeholder={isRtl ? 'كل الفروع' : 'All Branches'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">
                {isRtl ? 'كل الفروع المصرح بها' : 'All Authorized Branches'}
              </SelectItem>
              {authMeta.scope.allowed_branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={warehouseId || '__all__'}
            onValueChange={(v) => setWarehouseId(v === '__all__' ? '' : v)}
          >
            <SelectTrigger
              aria-label={isRtl ? 'تصفية حسب المخزن' : 'Filter by warehouse'}
              className="text-xs"
            >
              <SelectValue placeholder={isRtl ? 'كل المخازن' : 'All Warehouses'} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">
                {isRtl ? 'كل المخازن المصرح بها' : 'All Authorized Warehouses'}
              </SelectItem>
              {visibleWarehouses.map((w) => (
                <SelectItem key={w.id} value={w.id}>
                  {w.code} — {w.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label={isRtl ? 'من تاريخ' : 'Date From'}
            className="h-9 text-xs"
          />

          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label={isRtl ? 'إلى تاريخ' : 'Date To'}
            className="h-9 text-xs"
          />

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              aria-label={isRtl ? 'بحث سريع في لوحة العمليات' : 'Quick search dashboard'}
              placeholder={isRtl ? 'بحث سريع...' : 'Quick search...'}
              className="rounded-full ps-8 text-xs"
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 text-[var(--status-amber-text)]" />
          <span>{isRtl ? 'النطاق المخصص لك:' : 'Assigned Scope:'}</span>
          {authMeta.scope.is_unrestricted ? (
            <AirtableBadge variant="blue">
              {isRtl ? 'نطاق الشركة بالكامل' : 'Company-Wide'}
            </AirtableBadge>
          ) : (
            authMeta.scope.allowed_branches.map((b) => (
              <AirtableBadge key={b.id} variant="slate">
                {b.name}
              </AirtableBadge>
            ))
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {canFilter && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSearchInput('')
              resetFilters()
            }}
            className="h-9 gap-1.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isRtl ? 'إعادة ضبط' : 'Reset'}
          </Button>
        )}

        {canCustomize && (
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {isRtl ? 'تخصيص العرض' : 'Customize'}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 space-y-2.5 p-3">
              <div className="text-xs font-semibold text-foreground">
                {isRtl ? 'إظهار / إخفاء الأقسام' : 'Visible Overview Widgets'}
              </div>
              {WIDGET_CUSTOMIZATION_ITEMS.map((item) => {
                const visible = !hiddenWidgets[item.key]
                const checkboxId = `widget-toggle-${item.key}`
                return (
                  <label
                    key={item.key}
                    htmlFor={checkboxId}
                    className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <Checkbox
                      id={checkboxId}
                      checked={visible}
                      onCheckedChange={() => toggleWidget(item.key)}
                    />
                    <span>{isRtl ? item.ar : item.en}</span>
                  </label>
                )
              })}
            </PopoverContent>
          </Popover>
        )}

        {canExport && (
          <Button
            type="button"
            size="sm"
            onClick={() => setExportDialogOpen(true)}
            className="h-9 gap-1.5 bg-primary text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            <Download className="h-3.5 w-3.5" />
            {isRtl ? 'تصدير البيانات' : 'Export'}
          </Button>
        )}
      </div>
    </div>
  )
}
