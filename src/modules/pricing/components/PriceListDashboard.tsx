/**
 * Price List Dashboard Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/PriceListDashboard
 */

import React, { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  Plus,
  Search,
  Filter,
  BadgePercent,
  CheckCircle2,
  Archive,
  Layers,
  ArrowRight,
  ShieldCheck,
  Tag,
  Power,
  PowerOff,
  MoreHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  PriceListToggleStatusModal,
  type PriceListLifecycleAction,
} from './PriceListToggleStatusModal'
import type { PriceListDTO, PriceListType } from '../types/pricing.types'

export interface PricingCurrencyOption {
  id: string
  code: string
  name: string
  symbol?: string | null
  isBase?: boolean
}

interface PriceListDashboardProps {
  priceLists: PriceListDTO[]
  currencies?: PricingCurrencyOption[]
  baseCurrencyId?: string
  isLoading?: boolean
  companyId: string
  onCreatePriceList: (data: {
    code: string
    name: string
    description?: string
    type: PriceListType
    currencyId: string
    allowManualOverride: boolean
  }) => Promise<void>
  onArchivePriceList: (id: string) => Promise<void>
  onActivatePriceList: (id: string) => Promise<void>
  onDeactivatePriceList: (id: string) => Promise<void>
}

export function PriceListDashboard({
  priceLists,
  currencies = [],
  baseCurrencyId = '1',
  isLoading,
  onCreatePriceList,
  onArchivePriceList,
  onActivatePriceList,
  onDeactivatePriceList,
}: PriceListDashboardProps) {
  const { t } = useTranslation('pricing')
  const { hasPermission } = useAuthorization()
  const canEnable = hasPermission('products.price_list.activate')
  const canDisable = hasPermission('products.price_list.deactivate')
  const canArchive = hasPermission('products.price_list.archive')

  const [searchTerm, setSearchTerm] = useState('')
  const [selectedType, setSelectedType] = useState<string>('ALL')
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL')
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [createFormError, setCreateFormError] = useState<string | null>(null)

  const [lifecycleModal, setLifecycleModal] = useState<{
    priceList: PriceListDTO | null
    action: PriceListLifecycleAction | null
  }>({ priceList: null, action: null })
  const [isLifecyclePending, setIsLifecyclePending] = useState(false)
  const [lifecycleError, setLifecycleError] = useState<string | null>(null)

  // Create Form state
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<PriceListType>('RETAIL')
  const [currencyId, setCurrencyId] = useState(baseCurrencyId)
  const [allowManualOverride, setAllowManualOverride] = useState(false)

  useEffect(() => {
    setCurrencyId(baseCurrencyId)
  }, [baseCurrencyId])

  const filteredLists = priceLists.filter((pl) => {
    const matchesSearch =
      pl.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      pl.code.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = selectedType === 'ALL' || pl.type === selectedType
    const matchesStatus = selectedStatus === 'ALL' || pl.status === selectedStatus
    return matchesSearch && matchesType && matchesStatus
  })

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateFormError(null)
    setIsSubmitting(true)
    try {
      await onCreatePriceList({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || undefined,
        type,
        currencyId: currencyId || baseCurrencyId,
        allowManualOverride,
      })
      setIsCreateOpen(false)
      setCode('')
      setName('')
      setDescription('')
      setCurrencyId(baseCurrencyId)
      setAllowManualOverride(false)
    } catch (err: any) {
      setCreateFormError(err.message || t('dashboard.errCreate'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmLifecycle = async () => {
    if (!lifecycleModal.priceList || !lifecycleModal.action) return
    setLifecycleError(null)
    setIsLifecyclePending(true)
    try {
      const targetId = lifecycleModal.priceList.id
      if (lifecycleModal.action === 'enable') {
        await onActivatePriceList(targetId)
      } else if (lifecycleModal.action === 'disable') {
        await onDeactivatePriceList(targetId)
      } else {
        await onArchivePriceList(targetId)
      }
      setLifecycleModal({ priceList: null, action: null })
    } catch (err: any) {
      setLifecycleError(err?.message || t('dashboard.errAction'))
    } finally {
      setIsLifecyclePending(false)
    }
  }

  const getTypeBadgeVariant = (plType: PriceListType) => {
    switch (plType) {
      case 'RETAIL':
        return 'default'
      case 'WHOLESALE':
        return 'secondary'
      case 'CUSTOMER':
        return 'outline'
      case 'PROMOTION':
        return 'destructive'
      default:
        return 'secondary'
    }
  }

  return (
    <div className="space-y-6">
      {/* Header and Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BadgePercent className="h-7 w-7 text-primary" />
            {t('dashboard.headerTitle')}
          </h1>
          <p className="text-muted-foreground text-sm">
            {t('dashboard.headerSubtitle')}
          </p>
        </div>
        <PermissionGate permission="products.price_list.create">
          <div className="flex items-center gap-2">
            <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              {t('priceLists.newList')}
            </Button>
          </div>
        </PermissionGate>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">{t('dashboard.kpiActiveTitle')}</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {priceLists.filter((pl) => pl.status === 'ACTIVE').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t('dashboard.kpiActiveDesc')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">{t('dashboard.kpiDisabledTitle')}</CardDescription>
            <CardTitle className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {priceLists.filter((pl) => pl.status === 'INACTIVE').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t('dashboard.kpiDisabledDesc')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">{t('dashboard.kpiWholesaleTitle')}</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {priceLists.filter((pl) => pl.type === 'WHOLESALE' || pl.type === 'CUSTOMER').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t('dashboard.kpiWholesaleDesc')}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">{t('dashboard.kpiTotalTitle')}</CardDescription>
            <CardTitle className="text-2xl font-bold">{priceLists.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">{t('dashboard.kpiTotalDesc')}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-80">
              <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('dashboard.searchPlaceholder')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="ps-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Filter className="h-3.5 w-3.5" />
                {t('dashboard.filterTypeLabel')}
              </div>
              <div className="w-44">
                <Select value={selectedType} onValueChange={setSelectedType}>
                  <SelectTrigger aria-label={t('dashboard.filterTypeAria')} className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">{t('dashboard.allTypes')}</SelectItem>
                    <SelectItem value="RETAIL">{t('types.RETAIL')}</SelectItem>
                    <SelectItem value="WHOLESALE">{t('types.WHOLESALE')}</SelectItem>
                    <SelectItem value="CUSTOMER">{t('types.CUSTOMER')}</SelectItem>
                    <SelectItem value="CHANNEL">{t('types.CHANNEL')}</SelectItem>
                    <SelectItem value="PROMOTION">{t('types.PROMOTION')}</SelectItem>
                    <SelectItem value="BRANCH">{t('types.BRANCH')}</SelectItem>
                    <SelectItem value="STORE">{t('types.STORE')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-muted-foreground ms-1">
                {t('dashboard.filterStatusLabel')}
              </div>
              <div className="w-36">
                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger aria-label={t('dashboard.filterStatusAria')} className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">{t('dashboard.allStatuses')}</SelectItem>
                    <SelectItem value="ACTIVE">{t('routes.details.statusActive')}</SelectItem>
                    <SelectItem value="INACTIVE">{t('routes.details.statusDisabled')}</SelectItem>
                    <SelectItem value="ARCHIVED">{t('routes.details.statusArchived')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Price Lists Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('dashboard.colCodeName')}</TableHead>
                <TableHead>{t('dashboard.colType')}</TableHead>
                <TableHead>{t('dashboard.colCurrency')}</TableHead>
                <TableHead>{t('dashboard.colStatus')}</TableHead>
                <TableHead>{t('dashboard.colActiveVersion')}</TableHead>
                <TableHead>{t('dashboard.colScopes')}</TableHead>
                <TableHead>{t('dashboard.colOverridePolicy')}</TableHead>
                <TableHead className="text-end">{t('dashboard.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    {t('dashboard.loading')}
                  </TableCell>
                </TableRow>
              ) : filteredLists.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    {t('dashboard.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                filteredLists.map((pl) => (
                  <TableRow key={pl.id} className="hover:bg-muted/50">
                    <TableCell>
                      <div className="font-semibold text-foreground flex items-center gap-2 flex-wrap">
                        <Link
                          to="/products/price-lists/$priceListId"
                          params={{ priceListId: pl.id }}
                          className="hover:underline"
                        >
                          {pl.name}
                        </Link>
                        {pl.isDefault && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                          >
                            {t('dashboard.defaultBadge')}
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs font-mono text-muted-foreground">{pl.code}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getTypeBadgeVariant(pl.type)} className="text-xs">
                        {t(`types.${pl.type}`, { defaultValue: pl.type })}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {pl.currencyCode ?? '—'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {pl.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 className="h-3 w-3" /> {t('routes.details.statusActive')}
                        </span>
                      ) : pl.status === 'ARCHIVED' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full border border-border">
                          <Archive className="h-3 w-3" /> {t('routes.details.statusArchived')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                          <PowerOff className="h-3 w-3" /> {t('dashboard.statusDisabled')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      {pl.activeVersionNumber ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                          <Layers className="h-3 w-3" /> v{pl.activeVersionNumber}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">
                          {t('dashboard.draftCount', { count: pl.versionsCount ?? 0 })}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-mono text-muted-foreground">
                        {t('dashboard.activeScopesCount', { count: pl.activeAssignmentsCount ?? 0 })}
                      </span>
                    </TableCell>
                    <TableCell>
                      {pl.allowManualOverride ? (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
                          <Tag className="h-3 w-3" /> {t('dashboard.overrideAllowed')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <ShieldCheck className="h-3 w-3" /> {t('dashboard.overrideLocked')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex items-center justify-end gap-1.5">
                        {pl.status === 'ACTIVE' && canDisable && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 text-xs text-amber-700 dark:text-amber-300 border-amber-300/70 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                            onClick={() => {
                              setLifecycleError(null)
                              setLifecycleModal({ priceList: pl, action: 'disable' })
                            }}
                          >
                            <PowerOff className="h-3.5 w-3.5" />
                            {t('dashboard.disableBtn')}
                          </Button>
                        )}

                        {pl.status !== 'ACTIVE' && canEnable && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 text-xs text-emerald-700 dark:text-emerald-300 border-emerald-300/70 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                            onClick={() => {
                              setLifecycleError(null)
                              setLifecycleModal({ priceList: pl, action: 'enable' })
                            }}
                          >
                            <Power className="h-3.5 w-3.5" />
                            {t('dashboard.enableBtn')}
                          </Button>
                        )}

                        <Link
                          to="/products/price-lists/$priceListId"
                          params={{ priceListId: pl.id }}
                        >
                          <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs">
                            {t('dashboard.manageBtn')}
                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                          </Button>
                        </Link>

                        {pl.status !== 'ARCHIVED' && canArchive && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                className="text-rose-600 dark:text-rose-400 cursor-pointer"
                                onClick={() => {
                                  setLifecycleError(null)
                                  setLifecycleModal({ priceList: pl, action: 'archive' })
                                }}
                              >
                                <Archive className="h-3.5 w-3.5 me-2" />
                                {t('dashboard.archiveMenuItem')}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Price List Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <form onSubmit={handleCreateSubmit}>
            <DialogHeader>
              <DialogTitle>{t('dashboard.createTitle')}</DialogTitle>
              <DialogDescription>
                {t('dashboard.createDesc')}
              </DialogDescription>
            </DialogHeader>

            {createFormError && (
              <div className="mt-3 p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-md text-xs">
                {createFormError}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="code">{t('dashboard.codeLabel')}</Label>
                  <Input
                    id="code"
                    placeholder={t('dashboard.codePlaceholder')}
                    className="font-mono"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    required
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="currencyId">{t('dashboard.currencyLabel')}</Label>
                  <Select value={currencyId} onValueChange={setCurrencyId}>
                    <SelectTrigger id="currencyId">
                      <SelectValue placeholder={t('dashboard.selectCurrencyPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {currencies.length > 0 ? (
                        currencies.map((cur) => (
                          <SelectItem key={cur.id} value={cur.id}>
                            {cur.code} — {cur.name}
                            {cur.isBase ? t('dashboard.baseSuffix') : ''}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value={baseCurrencyId}>
                          {t('dashboard.baseCurrencyFallback', { id: baseCurrencyId })}
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="name">{t('dashboard.nameLabel')}</Label>
                <Input
                  id="name"
                  placeholder={t('dashboard.namePlaceholder')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="type">{t('dashboard.typeLabel')}</Label>
                <Select
                  value={type}
                  onValueChange={(val) => setType(val as PriceListType)}
                >
                  <SelectTrigger id="type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RETAIL">{t('dashboard.typeOptions.RETAIL')}</SelectItem>
                    <SelectItem value="WHOLESALE">{t('dashboard.typeOptions.WHOLESALE')}</SelectItem>
                    <SelectItem value="CUSTOMER">{t('dashboard.typeOptions.CUSTOMER')}</SelectItem>
                    <SelectItem value="CHANNEL">{t('dashboard.typeOptions.CHANNEL')}</SelectItem>
                    <SelectItem value="PROMOTION">{t('dashboard.typeOptions.PROMOTION')}</SelectItem>
                    <SelectItem value="BRANCH">{t('dashboard.typeOptions.BRANCH')}</SelectItem>
                    <SelectItem value="STORE">{t('dashboard.typeOptions.STORE')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="description">{t('dashboard.descOptionalLabel')}</Label>
                <Input
                  id="description"
                  placeholder={t('dashboard.descPlaceholder')}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border p-3 shadow-xs">
                <div className="space-y-0.5">
                  <Label htmlFor="allowManualOverride">{t('dashboard.allowOverrideLabel')}</Label>
                  <p className="text-xs text-muted-foreground">
                    {t('dashboard.allowOverrideDesc')}
                  </p>
                </div>
                <Switch
                  id="allowManualOverride"
                  checked={allowManualOverride}
                  onCheckedChange={setAllowManualOverride}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                disabled={isSubmitting}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t('dashboard.creating') : t('dashboard.createBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Enable / Disable / Archive Confirmation Modal */}
      <PriceListToggleStatusModal
        open={Boolean(lifecycleModal.priceList && lifecycleModal.action)}
        priceList={lifecycleModal.priceList}
        action={lifecycleModal.action}
        isPending={isLifecyclePending}
        errorMessage={lifecycleError}
        onClose={() => setLifecycleModal({ priceList: null, action: null })}
        onConfirm={handleConfirmLifecycle}
      />
    </div>
  )
}
