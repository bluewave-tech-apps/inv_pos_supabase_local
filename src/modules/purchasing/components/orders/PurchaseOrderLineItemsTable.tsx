/**
 * Purchase Order Line Items Table Component
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/PurchaseOrderLineItemsTable
 */

import React, { useState } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Trash2, Plus, ShieldCheck, Tag } from 'lucide-react';
import type { DraftPOLine } from '../../stores/purchase-order.store';

interface PurchaseOrderLineItemsTableProps {
  lines: DraftPOLine[];
  onAddLine?: (line: Omit<DraftPOLine, 'lineNumber'>) => void;
  onRemoveLine?: (index: number) => void;
  isReadOnly?: boolean;
  currencyCode?: string;
}

export const PurchaseOrderLineItemsTable: React.FC<PurchaseOrderLineItemsTableProps> = ({
  lines,
  onAddLine,
  onRemoveLine,
  isReadOnly = false,
  currencyCode = 'EGP',
}) => {
  // Modal / form state for adding a line
  const [showAddForm, setShowAddForm] = useState(false);
  const [productId, setProductId] = useState('');
  const [productName, setProductName] = useState('');
  const [sku, setSku] = useState('');
  const [purchaseUomId, setPurchaseUomId] = useState('');
  const [uomName, setUomName] = useState('Piece');
  const [conversionFactor, setConversionFactor] = useState('1.000000');
  const [orderedQuantity, setOrderedQuantity] = useState('1.0000');
  const [unitPrice, setUnitPrice] = useState('0.0000');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT' | null>(null);
  const [discountValue, setDiscountValue] = useState('0.0000');
  const [taxRatePercent, setTaxRatePercent] = useState('14.0000');
  const [isInspectionRequired, setIsInspectionRequired] = useState(false);
  const [notes, setNotes] = useState('');

  const handleAddLineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !purchaseUomId || Number(orderedQuantity) <= 0) return;

    if (onAddLine) {
      onAddLine({
        productId,
        productName,
        sku,
        purchaseUomId,
        uomName,
        conversionFactor,
        orderedQuantity,
        unitPrice,
        discountType,
        discountValue,
        taxRatePercent,
        isInspectionRequired,
        notes,
      });
    }

    // Reset Form
    setProductId('');
    setProductName('');
    setSku('');
    setPurchaseUomId('');
    setOrderedQuantity('1.0000');
    setUnitPrice('0.0000');
    setDiscountType(null);
    setDiscountValue('0.0000');
    setIsInspectionRequired(false);
    setNotes('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">Order Line Items</h3>
          <p className="text-xs text-muted-foreground">
            Multi-line commercial commitments with dual-UOM conversion and Egyptian VAT calculation.
          </p>
        </div>
        {!isReadOnly && onAddLine && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowAddForm(!showAddForm)}
            className="flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add Line Item
          </Button>
        )}
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAddLineSubmit}
          className="p-4 border rounded-lg bg-muted/40 space-y-4"
        >
          <div className="font-medium text-sm text-foreground">New Order Line Item</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Product ID</label>
              <Input
                placeholder="Product ID (e.g. 1)"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Product Name</label>
              <Input
                placeholder="Name of Product"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">SKU / Code</label>
              <Input
                placeholder="SKU-1234"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Purchase UOM ID</label>
              <Input
                placeholder="UOM ID (e.g. 1)"
                value={purchaseUomId}
                onChange={(e) => setPurchaseUomId(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">UOM Name</label>
              <Input
                placeholder="Carton, Piece, etc."
                value={uomName}
                onChange={(e) => setUomName(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Conversion Factor</label>
              <Input
                type="number"
                step="any"
                value={conversionFactor}
                onChange={(e) => setConversionFactor(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Ordered Qty</label>
              <Input
                type="number"
                step="any"
                value={orderedQuantity}
                onChange={(e) => setOrderedQuantity(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Unit Price ({currencyCode})</label>
              <Input
                type="number"
                step="any"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Discount Value</label>
              <div className="flex gap-1.5">
                <Input
                  type="number"
                  step="any"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                />
                <select
                  className="text-xs border rounded-md px-2 bg-background text-foreground"
                  value={discountType || ''}
                  onChange={(e) => setDiscountType((e.target.value as any) || null)}
                >
                  <option value="">None</option>
                  <option value="PERCENTAGE">%</option>
                  <option value="FIXED_AMOUNT">{currencyCode}</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Tax Rate (%)</label>
              <Input
                type="number"
                step="any"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <input
                type="checkbox"
                id="insp-req"
                checked={isInspectionRequired}
                onChange={(e) => setIsInspectionRequired(e.target.checked)}
                className="rounded border-border text-primary focus:ring-primary w-4 h-4"
              />
              <label htmlFor="insp-req" className="text-xs font-medium cursor-pointer">
                Mandatory Inspection
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAddForm(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm">
              Add Item
            </Button>
          </div>
        </form>
      )}

      <div className="border rounded-md overflow-hidden bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-12 text-center">#</TableHead>
              <TableHead>Product / Description</TableHead>
              <TableHead>Purchase UOM</TableHead>
              <TableHead className="text-right">Ordered Qty</TableHead>
              <TableHead className="text-right">Base Qty</TableHead>
              <TableHead className="text-right">Unit Price</TableHead>
              <TableHead className="text-right">Discounts</TableHead>
              <TableHead className="text-right">Tax</TableHead>
              <TableHead className="text-right">Line Total</TableHead>
              <TableHead className="w-24 text-center">Inspection</TableHead>
              {!isReadOnly && <TableHead className="w-12 text-center">Action</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={isReadOnly ? 10 : 11}
                  className="h-24 text-center text-muted-foreground"
                >
                  No line items added yet. Click &quot;Add Line Item&quot; to begin.
                </TableCell>
              </TableRow>
            ) : (
              lines.map((line, idx) => (
                <TableRow key={idx}>
                  <TableCell className="text-center font-mono text-xs text-muted-foreground">
                    {line.lineNumber || idx + 1}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-foreground">{line.productName || `Product #${line.productId}`}</div>
                    {line.sku && <div className="text-xs font-mono text-muted-foreground">{line.sku}</div>}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{line.uomName || `UOM #${line.purchaseUomId}`}</div>
                    {Number(line.conversionFactor) !== 1 && (
                      <div className="text-xs text-muted-foreground font-mono">
                        (x{line.conversionFactor} Base)
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono font-medium">
                    {Number(line.orderedQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-muted-foreground text-xs">
                    {Number(line.orderedBaseQuantity || line.orderedQuantity).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {Number(line.unitPrice).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-emerald-600 dark:text-emerald-400">
                    {Number(line.discountAmount || 0) > 0
                      ? `-${Number(line.discountAmount).toFixed(2)}`
                      : '-'}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">
                    {Number(line.taxAmount || 0) > 0 ? `+${Number(line.taxAmount).toFixed(2)}` : '-'}
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold text-foreground">
                    {Number(line.lineTotal || 0).toFixed(2)}
                  </TableCell>
                  <TableCell className="text-center">
                    {line.isInspectionRequired ? (
                      <Badge variant="outline" className="text-xs bg-amber-500/10 text-amber-600 border-amber-200">
                        <ShieldCheck className="w-3 h-3 mr-1" />
                        Required
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  {!isReadOnly && (
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive h-8 w-8"
                        onClick={() => onRemoveLine && onRemoveLine(idx)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

