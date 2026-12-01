/**
 * Price List Dashboard Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/PriceListDashboard
 */

import React, { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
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
      setCreateFormError(err.message || 'Failed to create price list')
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
      setLifecycleError(err?.message || 'Action failed')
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
            Price Lists &amp; Pricing Engine
          </h1>
          <p className="text-muted-foreground text-sm">
            Manage commercial selling price lists, effective-dated versions, and centralized pricing rules.
          </p>
        </div>
        <PermissionGate permission="products.price_list.create">
          <div className="flex items-center gap-2">
            <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              New Price List
            </Button>
          </div>
        </PermissionGate>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Active Price Lists</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {priceLists.filter((pl) => pl.status === 'ACTIVE').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Eligible for live channels &amp; orders</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Disabled / Inactive</CardDescription>
            <CardTitle className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {priceLists.filter((pl) => pl.status === 'INACTIVE').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Excluded from resolution &amp; assignment</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Wholesale &amp; B2B Lists</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {priceLists.filter((pl) => pl.type === 'WHOLESALE' || pl.type === 'CUSTOMER').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Commercial accounts &amp; tiers</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Total Master Lists</CardDescription>
            <CardTitle className="text-2xl font-bold">{priceLists.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Across all categories</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by code or name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Filter className="h-3.5 w-3.5" />
                Type:
              </div>
              <div className="w-44">
                <Select value={selectedType} onValueChange={setSelectedType}>
                  <SelectTrigger aria-label="Filter by price list type" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Types</SelectItem>
                    <SelectItem value="RETAIL">Retail</SelectItem>
                    <SelectItem value="WHOLESALE">Wholesale</SelectItem>
                    <SelectItem value="CUSTOMER">Customer Agreement</SelectItem>
                    <SelectItem value="CHANNEL">Channel</SelectItem>
                    <SelectItem value="PROMOTION">Promotion</SelectItem>
                    <SelectItem value="BRANCH">Branch</SelectItem>
                    <SelectItem value="STORE">Store</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-muted-foreground ml-1">
                Status:
              </div>
              <div className="w-36">
                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger aria-label="Filter by price list status" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Disabled (Inactive)</SelectItem>
                    <SelectItem value="ARCHIVED">Archived</SelectItem>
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
                <TableHead>Code &amp; Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Currency</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Active Version</TableHead>
                <TableHead>Scopes</TableHead>
                <TableHead>Override Policy</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    Loading price lists...
                  </TableCell>
                </TableRow>
              ) : filteredLists.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    No price lists match the filter criteria.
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
                            Default
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs font-mono text-muted-foreground">{pl.code}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getTypeBadgeVariant(pl.type)} className="text-xs">
                        {pl.type}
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
                          <CheckCircle2 className="h-3 w-3" /> Active
                        </span>
                      ) : pl.status === 'ARCHIVED' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700">
                          <Archive className="h-3 w-3" /> Archived
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                          <PowerOff className="h-3 w-3" /> Disabled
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
                          Draft ({pl.versionsCount ?? 0})
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-mono text-muted-foreground">
                        {pl.activeAssignmentsCount ?? 0} active
                      </span>
                    </TableCell>
                    <TableCell>
                      {pl.allowManualOverride ? (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
                          <Tag className="h-3 w-3" /> Allowed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <ShieldCheck className="h-3 w-3" /> Locked
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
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
                            Disable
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
                            Enable
                          </Button>
                        )}

                        <Link
                          to="/products/price-lists/$priceListId"
                          params={{ priceListId: pl.id }}
                        >
                          <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs">
                            Manage
                            <ArrowRight className="h-3.5 w-3.5" />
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
                                <Archive className="h-3.5 w-3.5 mr-2" />
                                Archive Price List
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
              <DialogTitle>Create Master Price List</DialogTitle>
              <DialogDescription>
                Define a new price list container. An initial Draft Version 1 will be automatically generated in the chosen currency.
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
                  <Label htmlFor="code">Code (Uppercase)</Label>
                  <Input
                    id="code"
                    placeholder="e.g. WHOLESALE_2026"
                    className="font-mono"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    required
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="currencyId">Initial Version Currency</Label>
                  <Select value={currencyId} onValueChange={setCurrencyId}>
                    <SelectTrigger id="currencyId">
                      <SelectValue placeholder="Select currency..." />
                    </SelectTrigger>
                    <SelectContent>
                      {currencies.length > 0 ? (
                        currencies.map((cur) => (
                          <SelectItem key={cur.id} value={cur.id}>
                            {cur.code} — {cur.name}
                            {cur.isBase ? ' • Base' : ''}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value={baseCurrencyId}>Base Currency (#{baseCurrencyId})</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="name">Display Name</Label>
                <Input
                  id="name"
                  placeholder="e.g. Standard Wholesale Pricing 2026"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="type">Commercial Type</Label>
                <Select
                  value={type}
                  onValueChange={(val) => setType(val as PriceListType)}
                >
                  <SelectTrigger id="type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RETAIL">Retail (Standard counter pricing)</SelectItem>
                    <SelectItem value="WHOLESALE">Wholesale (B2B tier pricing)</SelectItem>
                    <SelectItem value="CUSTOMER">Customer Specific</SelectItem>
                    <SelectItem value="CHANNEL">Sales Channel</SelectItem>
                    <SelectItem value="PROMOTION">Promotional Campaign</SelectItem>
                    <SelectItem value="BRANCH">Branch Level</SelectItem>
                    <SelectItem value="STORE">Store Level</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="description">Description (Optional)</Label>
                <Input
                  id="description"
                  placeholder="Commercial terms and notes..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border p-3 shadow-xs">
                <div className="space-y-0.5">
                  <Label htmlFor="allowManualOverride">Allow Cashier Price Override</Label>
                  <p className="text-xs text-muted-foreground">
                    Permits authorized operators to alter resolved prices at POS.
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
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Creating...' : 'Create Price List'}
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
