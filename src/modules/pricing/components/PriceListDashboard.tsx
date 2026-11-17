/**
 * Price List Dashboard Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/PriceListDashboard
 */

import React, { useState } from 'react'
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
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type { PriceListDTO, PriceListType, PriceListStatus } from '../types/pricing.types'

interface PriceListDashboardProps {
  priceLists: PriceListDTO[]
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
}

export function PriceListDashboard({
  priceLists,
  isLoading,
  companyId,
  onCreatePriceList,
  onArchivePriceList,
  onActivatePriceList,
}: PriceListDashboardProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedType, setSelectedType] = useState<string>('ALL')
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL')
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [createFormError, setCreateFormError] = useState<string | null>(null)

  // Form state
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<PriceListType>('RETAIL')
  const [currencyId, setCurrencyId] = useState('1')
  const [allowManualOverride, setAllowManualOverride] = useState(false)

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
        currencyId,
        allowManualOverride,
      })
      setIsCreateOpen(false)
      setCode('')
      setName('')
      setDescription('')
      setAllowManualOverride(false)
    } catch (err: any) {
      setCreateFormError(err.message || 'Failed to create price list')
    } finally {
      setIsSubmitting(false)
    }
  }

  const getTypeBadgeVariant = (type: PriceListType) => {
    switch (type) {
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
            Price Lists & Pricing Engine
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
            <CardTitle className="text-2xl font-bold text-emerald-600">
              {priceLists.filter((pl) => pl.status === 'ACTIVE').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">In production use</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Retail & POS Lists</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {priceLists.filter((pl) => pl.type === 'RETAIL' || pl.type === 'STORE').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Direct counter selling</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Wholesale & B2B Lists</CardDescription>
            <CardTitle className="text-2xl font-bold">
              {priceLists.filter((pl) => pl.type === 'WHOLESALE' || pl.type === 'CUSTOMER').length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Commercial accounts & tiers</p>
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
              <select
                aria-label="Filter by price list type"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-hidden"
              >
                <option value="ALL">All Types</option>
                <option value="RETAIL">Retail</option>
                <option value="WHOLESALE">Wholesale</option>
                <option value="CUSTOMER">Customer Agreement</option>
                <option value="CHANNEL">Channel</option>
                <option value="PROMOTION">Promotion</option>
                <option value="BRANCH">Branch</option>
                <option value="STORE">Store</option>
              </select>

              <div className="flex items-center gap-1.5 text-xs text-muted-foreground ml-2">
                Status:
              </div>
              <select
                aria-label="Filter by price list status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus:outline-hidden"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Price Lists Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code & Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Active Version</TableHead>
                <TableHead>Versions</TableHead>
                <TableHead>Override Policy</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                    Loading price lists...
                  </TableCell>
                </TableRow>
              ) : filteredLists.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                    No price lists match the filter criteria.
                  </TableCell>
                </TableRow>
              ) : (
                filteredLists.map((pl) => (
                  <TableRow key={pl.id} className="hover:bg-muted/50">
                    <TableCell>
                      <div className="font-semibold text-foreground flex items-center gap-2">
                        {pl.name}
                        {pl.isDefault && (
                          <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200">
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
                      {pl.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="h-3 w-3" /> Active
                        </span>
                      ) : pl.status === 'ARCHIVED' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-slate-50 px-2 py-0.5 rounded-full border border-slate-200">
                          <Archive className="h-3 w-3" /> Archived
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          Inactive
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      {pl.activeVersionNumber ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                          <Layers className="h-3 w-3" /> Version {pl.activeVersionNumber}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">None published</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="text-xs font-medium text-muted-foreground">
                        {pl.versionsCount ?? 0} {pl.versionsCount === 1 ? 'version' : 'versions'}
                      </span>
                    </TableCell>
                    <TableCell>
                      {pl.allowManualOverride ? (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                          <Tag className="h-3 w-3" /> Allowed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <ShieldCheck className="h-3 w-3" /> Locked
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to="/products/price-lists/$priceListId"
                          params={{ priceListId: pl.id }}
                        >
                          <Button variant="ghost" size="sm" className="h-8 gap-1">
                            Manage
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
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
        <DialogContent className="sm:max-w-[500px]">
          <form onSubmit={handleCreateSubmit}>
            <DialogHeader>
              <DialogTitle>Create Master Price List</DialogTitle>
              <DialogDescription>
                Define a new price list container. An initial Draft Version 1 will be automatically generated.
              </DialogDescription>
            </DialogHeader>

            {createFormError && (
              <div className="mt-3 p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-md text-xs">
                {createFormError}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="code">Code (Uppercase alphanumeric)</Label>
                <Input
                  id="code"
                  placeholder="e.g. WHOLESALE_2026"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="name">Display Name</Label>
                <Input
                  id="name"
                  placeholder="e.g. Standard Wholesale Pricing 2026"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="type">Commercial Type</Label>
                <select
                  id="type"
                  value={type}
                  onChange={(e) => setType(e.target.value as PriceListType)}
                  className="h-10 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus:outline-hidden"
                >
                  <option value="RETAIL">Retail (Standard counter pricing)</option>
                  <option value="WHOLESALE">Wholesale (B2B tier pricing)</option>
                  <option value="CUSTOMER">Customer Specific</option>
                  <option value="CHANNEL">Sales Channel</option>
                  <option value="PROMOTION">Promotional Campaign</option>
                  <option value="BRANCH">Branch Level</option>
                  <option value="STORE">Store Level</option>
                </select>
              </div>

              <div className="grid gap-2">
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
    </div>
  )
}
