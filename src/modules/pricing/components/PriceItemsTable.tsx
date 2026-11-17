/**
 * Price Items Table & Management Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/PriceItemsTable
 */

import React, { useState } from 'react'
import {
  Search,
  Plus,
  Layers,
  Edit2,
  Trash2,
  Lock,
  Tag,
  CheckCircle2,
  AlertCircle,
  Download,
  UploadCloud,
  Calculator,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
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
import { QuantityTiersModal } from './QuantityTiersModal'
import { BulkImportDialog } from './BulkImportDialog'
import { CostPriceAdvisorModal } from './CostPriceAdvisorModal'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { exportPriceListServerFn } from '../api/price-items.api'
import type { PriceListItemDTO, PriceListVersionDTO } from '../types/pricing.types'
import type { QuantityTierInput } from '../schemas/price-item.schema'

interface PriceItemsTableProps {
  version: PriceListVersionDTO
  items: PriceListItemDTO[]
  isLoading?: boolean
  onAddItem: (data: {
    productId: string
    productVariantId?: string | null
    unitOfMeasureId: string
    unitPrice: string
  }) => Promise<void>
  onUpdateItem: (id: string, data: { unitPrice: string }) => Promise<void>
  onDeleteItem: (id: string) => Promise<void>
  onSaveTiers: (itemId: string, tiers: QuantityTierInput[]) => Promise<void>
}

export function PriceItemsTable({
  version,
  items,
  isLoading,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onSaveTiers,
}: PriceItemsTableProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [activeTierModalItem, setActiveTierModalItem] = useState<PriceListItemDTO | null>(null)
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<PriceListItemDTO | null>(null)
  const [editPrice, setEditPrice] = useState('')
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [isAdvisorOpen, setIsAdvisorOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const handleExport = async () => {
    setIsExporting(true)
    try {
      const res = await exportPriceListServerFn({ data: { versionId: version.id } })
      const blob = new Blob([res.csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', res.filename)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (err: any) {
      alert(err.message || 'Export failed')
    } finally {
      setIsExporting(false)
    }
  }

  // Add form fields
  const [productId, setProductId] = useState('')
  const [variantId, setVariantId] = useState('')
  const [unitOfMeasureId, setUnitOfMeasureId] = useState('1')
  const [unitPrice, setUnitPrice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const isImmutable = version.status === 'PUBLISHED' || version.status === 'RETIRED'

  const filteredItems = items.filter((item) => {
    const q = searchTerm.toLowerCase()
    return (
      (item.productName && item.productName.toLowerCase().includes(q)) ||
      (item.productCode && item.productCode.toLowerCase().includes(q)) ||
      (item.sku && item.sku.toLowerCase().includes(q)) ||
      (item.variantName && item.variantName.toLowerCase().includes(q))
    )
  })

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setIsSubmitting(true)
    try {
      await onAddItem({
        productId: productId.trim(),
        productVariantId: variantId.trim() || null,
        unitOfMeasureId: unitOfMeasureId.trim(),
        unitPrice: parseFloat(unitPrice).toFixed(4),
      })
      setIsAddOpen(false)
      setProductId('')
      setVariantId('')
      setUnitPrice('')
    } catch (err: any) {
      setFormError(err.message || 'Failed to add price item')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingItem) return
    setFormError(null)
    setIsSubmitting(true)
    try {
      await onUpdateItem(editingItem.id, {
        unitPrice: parseFloat(editPrice).toFixed(4),
      })
      setIsEditOpen(false)
      setEditingItem(null)
    } catch (err: any) {
      setFormError(err.message || 'Failed to update item price')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Immutability Banner */}
      {isImmutable && (
        <div className="flex items-center gap-2 p-3 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 text-xs font-medium">
          <Lock className="h-4 w-4 text-slate-500 shrink-0" />
          <span>
            This version is {version.status}. Prices and volume tiers are permanently immutable and cannot be altered or removed.
          </span>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search items by SKU, barcode, name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <PermissionGate permission="products.price_list.items.export">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={isExporting}
              className="gap-1.5 h-8 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> {isExporting ? 'Exporting...' : 'Export CSV'}
            </Button>
          </PermissionGate>

          {!isImmutable && (
            <>
              <PermissionGate permission="products.pricing.cost_suggestion.view">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsAdvisorOpen(true)}
                  className="gap-1.5 h-8 text-xs"
                >
                  <Calculator className="h-3.5 w-3.5" /> Price Advisor
                </Button>
              </PermissionGate>
              <PermissionGate permission="products.price_list.items.import">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsImportOpen(true)}
                  className="gap-1.5 h-8 text-xs"
                >
                  <UploadCloud className="h-3.5 w-3.5" /> Bulk Import
                </Button>
              </PermissionGate>
              <PermissionGate permission="products.price_list.items.create">
                <Button
                  size="sm"
                  onClick={() => setIsAddOpen(true)}
                  className="gap-1.5 h-8 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Price
                </Button>
              </PermissionGate>
            </>
          )}
        </div>
      </div>

      {/* Items Table */}
      <div className="border rounded-lg bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product & Variant</TableHead>
              <TableHead>SKU / Barcode</TableHead>
              <TableHead>UOM</TableHead>
              <TableHead>Base Unit Price</TableHead>
              <TableHead>Volume Tiers</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                  Loading price items...
                </TableCell>
              </TableRow>
            ) : filteredItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                  No prices defined in this version.
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((item) => {
                const tierCount = item.quantityTiers?.length ?? 0
                const isVariantOverride = Boolean(item.productVariantId)

                return (
                  <TableRow key={item.id} className="hover:bg-muted/40">
                    <TableCell>
                      <div className="font-semibold text-xs text-foreground">
                        {item.productName || `Product #${item.productId}`}
                      </div>
                      {isVariantOverride && (
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Badge variant="outline" className="text-[10px] text-primary border-primary/30">
                            Variant: {item.variantName || item.variantCode || `#${item.productVariantId}`}
                          </Badge>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {item.sku || '—'}
                    </TableCell>
                    <TableCell className="text-xs">
                      {item.unitOfMeasureCode || item.unitOfMeasureName || `#${item.unitOfMeasureId}`}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono font-bold text-xs text-foreground">
                        ${item.unitPrice}
                      </span>
                    </TableCell>
                    <TableCell>
                      <PermissionGate
                        permission="products.price_list.tiers.manage"
                        fallback={
                          <span className="text-xs text-muted-foreground">
                            {tierCount} {tierCount === 1 ? 'tier' : 'tiers'}
                          </span>
                        }
                      >
                        {tierCount > 0 ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-6 text-[11px] gap-1 px-2 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            onClick={() => setActiveTierModalItem(item)}
                          >
                            <Layers className="h-3 w-3" />
                            {tierCount} {tierCount === 1 ? 'tier' : 'tiers'}
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 text-[11px] text-muted-foreground hover:text-foreground px-2"
                            onClick={() => setActiveTierModalItem(item)}
                            disabled={isImmutable}
                          >
                            + Add tiers
                          </Button>
                        )}
                      </PermissionGate>
                    </TableCell>
                    <TableCell className="text-right">
                      {!isImmutable ? (
                        <div className="flex items-center justify-end gap-1">
                          <PermissionGate permission="products.price_list.items.update">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              onClick={() => {
                                setEditingItem(item)
                                setEditPrice(item.unitPrice)
                                setIsEditOpen(true)
                              }}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                          </PermissionGate>
                          <PermissionGate permission="products.price_list.items.delete">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                              onClick={() => onDeleteItem(item.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </PermissionGate>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic flex items-center justify-end gap-1">
                          <Lock className="h-3 w-3" /> Locked
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add Price Item Dialog */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <form onSubmit={handleAddSubmit}>
            <DialogHeader>
              <DialogTitle>Add Item Price</DialogTitle>
              <DialogDescription>
                Add base product selling price or variant-specific override.
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
                {formError}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="productId">Product ID</Label>
                <Input
                  id="productId"
                  placeholder="e.g. 1"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="variantId">Variant ID (Optional for override)</Label>
                <Input
                  id="variantId"
                  placeholder="Leave empty for base product price"
                  value={variantId}
                  onChange={(e) => setVariantId(e.target.value)}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="unitOfMeasureId">Unit of Measure ID</Label>
                <Input
                  id="unitOfMeasureId"
                  placeholder="e.g. 1"
                  value={unitOfMeasureId}
                  onChange={(e) => setUnitOfMeasureId(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="unitPrice">Unit Selling Price</Label>
                <Input
                  id="unitPrice"
                  type="number"
                  step="0.0001"
                  min="0"
                  placeholder="e.g. 45.0000"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Adding...' : 'Add Item Price'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Price Item Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <form onSubmit={handleEditSubmit}>
            <DialogHeader>
              <DialogTitle>Edit Unit Price</DialogTitle>
              <DialogDescription>
                {editingItem?.productName} ({editingItem?.unitOfMeasureCode})
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="editPrice">Unit Selling Price</Label>
                <Input
                  id="editPrice"
                  type="number"
                  step="0.0001"
                  min="0"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Save Price'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quantity Tiers Modal */}
      <QuantityTiersModal
        item={activeTierModalItem}
        isOpen={Boolean(activeTierModalItem)}
        onClose={() => setActiveTierModalItem(null)}
        onSave={async (tiers) => {
          if (activeTierModalItem) {
            await onSaveTiers(activeTierModalItem.id, tiers)
          }
        }}
      />

      {/* Bulk Import Modal */}
      <BulkImportDialog
        versionId={version.id}
        versionStatus={version.status}
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        onImportComplete={() => {
          setIsImportOpen(false)
          window.location.reload()
        }}
      />

      {/* Cost-Based Price Advisor Modal */}
      <CostPriceAdvisorModal
        versionId={version.id}
        versionStatus={version.status}
        open={isAdvisorOpen}
        onOpenChange={setIsAdvisorOpen}
        onApplied={() => {
          setIsAdvisorOpen(false)
          window.location.reload()
        }}
      />
    </div>
  )
}
