import { CheckCircle2, Clock, Gift, Play, Plus, RotateCcw, Tag, XCircle } from 'lucide-react'
import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { VirtualCombobox, type VirtualComboboxOption } from '@/components/ui/virtual-combobox'
import { simulatePromotionsServerFn } from '../api/calculation.api'
import { useSimulatorBootstrap } from '../hooks/usePromotionSimulatorData'
import type { PromotionCalculationResult } from '../services/promotion-calculation.service'
import { PromotionStatusBadge } from './PromotionStatusBadge'
import {
  FilterableMultiCombobox,
  type FilterableMultiOption,
  FilterableSingleCombobox,
  type FilterableSingleOption,
} from './simulator/FilterableMultiCombobox'
import {
  createEmptySimulatorCartLine,
  type SimulatorCartLine,
  SimulatorCartLineRow,
} from './simulator/SimulatorCartLineRow'

type SimulatorChannel = 'POS' | 'ONLINE_STORE' | 'MOBILE_APP' | 'DIRECT_SALES' | 'B2B_WHOLESALE'

const PROMO_STATUS_OPTIONS = [
  'ACTIVE',
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SCHEDULED',
  'PAUSED',
  'EXPIRED',
] as const

const PROMO_TYPE_OPTIONS = [
  'PERCENTAGE_DISCOUNT',
  'FIXED_DISCOUNT',
  'BUY_X_GET_Y',
  'BUY_X_GET_DISCOUNT',
  'BUNDLE_DEAL',
  'SPEND_X_GET_DISCOUNT',
  'VOLUME_TIER_DISCOUNT',
  'FREE_GIFT',
  'COUPON_BASED',
] as const

export function PromotionSimulatorView() {
  const { t } = useTranslation('promotions')
  const { data: bootstrap, isLoading: bootstrapLoading } = useSimulatorBootstrap()

  // Context & Target Promotions state
  const [selectedPromotionIds, setSelectedPromotionIds] = useState<string[]>([])
  const [promoStatusFilter, setPromoStatusFilter] = useState('')
  const [promoTypeFilter, setPromoTypeFilter] = useState('')

  const [branchId, setBranchId] = useState('')
  const [branchAutoInitialized, setBranchAutoInitialized] = useState(false)
  const [branchTypeFilter, setBranchTypeFilter] = useState('')
  const [onlyActiveBranches, setOnlyActiveBranches] = useState(true)

  const [channel, setChannel] = useState<SimulatorChannel>('POS')
  const [evaluatedAt, setEvaluatedAt] = useState('')
  const [customerGroupId, setCustomerGroupId] = useState('')

  const [selectedCoupons, setSelectedCoupons] = useState<string[]>([])
  const [couponPromoFilter, setCouponPromoFilter] = useState('')
  const [couponStatusFilter, setCouponStatusFilter] = useState('')

  // Cart lines state
  const [lines, setLines] = useState<SimulatorCartLine[]>(() => [createEmptySimulatorCartLine(1)])

  // Simulation run state & snapshot
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<PromotionCalculationResult | null>(null)
  const [simulatedLineMeta, setSimulatedLineMeta] = useState<
    Record<string, { productName: string; variantName: string | null; sku: string | null }>
  >({})
  const [simulatedTargetCount, setSimulatedTargetCount] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const branches = bootstrap?.branches ?? []
  const promotions = bootstrap?.promotions ?? []
  const categories = bootstrap?.categories ?? []
  const brands = bootstrap?.brands ?? []
  const customerGroups = bootstrap?.customerGroups ?? []
  const coupons = bootstrap?.coupons ?? []

  // Auto-select first active branch once on initial bootstrap load
  useEffect(() => {
    if (branchAutoInitialized || branches.length === 0) return
    const defaultBranch = branches.find((b) => b.isActive) ?? branches[0]
    if (defaultBranch) {
      setBranchId(defaultBranch.id)
    }
    setBranchAutoInitialized(true)
  }, [branches, branchAutoInitialized])

  // Distinct branch types for filter
  const branchTypes = useMemo(() => {
    const map = new Map<string, string>()
    for (const b of branches) {
      if (b.branchTypeCode || b.branchTypeName) {
        map.set(String(b.branchTypeId), b.branchTypeName || b.branchTypeCode)
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [branches])

  // Filtered Branch options
  const branchOptions: FilterableSingleOption[] = useMemo(() => {
    return branches
      .filter((b) => {
        if (onlyActiveBranches && !b.isActive) return false
        if (branchTypeFilter && String(b.branchTypeId) !== branchTypeFilter) return false
        return true
      })
      .map((b) => ({
        value: b.id,
        label: `${b.branchCode} — ${b.name}`,
        subLabel: b.isActive
          ? b.branchTypeName
          : `${b.branchTypeName} • ${t('simulator.inactiveBadge')}`,
        badge: b.branchTypeCode || b.branchTypeName,
        keywords: [b.branchCode, b.name, b.branchTypeCode, b.branchTypeName],
      }))
  }, [branches, onlyActiveBranches, branchTypeFilter, t])

  // Filtered Promotion options
  const promotionOptions: FilterableMultiOption[] = useMemo(() => {
    return promotions
      .filter((p) => {
        if (promoStatusFilter && p.status !== promoStatusFilter) return false
        if (promoTypeFilter && p.promotionType !== promoTypeFilter) return false
        return true
      })
      .map((p) => ({
        value: p.id,
        label: `${p.code} — ${p.name}`,
        subLabel: `${t(`types.${p.promotionType}`, { defaultValue: p.promotionType })} • ${p.validFrom.slice(0, 10)} → ${p.validTo.slice(0, 10)}`,
        badge: t(`status.${p.status}`, { defaultValue: p.status }),
        keywords: [p.code, p.name, p.status, p.promotionType],
      }))
  }, [promotions, promoStatusFilter, promoTypeFilter, t])

  const selectedPromotionsList = useMemo(() => {
    const idSet = new Set(selectedPromotionIds)
    return promotions.filter((p) => idSet.has(p.id))
  }, [promotions, selectedPromotionIds])

  // Customer group options for VirtualCombobox
  const customerGroupOptions: VirtualComboboxOption[] = useMemo(() => {
    return customerGroups.map((cg) => ({
      value: cg.id,
      label: cg.name,
      code: cg.code,
      subLabel: Number(cg.discountPercent) > 0 ? `${cg.code} • ${cg.discountPercent}%` : cg.code,
      badge: Number(cg.discountPercent) > 0 ? `-${cg.discountPercent}%` : undefined,
      keywords: [cg.code, cg.name],
    }))
  }, [customerGroups])

  // Filtered Coupon options
  const couponOptions: FilterableMultiOption[] = useMemo(() => {
    return coupons
      .filter((c) => {
        if (couponStatusFilter && c.status !== couponStatusFilter) return false
        if (couponPromoFilter && c.promotionId !== couponPromoFilter) return false
        return true
      })
      .map((c) => ({
        value: c.codeNormalized,
        label: c.codeNormalized,
        subLabel: [c.promotionCode, c.promotionName, c.campaignName].filter(Boolean).join(' • '),
        badge: c.status,
        keywords: [c.code, c.codeNormalized, c.promotionCode, c.promotionName, c.campaignName],
      }))
  }, [coupons, couponStatusFilter, couponPromoFilter])

  const handleUpdateLine = useCallback(
    (lineId: string, updater: (prev: SimulatorCartLine) => SimulatorCartLine) => {
      setLines((prev) => prev.map((l) => (l.lineId === lineId ? updater(l) : l)))
    },
    [],
  )

  const handleRemoveLine = useCallback((lineId: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.lineId !== lineId) : prev))
  }, [])

  const handleAddLine = () => {
    setLines((prev) => [...prev, createEmptySimulatorCartLine(prev.length + 1)])
  }

  const handleResetSimulator = () => {
    setSelectedPromotionIds([])
    setPromoStatusFilter('')
    setPromoTypeFilter('')
    const defaultBranch = branches.find((b) => b.isActive) ?? branches[0]
    setBranchId(defaultBranch?.id ?? '')
    setBranchTypeFilter('')
    setOnlyActiveBranches(true)
    setChannel('POS')
    setEvaluatedAt('')
    setCustomerGroupId('')
    setSelectedCoupons([])
    setCouponPromoFilter('')
    setCouponStatusFilter('')
    setLines([createEmptySimulatorCartLine(1)])
    setResult(null)
    setSimulatedLineMeta({})
    setSimulatedTargetCount(0)
    setError(null)
  }

  const liveCartSubtotal = useMemo(() => {
    return lines.reduce((sum, l) => {
      const q = Number(l.quantity)
      const p = Number(l.unitPrice)
      if (!Number.isFinite(q) || !Number.isFinite(p)) return sum
      return sum + Math.max(0, q * p)
    }, 0)
  }, [lines])

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!branchId) {
      setError(t('simulator.errBranchRequired'))
      return
    }

    const activeLines = lines.filter((l) => Boolean(l.productId))
    if (activeLines.length === 0) {
      setError(t('simulator.errNoValidLines'))
      return
    }

    const missingVariantLine = activeLines.find((l) => l.hasVariants && !l.variantId)
    if (missingVariantLine) {
      setError(
        t('simulator.errVariantRequired', {
          product: missingVariantLine.productName || missingVariantLine.productCode,
        }),
      )
      return
    }

    const lineMeta: Record<
      string,
      { productName: string; variantName: string | null; sku: string | null }
    > = {}
    for (const l of activeLines) {
      lineMeta[l.lineId] = {
        productName: l.productName,
        variantName: l.variantName,
        sku: l.variantSku || l.productCode || null,
      }
    }

    setRunning(true)
    try {
      const res = (await simulatePromotionsServerFn({
        data: {
          branchId,
          channel,
          customerGroupId: customerGroupId || null,
          couponCodes: selectedCoupons.map((c) => c.trim().toUpperCase()).filter(Boolean),
          targetPromotionIds: selectedPromotionIds,
          evaluatedAt: evaluatedAt ? new Date(evaluatedAt).toISOString() : undefined,
          isSimulation: true,
          lines: activeLines.map((l) => ({
            lineId: l.lineId,
            inventoryItemId:
              l.inventoryItemId ||
              (l.variantId ? `variant:${l.variantId}` : `product:${l.productId}`),
            productId: l.productId,
            variantId: l.variantId,
            categoryId: l.categoryId,
            brandId: l.brandId,
            quantity: l.quantity || '1',
            unitPrice: l.unitPrice || '0',
          })),
        },
      })) as PromotionCalculationResult

      setSimulatedLineMeta(lineMeta)
      setSimulatedTargetCount(selectedPromotionIds.length)
      setResult(res)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('simulator.errFailed')
      setError(msg || t('simulator.errFailed'))
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Input Card */}
      <Card className="lg:col-span-6">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">{t('simulator.inputCardTitle')}</CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetSimulator}
            className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t('simulator.resetSimulatorBtn')}
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRun} className="space-y-4 text-sm">
            {/* Target Promotions Multi-Select Dropdown */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="sim-target-promos" className="text-xs font-medium">
                  {t('simulator.targetPromotionsLabel')}
                </label>
                <Badge variant="outline" className="text-[10px] font-normal">
                  {selectedPromotionIds.length > 0
                    ? t('simulator.targetedModeBadge', { count: selectedPromotionIds.length })
                    : t('simulator.allActiveModeBadge')}
                </Badge>
              </div>
              <FilterableMultiCombobox
                id="sim-target-promos"
                options={promotionOptions}
                values={selectedPromotionIds}
                onChange={setSelectedPromotionIds}
                placeholder={t('simulator.targetPromotionsPlaceholder')}
                searchPlaceholder={t('simulator.targetPromotionsSearchPlaceholder')}
                emptyText={t('simulator.targetPromotionsEmpty')}
                clearLabel={t('simulator.clearSelection')}
                selectedSummaryLabel={(count) =>
                  t('simulator.targetPromotionsSelectedCount', { count })
                }
                isLoading={bootstrapLoading}
                filters={[
                  {
                    key: 'status',
                    label: t('simulator.filterByStatus'),
                    value: promoStatusFilter,
                    onChange: setPromoStatusFilter,
                    options: [
                      { value: '', label: t('simulator.allStatuses') },
                      ...PROMO_STATUS_OPTIONS.map((s) => ({
                        value: s,
                        label: t(`status.${s}`, { defaultValue: s }),
                      })),
                    ],
                  },
                  {
                    key: 'type',
                    label: t('simulator.filterByType'),
                    value: promoTypeFilter,
                    onChange: setPromoTypeFilter,
                    options: [
                      { value: '', label: t('simulator.allTypes') },
                      ...PROMO_TYPE_OPTIONS.map((pt) => ({
                        value: pt,
                        label: t(`types.${pt}`, { defaultValue: pt }),
                      })),
                    ],
                  },
                ]}
                hasActiveFilters={Boolean(promoStatusFilter || promoTypeFilter)}
                clearFiltersLabel={t('simulator.clearFilters')}
                onClearFilters={() => {
                  setPromoStatusFilter('')
                  setPromoTypeFilter('')
                }}
              />
              <p className="text-[11px] text-muted-foreground">
                {t('simulator.targetPromotionsAllHint')}
              </p>

              {selectedPromotionsList.length > 0 && (
                <div className="rounded-md border bg-muted/20 p-2 space-y-1">
                  {selectedPromotionsList.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-medium">
                        {p.code} — {p.name}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-muted-foreground font-mono text-[10px]">
                          {p.validFrom.slice(0, 10)} → {p.validTo.slice(0, 10)}
                        </span>
                        <PromotionStatusBadge status={p.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Branch & Channel */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sim-branch" className="text-xs font-medium block mb-1">
                  {t('simulator.branchIdLabel')}
                </label>
                <FilterableSingleCombobox
                  id="sim-branch"
                  options={branchOptions}
                  value={branchId}
                  onChange={setBranchId}
                  placeholder={t('simulator.branchPlaceholder')}
                  searchPlaceholder={t('simulator.branchSearchPlaceholder')}
                  emptyText={t('simulator.noBranchesFound')}
                  clearLabel={t('simulator.clearSelection')}
                  isLoading={bootstrapLoading}
                  filters={
                    branchTypes.length > 0
                      ? [
                          {
                            key: 'branchType',
                            label: t('simulator.filterByBranchType'),
                            value: branchTypeFilter,
                            onChange: setBranchTypeFilter,
                            options: [
                              { value: '', label: t('simulator.allBranchTypes') },
                              ...branchTypes.map((bt) => ({
                                value: bt.id,
                                label: bt.name,
                              })),
                            ],
                          },
                        ]
                      : undefined
                  }
                  toggleFilter={{
                    label: t('simulator.activeBranchesOnly'),
                    checked: onlyActiveBranches,
                    onChange: setOnlyActiveBranches,
                  }}
                  hasActiveFilters={Boolean(branchTypeFilter || !onlyActiveBranches)}
                  clearFiltersLabel={t('simulator.clearFilters')}
                  onClearFilters={() => {
                    setBranchTypeFilter('')
                    setOnlyActiveBranches(true)
                  }}
                />
              </div>

              <div>
                <label htmlFor="sim-channel" className="text-xs font-medium block mb-1">
                  {t('simulator.channelLabel')}
                </label>
                <Select
                  value={channel}
                  onValueChange={(val) => setChannel(val as SimulatorChannel)}
                >
                  <SelectTrigger id="sim-channel" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="POS">{t('channels.POS')}</SelectItem>
                    <SelectItem value="ONLINE_STORE">{t('channels.ONLINE_STORE')}</SelectItem>
                    <SelectItem value="MOBILE_APP">{t('channels.MOBILE_APP')}</SelectItem>
                    <SelectItem value="DIRECT_SALES">{t('channels.DIRECT_SALES')}</SelectItem>
                    <SelectItem value="B2B_WHOLESALE">{t('channels.B2B_WHOLESALE')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Customer Group & Simulation Date/Time */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sim-customer-group" className="text-xs font-medium block mb-1">
                  {t('simulator.customerGroupIdLabel')}
                </label>
                <VirtualCombobox
                  id="sim-customer-group"
                  options={customerGroupOptions}
                  value={customerGroupId}
                  onChange={setCustomerGroupId}
                  placeholder={t('simulator.customerGroupPlaceholder')}
                  searchPlaceholder={t('simulator.customerGroupSearchPlaceholder')}
                  emptyText={t('simulator.noCustomerGroupsFound')}
                  isLoading={bootstrapLoading}
                  allowClear
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="sim-evaluated-at"
                    className="text-xs font-medium flex items-center gap-1"
                  >
                    <Clock className="w-3 h-3 text-muted-foreground" />
                    {t('simulator.evaluatedAtLabel')}
                  </label>
                  {evaluatedAt && (
                    <button
                      type="button"
                      onClick={() => setEvaluatedAt('')}
                      className="text-[11px] text-primary hover:underline"
                    >
                      {t('simulator.useNowBtn')}
                    </button>
                  )}
                </div>
                <Input
                  id="sim-evaluated-at"
                  type="datetime-local"
                  value={evaluatedAt}
                  onChange={(e) => setEvaluatedAt(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Coupons Multi-Select + Manual Code Entry */}
            <div>
              <label htmlFor="sim-coupons" className="text-xs font-medium block mb-1">
                {t('simulator.couponsLabel')}
              </label>
              <FilterableMultiCombobox
                id="sim-coupons"
                options={couponOptions}
                values={selectedCoupons}
                onChange={setSelectedCoupons}
                placeholder={t('simulator.couponsPlaceholder')}
                searchPlaceholder={t('simulator.couponsSearchPlaceholder')}
                emptyText={t('simulator.noCouponsFound')}
                clearLabel={t('simulator.clearSelection')}
                selectedSummaryLabel={(count) => t('simulator.couponsSelectedCount', { count })}
                isLoading={bootstrapLoading}
                allowManualEntry
                normalizeManualValue={(q) => q.trim().toUpperCase()}
                manualEntryLabel={(code) => t('simulator.addManualCouponLabel', { code })}
                filters={[
                  {
                    key: 'couponStatus',
                    label: t('simulator.filterByStatus'),
                    value: couponStatusFilter,
                    onChange: setCouponStatusFilter,
                    options: [
                      { value: '', label: t('simulator.allStatuses') },
                      { value: 'ISSUED', label: 'ISSUED' },
                      { value: 'CREATED', label: 'CREATED' },
                      { value: 'REDEEMED', label: 'REDEEMED' },
                      { value: 'DISABLED', label: 'DISABLED' },
                      { value: 'EXPIRED', label: 'EXPIRED' },
                    ],
                  },
                  {
                    key: 'couponPromo',
                    label: t('simulator.filterByPromotion'),
                    value: couponPromoFilter,
                    onChange: setCouponPromoFilter,
                    options: [
                      { value: '', label: t('simulator.allPromotionsFilter') },
                      ...promotions
                        .filter((p) => coupons.some((c) => c.promotionId === p.id))
                        .map((p) => ({
                          value: p.id,
                          label: `${p.code} — ${p.name}`,
                        })),
                    ],
                  },
                ]}
                hasActiveFilters={Boolean(couponStatusFilter || couponPromoFilter)}
                clearFiltersLabel={t('simulator.clearFilters')}
                onClearFilters={() => {
                  setCouponStatusFilter('')
                  setCouponPromoFilter('')
                }}
              />
            </div>

            {/* Simulated Cart Lines */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold">{t('simulator.cartLinesLabel')}</span>
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {t('simulator.cartSubtotalLabel')} ${liveCartSubtotal.toFixed(2)}
                  </Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddLine}
                  className="h-8 text-xs"
                >
                  <Plus className="w-3.5 h-3.5 me-1" /> {t('simulator.addLineBtn')}
                </Button>
              </div>

              <div className="space-y-2.5">
                {lines.map((line, idx) => (
                  <SimulatorCartLineRow
                    key={line.lineId}
                    line={line}
                    index={idx}
                    canRemove={lines.length > 1}
                    categories={categories}
                    brands={brands}
                    branchId={branchId}
                    channel={channel}
                    customerGroupId={customerGroupId}
                    evaluatedAt={evaluatedAt}
                    onUpdate={handleUpdateLine}
                    onRemove={handleRemoveLine}
                  />
                ))}
              </div>
            </div>

            {error && (
              <p className="text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-md px-3 py-2">
                {error}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={running}>
              <Play className="w-4 h-4 me-1.5" />
              {running ? t('simulator.simulatingBtn') : t('simulator.runSimulationBtn')}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Output Card */}
      <Card className="lg:col-span-6">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">{t('simulator.outputCardTitle')}</CardTitle>
          {result && (
            <div className="flex items-center gap-2">
              <Badge
                variant={simulatedTargetCount > 0 ? 'default' : 'secondary'}
                className="text-[10px]"
              >
                {simulatedTargetCount > 0
                  ? t('simulator.targetedModeBadge', { count: simulatedTargetCount })
                  : t('simulator.allActiveModeBadge')}
              </Badge>
              <span className="text-[11px] text-muted-foreground font-mono">
                {new Date(result.evaluatedAt).toLocaleString()}
              </span>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {!result ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              {t('simulator.emptyInstruction')}
            </p>
          ) : (
            <div className="space-y-5 text-sm">
              {/* Totals KPI */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">
                    {t('simulator.originalSubtotal')}
                  </div>
                  <div className="text-lg font-bold font-mono">
                    ${Number(result.originalSubtotal).toFixed(2)}
                  </div>
                </div>
                <div className="rounded-md border p-3 text-emerald-700 dark:text-emerald-400">
                  <div className="text-xs">{t('simulator.totalPromoDiscount')}</div>
                  <div className="text-lg font-bold font-mono">
                    -${Number(result.totalDiscount).toFixed(2)}
                  </div>
                </div>
                <div className="rounded-md border p-3 bg-primary/5">
                  <div className="text-xs text-muted-foreground">
                    {t('simulator.finalNetTotal')}
                  </div>
                  <div className="text-lg font-bold font-mono">
                    ${Number(result.finalNetTotal).toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Applied Promotions */}
              <div>
                <h4 className="font-semibold text-xs uppercase text-muted-foreground mb-2">
                  {t('simulator.appliedPromotionsTitle', {
                    count: result.appliedPromotions.length,
                  })}
                </h4>
                {result.appliedPromotions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t('simulator.noPromotionsApplied')}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {result.appliedPromotions.map((p) => (
                      <div
                        key={p.promotionId}
                        className="flex items-center justify-between rounded border p-2.5 gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {p.code}
                          </Badge>
                          <span className="font-medium truncate">{p.name}</span>
                          {p.couponCode && (
                            <Badge variant="secondary" className="text-[10px] gap-1 font-mono">
                              <Tag className="w-2.5 h-2.5" />
                              {p.couponCode}
                            </Badge>
                          )}
                          {p.wasCapped && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-400">
                              {t('breakdown.cappedNote', {
                                cap: Number(p.capAmount ?? p.discountAmount).toFixed(2),
                                raw: Number(p.uncappedDiscountAmount ?? p.discountAmount).toFixed(
                                  2,
                                ),
                              })}
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-semibold text-emerald-600 shrink-0">
                          -${Number(p.discountAmount).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Per-Line Discount Breakdown */}
              {result.lineAllocations && result.lineAllocations.length > 0 && (
                <div>
                  <h4 className="font-semibold text-xs uppercase text-muted-foreground mb-2">
                    {t('simulator.lineAllocationsTitle', {
                      count: result.lineAllocations.length,
                    })}
                  </h4>
                  <div className="rounded-md border overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/40 border-b text-muted-foreground">
                        <tr>
                          <th className="text-start py-2 px-2.5 font-medium">
                            {t('simulator.colItem')}
                          </th>
                          <th className="text-end py-2 px-2 font-medium">
                            {t('simulator.colQtyPrice')}
                          </th>
                          <th className="text-end py-2 px-2 font-medium">
                            {t('simulator.colDiscount')}
                          </th>
                          <th className="text-end py-2 px-2.5 font-medium">
                            {t('simulator.colNetTotal')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {result.lineAllocations.map((la) => {
                          const meta = simulatedLineMeta[la.lineId]
                          return (
                            <tr key={la.lineId} className="align-top">
                              <td className="py-2 px-2.5">
                                <div className="font-medium text-foreground">
                                  {meta?.productName || la.inventoryItemId}
                                </div>
                                {(meta?.variantName || meta?.sku) && (
                                  <div className="text-[11px] text-muted-foreground">
                                    {[meta.variantName, meta.sku].filter(Boolean).join(' • ')}
                                  </div>
                                )}
                                {la.appliedPromotions.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {la.appliedPromotions.map((ap) => (
                                      <Badge
                                        key={ap.promotionId}
                                        variant="outline"
                                        className="text-[10px] py-0 h-4 font-mono"
                                      >
                                        {ap.code}: -${Number(ap.allocatedDiscount).toFixed(2)}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-2 text-end font-mono whitespace-nowrap">
                                {Number(la.quantity)} × ${Number(la.unitPrice).toFixed(2)}
                                <div className="text-[10px] text-muted-foreground">
                                  ${Number(la.originalSubtotal).toFixed(2)}
                                </div>
                              </td>
                              <td className="py-2 px-2 text-end font-mono text-emerald-600 whitespace-nowrap">
                                -${Number(la.discountAmount).toFixed(2)}
                              </td>
                              <td className="py-2 px-2.5 text-end font-mono font-semibold whitespace-nowrap">
                                ${Number(la.netLineTotal).toFixed(2)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Coupon Validation Results */}
              {result.couponValidationResults && result.couponValidationResults.length > 0 && (
                <div>
                  <h4 className="font-semibold text-xs uppercase text-muted-foreground mb-2">
                    {t('simulator.couponValidationTitle', {
                      count: result.couponValidationResults.length,
                    })}
                  </h4>
                  <div className="space-y-1">
                    {result.couponValidationResults.map((cv) => (
                      <div
                        key={cv.code}
                        className="flex items-center justify-between gap-2 rounded border p-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Badge variant="outline" className="font-mono">
                            {cv.codeNormalized || cv.code}
                          </Badge>
                          {cv.reason && (
                            <span className="text-muted-foreground truncate">{cv.reason}</span>
                          )}
                        </div>
                        <Badge variant={cv.isValid ? 'default' : 'destructive'}>
                          {cv.isValid ? t('simulator.couponValid') : t('simulator.couponInvalid')}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Gift Items */}
              {result.giftLines.length > 0 && (
                <div>
                  <h4 className="font-semibold text-xs uppercase text-muted-foreground mb-2">
                    {t('simulator.giftItemsTitle', { count: result.giftLines.length })}
                  </h4>
                  <div className="space-y-1">
                    {result.giftLines.map((g) => {
                      const giftKey = `${g.promotionId}-${g.giftInventoryItemId ?? g.giftVariantId ?? g.giftProductId ?? 'gift'}`
                      const giftDisplay = g.giftProductName
                        ? `${g.giftProductName}${g.giftVariantName ? ` — ${g.giftVariantName}` : ''}${g.giftSku ? ` (${g.giftSku})` : ''} × ${Number(g.giftQuantity)}`
                        : t('simulator.giftItemLabel', {
                            id: g.giftInventoryItemId ?? g.giftVariantId ?? g.giftProductId ?? '?',
                            qty: Number(g.giftQuantity),
                          })
                      return (
                        <div
                          key={giftKey}
                          className="flex items-center justify-between rounded border p-2 text-xs gap-2"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <Gift className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span className="truncate font-medium">{giftDisplay}</span>
                          </span>
                          <Badge variant={g.stockSufficient ? 'default' : 'destructive'}>
                            {g.stockSufficient
                              ? t('simulator.inStockCount', { count: Number(g.stockAvailable) })
                              : t(`giftPolicies.${g.giftPolicyApplied}`, {
                                  defaultValue: g.giftPolicyApplied,
                                })}
                          </Badge>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Rejected Diagnostics */}
              <div>
                <h4 className="font-semibold text-xs uppercase text-muted-foreground mb-2">
                  {t('simulator.rejectedDiagnosticsTitle', {
                    count: result.rejectedPromotions.length,
                  })}
                </h4>
                <div className="space-y-1 max-h-56 overflow-y-auto">
                  {result.rejectedPromotions.map((r) => (
                    <div
                      key={r.promotionId}
                      className="flex items-start gap-2 rounded border p-2 text-xs text-muted-foreground"
                    >
                      <XCircle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-medium text-foreground">{r.code}</span>
                        {r.name ? ` (${r.name})` : ''}: {r.reason}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
