/**
 * Customer & Customer-Group Pricing Rules Tab Component
 * Feature: 022-sales-pricing-channels (US2: T031, T032)
 */

import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { History, Loader2, Plus, Tag, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  createCustomerPricingRuleServerFn,
  deactivateCustomerPricingRuleServerFn,
  getCustomerPricingHistoryServerFn,
  getCustomerPricingLookupsServerFn,
  listCustomerPricingRulesServerFn,
} from '@/modules/pricing/api/customer-pricing.api'
import type { CustomerPricingRuleVersionDTO } from '@/modules/pricing/types/advanced-pricing.types'

interface CustomerPricingTabProps {
  customerId?: string | null
  customerGroupId?: string | null
  title?: string
}

export function CustomerPricingTab({
  customerId,
  customerGroupId,
  title = 'Customer-Specific Pricing Rules',
}: CustomerPricingTabProps) {
  const queryClient = useQueryClient()
  const queryKey = ['customer-pricing-rules', customerId ?? null, customerGroupId ?? null]

  const { data: rules = [], isLoading } = useQuery({
    queryKey,
    queryFn: () =>
      listCustomerPricingRulesServerFn({
        data: {
          customerId: customerId ?? undefined,
          customerGroupId: customerGroupId ?? undefined,
        },
      }),
  })

  const { data: lookups } = useQuery({
    queryKey: ['customer-pricing-lookups'],
    queryFn: () => getCustomerPricingLookupsServerFn(),
  })

  const [openCreate, setOpenCreate] = useState(false)
  const [historyRuleId, setHistoryRuleId] = useState<string | null>(null)

  const [productId, setProductId] = useState('')
  const [productVariantId, setProductVariantId] = useState('ALL')
  const [salesChannelId, setSalesChannelId] = useState('ALL')
  const [unitOfMeasureId, setUnitOfMeasureId] = useState('')
  const [currencyId, setCurrencyId] = useState('')
  const [pricingMethod, setPricingMethod] = useState<
    'FIXED_PRICE' | 'PERCENT_DISCOUNT' | 'FIXED_DISCOUNT'
  >('FIXED_PRICE')
  const [valueInput, setValueInput] = useState('')
  const [minQuantity, setMinQuantity] = useState('1')
  const [priority, setPriority] = useState('10')
  const [notes, setNotes] = useState('')

  const { data: historyEntries = [] } = useQuery<CustomerPricingRuleVersionDTO[]>({
    queryKey: ['customer-pricing-history', historyRuleId],
    queryFn: () =>
      getCustomerPricingHistoryServerFn({ data: { ruleId: historyRuleId! } }),
    enabled: Boolean(historyRuleId),
  })

  const createMutation = useMutation({
    mutationFn: () => {
      const selectedProduct = lookups?.products.find((p) => p.id === productId)
      const resolvedUom = unitOfMeasureId || selectedProduct?.baseUomId || lookups?.uoms[0]?.id || '1'
      const resolvedCurrency = Number(currencyId || lookups?.currencies[0]?.id || 1)

      return createCustomerPricingRuleServerFn({
        data: {
          customerId: customerId ?? null,
          customerGroupId: customerGroupId ?? null,
          salesChannelId: salesChannelId === 'ALL' ? null : salesChannelId,
          productId,
          productVariantId: productVariantId === 'ALL' ? null : productVariantId,
          unitOfMeasureId: resolvedUom,
          currencyId: resolvedCurrency,
          pricingMethod,
          fixedPrice: pricingMethod === 'FIXED_PRICE' ? valueInput : null,
          discountPercent: pricingMethod === 'PERCENT_DISCOUNT' ? valueInput : null,
          discountAmount: pricingMethod === 'FIXED_DISCOUNT' ? valueInput : null,
          minQuantity,
          priority: Number(priority) || 10,
          notes: notes.trim() || null,
          isActive: true,
        },
      })
    },
    onSuccess: async () => {
      toast.success('Pricing rule created')
      setOpenCreate(false)
      setValueInput('')
      setNotes('')
      await queryClient.invalidateQueries({ queryKey })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create pricing rule')
    },
  })

  const deactivateMutation = useMutation({
    mutationFn: (ruleId: string) =>
      deactivateCustomerPricingRuleServerFn({ data: { ruleId } }),
    onSuccess: async () => {
      toast.success('Pricing rule deactivated')
      await queryClient.invalidateQueries({ queryKey })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to deactivate rule')
    },
  })

  const selectedProduct = lookups?.products.find((p) => p.id === productId)

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Tag className="h-4 w-4 text-primary" />
            {title}
          </CardTitle>
          <CardDescription>
            Negotiated fixed prices, percentage discounts, or fixed reductions resolved inside the unified Pricing Engine across Sales and POS.
          </CardDescription>
        </div>
        <PermissionGate
          anyOf={[
            'sales.pricing.customer_specific.create',
            'sales.settings.customer_pricing.manage',
          ]}
        >
          <Button size="sm" onClick={() => setOpenCreate(true)}>
            <Plus className="h-4 w-4 me-1" aria-hidden="true" />
            Add Price Rule
          </Button>
        </PermissionGate>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading customer pricing rules...
          </div>
        ) : rules.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground border rounded-lg border-dashed">
            No custom pricing rules configured yet. Standard price list and customer group rules apply.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product / Variant</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Method &amp; Value</TableHead>
                <TableHead>Min Qty</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-end">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="font-medium">{r.productName ?? `#${r.productId}`}</div>
                    <div className="text-xs text-muted-foreground">
                      {r.variantSku ? `Variant: ${r.variantSku}` : 'All Variants'} • UoM:{' '}
                      {r.unitOfMeasureCode ?? r.unitOfMeasureId}
                    </div>
                  </TableCell>
                  <TableCell>
                    {r.salesChannelName ? (
                      <Badge variant="outline">{r.salesChannelName}</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">All Channels</span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {r.pricingMethod === 'FIXED_PRICE' &&
                      `${r.fixedPrice} ${r.currencyCode ?? ''}`}
                    {r.pricingMethod === 'PERCENT_DISCOUNT' && `-${r.discountPercent}%`}
                    {r.pricingMethod === 'FIXED_DISCOUNT' &&
                      `-${r.discountAmount} ${r.currencyCode ?? ''}`}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{r.minQuantity}</TableCell>
                  <TableCell className="font-mono text-xs">{r.priority}</TableCell>
                  <TableCell>
                    <Badge variant={r.isActive ? 'default' : 'secondary'}>
                      {r.isActive ? `${r.approvalStatus} (v${r.versionNumber})` : 'INACTIVE'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setHistoryRuleId(r.id)}
                        aria-label="Version History"
                        title="Version History"
                      >
                        <History className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      {r.isActive && (
                        <PermissionGate
                          anyOf={[
                            'sales.pricing.customer_specific.delete',
                            'sales.settings.customer_pricing.manage',
                          ]}
                        >
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deactivateMutation.mutate(r.id)}
                            aria-label="Deactivate Rule"
                            title="Deactivate Rule"
                          >
                            <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                          </Button>
                        </PermissionGate>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* Create Rule Dialog */}
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Customer Pricing Rule</DialogTitle>
            <DialogDescription>
              Create a negotiated fixed price or discount rule with immutable version history.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-sm">
            <div className="space-y-1">
              <Label>Product</Label>
              <Select
                value={productId}
                onValueChange={(val) => {
                  setProductId(val)
                  setProductVariantId('ALL')
                  const prod = lookups?.products.find((p) => p.id === val)
                  if (prod) setUnitOfMeasureId(prod.baseUomId)
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select product..." />
                </SelectTrigger>
                <SelectContent>
                  {(lookups?.products ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedProduct && selectedProduct.variants.length > 0 && (
              <div className="space-y-1">
                <Label>Variant (Optional)</Label>
                <Select value={productVariantId} onValueChange={setProductVariantId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Variants (Base Product)</SelectItem>
                    {selectedProduct.variants.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.name} ({v.sku})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Sales Channel</Label>
                <Select value={salesChannelId} onValueChange={setSalesChannelId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Channels</SelectItem>
                    {(lookups?.channels ?? []).map((ch) => (
                      <SelectItem key={ch.id} value={ch.id}>
                        {ch.name} ({ch.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label>Currency</Label>
                <Select
                  value={currencyId || String(lookups?.currencies[0]?.id ?? '')}
                  onValueChange={setCurrencyId}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(lookups?.currencies ?? []).map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.code} — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Pricing Method</Label>
                <Select
                  value={pricingMethod}
                  onValueChange={(v) => setPricingMethod(v as any)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="FIXED_PRICE">Fixed Unit Price</SelectItem>
                    <SelectItem value="PERCENT_DISCOUNT">Percent Discount (%)</SelectItem>
                    <SelectItem value="FIXED_DISCOUNT">Fixed Discount Amount</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>
                  {pricingMethod === 'FIXED_PRICE'
                    ? 'Unit Price'
                    : pricingMethod === 'PERCENT_DISCOUNT'
                      ? 'Discount %'
                      : 'Discount Amount'}
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                  placeholder="e.g. 850.00"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Min Quantity</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={minQuantity}
                  onChange={(e) => setMinQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Priority</Label>
                <Input
                  type="number"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Notes (Optional)</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Negotiated contract reference..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenCreate(false)}>
              Cancel
            </Button>
            <Button
              disabled={!productId || !valueInput || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending && <Loader2 className="h-4 w-4 me-1 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              Save Rule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Immutable Version History Dialog */}
      <Dialog open={Boolean(historyRuleId)} onOpenChange={(o) => !o && setHistoryRuleId(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Customer Rule Version History</DialogTitle>
            <DialogDescription>
              Immutable append-only snapshots of every rule change.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
            {historyEntries.map((h) => (
              <div key={h.id} className="rounded-md border p-2.5 space-y-1">
                <div className="flex items-center justify-between font-medium">
                  <span>
                    v{h.versionNumber} — {h.changeAction}
                  </span>
                  <span className="text-muted-foreground">
                    {new Date(h.createdAt).toLocaleString()}
                  </span>
                </div>
                {h.actorName && (
                  <div className="text-muted-foreground">Actor: {h.actorName}</div>
                )}
                <pre className="text-[11px] bg-muted/50 p-2 rounded overflow-x-auto">
                  {JSON.stringify(h.snapshotPayload, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
