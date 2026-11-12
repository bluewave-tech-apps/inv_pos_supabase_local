/**
 * Sales Order Wizard with Multi-Warehouse Line Allocation
 * Feature: 010-transactions-management (US2: T026)
 */

import React, { useState } from 'react';
import Decimal from 'decimal.js';
import { Plus, Trash2, Warehouse, CheckCircle2, FileText, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export interface SalesOrderWizardLine {
  inventoryItemId: string;
  warehouseId: string;
  orderedQuantity: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
  priceListId?: string | null;
  priceListVersionId?: string | null;
  priceListCode?: string | null;
  priceListName?: string | null;
  priceSource?: string | null;
  pricingSnapshot?: any | null;
}

interface SalesOrderWizardProps {
  customers: Array<{ id: string; name: string; code: string }>;
  branches: Array<{ id: string; name: string }>;
  warehouses: Array<{ id: string; name: string; isCentral?: boolean }>;
  items: Array<{ id: string; name: string; sku: string; defaultPrice?: string }>;
  isSubmitting: boolean;
  onSubmitOrder: (payload: {
    customerId: string;
    branchId: string;
    deliveryDate?: string;
    notes?: string;
    lines: SalesOrderWizardLine[];
  }) => Promise<void>;
  onCancel?: () => void;
}

export function SalesOrderWizard({
  customers,
  branches,
  warehouses,
  items,
  isSubmitting,
  onSubmitOrder,
  onCancel,
}: SalesOrderWizardProps) {
  const [customerId, setCustomerId] = useState(customers[0]?.id || '');
  const [branchId, setBranchId] = useState(branches[0]?.id || '');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<SalesOrderWizardLine[]>([
    {
      inventoryItemId: items[0]?.id || '',
      warehouseId: warehouses[0]?.id || '',
      orderedQuantity: '10.0000',
      unitPrice: items[0]?.defaultPrice || '100.0000',
      discountPercent: '0.00',
      taxRate: '10.00',
    },
  ]);

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        inventoryItemId: items[0]?.id || '',
        warehouseId: warehouses[0]?.id || '',
        orderedQuantity: '1.0000',
        unitPrice: items[0]?.defaultPrice || '100.0000',
        discountPercent: '0.00',
        taxRate: '10.00',
      },
    ]);
  };

  const updateLine = (idx: number, patch: Partial<SalesOrderWizardLine>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const removeLine = (idx: number) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const grandTotal = lines.reduce((acc, l) => {
    const qty = new Decimal(l.orderedQuantity || '0');
    const price = new Decimal(l.unitPrice || '0');
    const discPct = new Decimal(l.discountPercent || '0');
    const taxPct = new Decimal(l.taxRate || '0');
    const gross = qty.times(price);
    const disc = gross.times(discPct).dividedBy(100);
    const taxable = Decimal.max(0, gross.minus(disc));
    const tax = taxable.times(taxPct).dividedBy(100);
    return acc.plus(taxable.plus(tax));
  }, new Decimal(0));

  return (
    <Card className="shadow-sm">
      <CardHeader className="border-b">
        <CardTitle className="text-lg flex items-center gap-2">
          <FileText className="w-5 h-5 text-primary" />
          Create Multi-Warehouse Sales Order
        </CardTitle>
      </CardHeader>

      <CardContent className="p-4 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-medium block mb-1">Customer *</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full h-9 rounded-md border bg-background px-3 text-xs"
            >
              <option value="">Select Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Branch *</label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full h-9 rounded-md border bg-background px-3 text-xs"
            >
              <option value="">Select Branch</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-medium block mb-1">Expected Delivery Date</label>
            <Input
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </div>

        {/* Multi-Warehouse Allocation Lines */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold flex items-center gap-1.5">
              <Warehouse className="w-4 h-4 text-primary" />
              Order Lines & Split Warehouse Allocation
            </h4>
            <Button type="button" variant="outline" size="sm" onClick={addLine}>
              <Plus className="w-3.5 h-3.5 mr-1" />
              Add Warehouse Allocation Line
            </Button>
          </div>

          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg border bg-muted/20 grid grid-cols-12 gap-2 items-end"
              >
                <div className="col-span-3">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Product / Item
                  </label>
                  <select
                    value={line.inventoryItemId}
                    onChange={(e) => updateLine(idx, { inventoryItemId: e.target.value })}
                    className="w-full h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="">Select Item</option>
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.sku} — {it.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-3">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Fulfillment Warehouse
                  </label>
                  <select
                    value={line.warehouseId}
                    onChange={(e) => updateLine(idx, { warehouseId: e.target.value })}
                    className="w-full h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="">Select Warehouse</option>
                    {warehouses.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name} {wh.isCentral ? '(Central)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="text-[11px] text-muted-foreground block mb-1">Qty</label>
                  <Input
                    type="number"
                    min="0.01"
                    step="1"
                    value={line.orderedQuantity}
                    onChange={(e) => updateLine(idx, { orderedQuantity: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] text-muted-foreground block">
                      Unit Price ($)
                    </label>
                    {line.priceListCode && (
                      <Badge variant="outline" className="text-[9px] px-1 py-0 h-3.5">
                        {line.priceListCode}
                      </Badge>
                    )}
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.unitPrice}
                    onChange={(e) => updateLine(idx, { unitPrice: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="col-span-1">
                  <label className="text-[11px] text-muted-foreground block mb-1">Tax %</label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={line.taxRate}
                    onChange={(e) => updateLine(idx, { taxRate: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="col-span-1 flex justify-end">
                  {lines.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeLine(idx)}
                      className="h-8 w-8 p-0 text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t">
          <div className="text-sm font-bold">
            Estimated Order Total:{' '}
            <span className="text-primary">${grandTotal.toFixed(2)}</span>
          </div>

          <div className="flex items-center gap-2">
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button
              disabled={isSubmitting || !customerId || !branchId}
              onClick={() =>
                onSubmitOrder({
                  customerId,
                  branchId,
                  deliveryDate: deliveryDate || undefined,
                  notes: notes || undefined,
                  lines,
                })
              }
            >
              <CheckCircle2 className="w-4 h-4 mr-2" />
              {isSubmitting ? 'Creating Order...' : 'Save Sales Order'}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

