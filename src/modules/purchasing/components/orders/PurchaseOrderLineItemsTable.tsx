/**
 * Purchase Order Line Items Table Component
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/PurchaseOrderLineItemsTable
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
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
import { cn } from '@/lib/utils';
import { VirtualCombobox, type VirtualComboboxOption } from '@/components/ui/virtual-combobox';
import { Trash2, Plus, Pencil, ShieldCheck, Tag, Sparkles, Scale, Layers } from 'lucide-react';
import type { DraftPOLine } from '../../stores/purchase-order.store';
import {
  listPurchasingProductsServerFn,
  listPurchasingProductVariantsServerFn,
  lookupProductUomsAndConversionsServerFn,
} from '@/modules/purchasing/api/purchase-orders.api';
import { getContractedPriceServerFn } from '@/modules/purchasing/api/supplier-pricing.api';

interface PurchaseOrderLineItemsTableProps {
  lines: DraftPOLine[];
  supplierId?: string;
  orderDate?: string;
  onAddLine?: (line: Omit<DraftPOLine, 'lineNumber'>) => void;
  onUpdateLine?: (index: number, line: Partial<DraftPOLine>) => void;
  onRemoveLine?: (index: number) => void;
  isReadOnly?: boolean;
  currencyCode?: string;
}

export const PurchaseOrderLineItemsTable: React.FC<PurchaseOrderLineItemsTableProps> = ({
  lines,
  supplierId,
  orderDate,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
  isReadOnly = false,
  currencyCode = 'EGP',
}) => {
  // Modal / form state for adding or editing a line
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const skipContractPriceRef = useRef(false);
  const [productId, setProductId] = useState('');
  const [productName, setProductName] = useState('');
  const [variantId, setVariantId] = useState('');
  const [variantName, setVariantName] = useState('');
  const [sku, setSku] = useState('');
  const [inventoryItemId, setInventoryItemId] = useState<string | null>(null);
  const [inventoryCode, setInventoryCode] = useState<string | null>(null);
  const [purchaseUomId, setPurchaseUomId] = useState('');
  const [uomName, setUomName] = useState('');
  const [conversionFactor, setConversionFactor] = useState('1.000000');
  const [isConversionCustom, setIsConversionCustom] = useState(false);
  const [orderedQuantity, setOrderedQuantity] = useState('1.0000');
  const [unitPrice, setUnitPrice] = useState('0.0000');
  const [hasContractPrice, setHasContractPrice] = useState(false);
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT' | null>(null);
  const [discountValue, setDiscountValue] = useState('0.0000');
  const [taxRatePercent, setTaxRatePercent] = useState('14.0000');
  const [isInspectionRequired, setIsInspectionRequired] = useState(false);
  const [notes, setNotes] = useState('');

  // 1. Query all active products
  const { data: products = [], isLoading: isLoadingProducts } = useQuery({
    queryKey: ['purchasing-products'],
    queryFn: () => listPurchasingProductsServerFn(),
    enabled: showAddForm,
  });

  const selectedProduct = useMemo(() => {
    return products.find((p) => p.id === productId) || null;
  }, [products, productId]);

  // 2. Query variants if selected product has variants
  const { data: variants = [], isLoading: isLoadingVariants } = useQuery({
    queryKey: ['purchasing-product-variants', productId],
    queryFn: () => listPurchasingProductVariantsServerFn({ data: productId }),
    enabled: !!productId && !!selectedProduct?.hasVariants,
  });

  // 3. Query UOMs & unit conversions for selected product/variant
  const { data: uomData, isLoading: isLoadingUoms } = useQuery({
    queryKey: ['purchasing-product-uoms', productId, variantId],
    queryFn: () =>
      lookupProductUomsAndConversionsServerFn({
        data: { productId, variantId: variantId || null },
      }),
    enabled: !!productId,
  });

  // 4. Query contracted price if supplier & product & UOM are known
  const { data: contractPrice } = useQuery({
    queryKey: ['supplier-contract-price', supplierId, productId, variantId, purchaseUomId],
    queryFn: () =>
      getContractedPriceServerFn({
        data: {
          supplierId: supplierId!,
          productId,
          variantId: variantId || null,
          uomId: purchaseUomId,
        },
      }),
    enabled: !!supplierId && !!productId && !!purchaseUomId,
  });

  // Automatically apply contracted supplier price when available (unless hydrating an existing edited line)
  useEffect(() => {
    if (skipContractPriceRef.current) {
      return;
    }
    if (contractPrice?.unitPrice) {
      setUnitPrice(contractPrice.unitPrice);
      setHasContractPrice(true);
    } else {
      setHasContractPrice(false);
    }
  }, [contractPrice]);

  // Sync custom conversion flag once UOM data finishes loading for an edited line
  useEffect(() => {
    if (editingIndex === null || !uomData || !purchaseUomId) return;
    const isBase = uomData.baseUom?.id === purchaseUomId;
    const isConfigured = uomData.conversions?.some((c) => c.toUomId === purchaseUomId);
    setIsConversionCustom(!isBase && !isConfigured);
  }, [editingIndex, uomData, purchaseUomId]);

  // Format Products for VirtualCombobox
  const productOptions: VirtualComboboxOption[] = useMemo(() => {
    return products.map((p) => ({
      value: p.id,
      label: `[${p.productCode}] ${p.name}`,
      code: p.productCode,
      subLabel: `SKU: ${p.primarySku} • Cat: ${p.categoryName}`,
      badge: p.hasVariants ? `${p.variantCount} Variants` : 'Single Item',
      keywords: [p.productCode, p.name, p.primarySku, p.categoryName],
    }));
  }, [products]);

  // Format Variants for VirtualCombobox
  const variantOptions: VirtualComboboxOption[] = useMemo(() => {
    return variants.map((v) => ({
      value: v.id,
      label: `[${v.sku}] ${v.variantName}`,
      code: v.sku,
      subLabel: v.attributesSummary || undefined,
      badge: v.variantCode,
      keywords: [v.sku, v.variantName, v.variantCode, v.attributesSummary || ''],
    }));
  }, [variants]);

  // Format UOM Options (Base UOM + Configured Conversions first, followed by others)
  const uomOptions: VirtualComboboxOption[] = useMemo(() => {
    if (!uomData) return [];

    const options: VirtualComboboxOption[] = [];

    // Base UOM
    if (uomData.baseUom) {
      options.push({
        value: uomData.baseUom.id,
        label: `${uomData.baseUom.name} (${uomData.baseUom.code})`,
        code: uomData.baseUom.code,
        subLabel: 'Product Base Inventory Unit (1:1 Ratio)',
        badge: 'Base Unit',
        keywords: [uomData.baseUom.name, uomData.baseUom.code, 'base'],
      });
    }

    // Configured Conversions
    const configuredToIds = new Set<string>();
    if (uomData.conversions && uomData.conversions.length > 0) {
      uomData.conversions.forEach((conv) => {
        configuredToIds.add(conv.toUomId);
        options.push({
          value: conv.toUomId,
          label: `${conv.toUomName} (${conv.toUomCode})`,
          code: conv.toUomCode,
          subLabel: `Configured Conversion: 1 ${conv.toUomName} = ${conv.conversionFactor} Base Units`,
          badge: `Factor: x${Number(conv.conversionFactor)}`,
          keywords: [conv.toUomName, conv.toUomCode, 'conversion'],
        });
      });
    }

    // Other Global UOMs
    if (uomData.allUoms) {
      uomData.allUoms.forEach((u) => {
        if (u.id === uomData.baseUom?.id || configuredToIds.has(u.id)) {
          return; // Skip already included
        }
        options.push({
          value: u.id,
          label: `${u.name} (${u.code})`,
          code: u.code,
          subLabel: `Category: ${u.categoryName} • Custom Conversion`,
          badge: 'Standard UOM',
          keywords: [u.name, u.code, u.categoryName],
        });
      });
    }

    return options;
  }, [uomData]);

  // Handle Product Selection
  const handleProductChange = (newProductId: string) => {
    skipContractPriceRef.current = false;
    setProductId(newProductId);
    setVariantId('');
    setVariantName('');
    setInventoryItemId(null);
    setInventoryCode(null);
    setPurchaseUomId('');
    setUomName('');
    setConversionFactor('1.000000');
    setIsConversionCustom(false);

    const prod = products.find((p) => p.id === newProductId);
    if (prod) {
      setProductName(prod.name);
      if (!prod.hasVariants) {
        // Standalone product: auto-fill SKU, InventoryItem (if onboarded), & default Base UOM
        setSku(prod.primarySku);
        setInventoryItemId(prod.inventoryItemId ?? null);
        setInventoryCode(prod.inventoryCode ?? null);
        setPurchaseUomId(prod.baseUomId);
        setUomName(prod.baseUomName);
      } else {
        setSku('');
      }
    } else {
      setProductName('');
      setSku('');
    }
  };

  // Handle Variant Selection
  const handleVariantChange = (newVariantId: string) => {
    skipContractPriceRef.current = false;
    setVariantId(newVariantId);
    const variant = variants.find((v) => v.id === newVariantId);
    if (variant) {
      setVariantName(variant.variantName);
      setSku(variant.sku);
      setInventoryItemId(variant.inventoryItemId ?? null);
      setInventoryCode(variant.inventoryCode ?? null);
      if (variant.baseUomId) {
        setPurchaseUomId(variant.baseUomId);
        setUomName(variant.baseUomName || 'Base');
        setConversionFactor('1.000000');
      }
    } else {
      setVariantName('');
      setSku('');
      setInventoryItemId(null);
      setInventoryCode(null);
    }
  };

  // Handle UOM Selection & Conversion Factor Calculation
  const handleUomChange = (newUomId: string) => {
    skipContractPriceRef.current = false;
    setPurchaseUomId(newUomId);
    if (!uomData || !newUomId) return;

    // Is it Base UOM?
    if (uomData.baseUom && uomData.baseUom.id === newUomId) {
      setUomName(uomData.baseUom.name);
      setConversionFactor('1.000000');
      setIsConversionCustom(false);
      return;
    }

    // Is it a configured conversion?
    const conv = uomData.conversions?.find((c) => c.toUomId === newUomId);
    if (conv) {
      setUomName(conv.toUomName);
      setConversionFactor(conv.conversionFactor);
      setIsConversionCustom(false);
      return;
    }

    // Other UOM
    const standardUom = uomData.allUoms?.find((u) => u.id === newUomId);
    if (standardUom) {
      setUomName(standardUom.name);
      setConversionFactor('1.000000');
      setIsConversionCustom(true);
    }
  };

  // Calculated Base Qty for live preview
  const liveBaseQuantity = useMemo(() => {
    const qty = Number(orderedQuantity) || 0;
    const factor = Number(conversionFactor) || 1;
    return (qty * factor).toFixed(2);
  }, [orderedQuantity, conversionFactor]);

  const resetLineForm = () => {
    skipContractPriceRef.current = false;
    setEditingIndex(null);
    setProductId('');
    setProductName('');
    setVariantId('');
    setVariantName('');
    setInventoryItemId(null);
    setInventoryCode(null);
    setSku('');
    setPurchaseUomId('');
    setUomName('');
    setConversionFactor('1.000000');
    setIsConversionCustom(false);
    setOrderedQuantity('1.0000');
    setUnitPrice('0.0000');
    setHasContractPrice(false);
    setDiscountType(null);
    setDiscountValue('0.0000');
    setTaxRatePercent('14.0000');
    setIsInspectionRequired(false);
    setNotes('');
    setShowAddForm(false);
  };

  const handleStartEditLine = (index: number) => {
    const target = lines[index];
    if (!target) return;
    skipContractPriceRef.current = true;
    setEditingIndex(index);
    setProductId(target.productId);
    setProductName(target.productName || '');
    setVariantId(target.variantId || '');
    setVariantName(target.variantName || '');
    setInventoryItemId(target.inventoryItemId ?? null);
    setInventoryCode(target.inventoryCode ?? null);
    setSku(target.sku || '');
    setPurchaseUomId(target.purchaseUomId);
    setUomName(target.uomName || '');
    setConversionFactor(target.conversionFactor || '1.000000');
    setIsConversionCustom(false);
    setOrderedQuantity(target.orderedQuantity || '1.0000');
    setUnitPrice(target.unitPrice || '0.0000');
    setHasContractPrice(false);
    setDiscountType((target.discountType as 'PERCENTAGE' | 'FIXED_AMOUNT' | null) ?? null);
    setDiscountValue(target.discountValue || '0.0000');
    setTaxRatePercent(target.taxRatePercent || '0.0000');
    setIsInspectionRequired(Boolean(target.isInspectionRequired));
    setNotes(target.notes || '');
    setShowAddForm(true);
  };

  // Form Submit
  const handleAddLineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !purchaseUomId || Number(orderedQuantity) <= 0) return;

    const selectedProd = products.find((p) => p.id === productId);
    const resolvedVariantName =
      variantName ||
      (variantId ? variants.find((v) => v.id === variantId)?.variantName || '' : '');
    const cleanProductName = selectedProd ? selectedProd.name : productName;

    const linePayload: Omit<DraftPOLine, 'lineNumber'> = {
      productId,
      productName: cleanProductName,
      variantId: variantId || null,
      variantName: resolvedVariantName || null,
      inventoryItemId: inventoryItemId || null,
      inventoryCode: inventoryCode || null,
      sku,
      purchaseUomId,
      uomName: uomName || 'Unit',
      conversionFactor,
      orderedQuantity,
      unitPrice,
      discountType,
      discountValue,
      taxRatePercent,
      isInspectionRequired,
      notes: notes || null,
    };

    if (editingIndex !== null && onUpdateLine) {
      onUpdateLine(editingIndex, linePayload);
    } else if (onAddLine) {
      onAddLine(linePayload);
    }

    resetLineForm();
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
            onClick={() => {
              if (showAddForm) {
                resetLineForm();
              } else {
                setEditingIndex(null);
                setShowAddForm(true);
              }
            }}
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
          className="p-5 border rounded-lg bg-card/60 border-border/80 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between pb-2 border-b border-border/50">
            <span className="font-semibold text-sm text-foreground flex items-center gap-2">
              {editingIndex !== null ? (
                <>
                  <Pencil className="w-4 h-4 text-primary" />
                  Edit Order Line Item #{editingIndex + 1}
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-primary" />
                  New Order Line Item
                </>
              )}
            </span>
            {hasContractPrice && (
              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-[11px] gap-1">
                <Sparkles className="w-3 h-3" />
                Pre-negotiated Supplier Contract Rate
              </Badge>
            )}
          </div>

          {/* Row 1: Cascading Product & Variant Selection */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Product *
              </label>
              <VirtualCombobox
                options={productOptions}
                value={productId}
                onChange={handleProductChange}
                isLoading={isLoadingProducts}
                placeholder="Search Product..."
                searchPlaceholder="Search product by code, name, or primary SKU..."
                emptyText="No active products found."
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Variant {selectedProduct?.hasVariants && '*'}
              </label>
              {selectedProduct?.hasVariants ? (
                <VirtualCombobox
                  options={variantOptions}
                  value={variantId}
                  onChange={handleVariantChange}
                  isLoading={isLoadingVariants}
                  placeholder="Select Variant..."
                  searchPlaceholder="Search variant by SKU or attribute..."
                  emptyText="No active variants found for this product."
                />
              ) : (
                <Input
                  disabled
                  value={productId ? 'Single Item (No variants)' : 'Select product first'}
                  className="bg-muted/30 text-muted-foreground text-xs"
                />
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                SKU / Code
              </label>
              <Input
                readOnly
                placeholder="Auto-filled from selection"
                value={sku}
                className="font-mono bg-muted/40 font-medium text-xs text-foreground"
              />
            </div>
          </div>

          {/* Row 2: UOM & Quantities */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5" />
                Purchase UOM *
              </label>
              <VirtualCombobox
                options={uomOptions}
                value={purchaseUomId}
                onChange={handleUomChange}
                isLoading={isLoadingUoms}
                disabled={!productId}
                placeholder={productId ? 'Select Purchase UOM...' : 'Select product first'}
                searchPlaceholder="Search UOMs & conversions..."
                emptyText="No UOMs available."
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center justify-between">
                <span>Conversion Factor</span>
                {!isConversionCustom && purchaseUomId && (
                  <span className="text-[10px] text-muted-foreground">Locked</span>
                )}
              </label>
              <Input
                type="number"
                step="any"
                readOnly={!isConversionCustom}
                value={conversionFactor}
                onChange={(e) => setConversionFactor(e.target.value)}
                className={cn(
                  'font-mono text-xs',
                  !isConversionCustom && 'bg-muted/40 cursor-default'
                )}
                required
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Ordered Qty
              </label>
              <Input
                type="number"
                step="any"
                min="0.0001"
                value={orderedQuantity}
                onChange={(e) => setOrderedQuantity(e.target.value)}
                className="font-mono text-xs font-semibold"
                required
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center justify-between">
                <span>Calculated Base Qty</span>
                <span className="text-[10px] text-muted-foreground">{uomData?.baseUom?.code || 'Base'}</span>
              </label>
              <Input
                readOnly
                value={liveBaseQuantity}
                className="font-mono text-xs bg-muted/30 font-semibold text-primary"
              />
            </div>
          </div>

          {/* Row 3: Pricing, Discounts, VAT & Inspection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
                <Tag className="w-3 h-3" />
                Unit Price ({currencyCode}) *
              </label>
              <Input
                type="number"
                step="any"
                min="0"
                value={unitPrice}
                onChange={(e) => {
                  setUnitPrice(e.target.value);
                  setHasContractPrice(false);
                }}
                className="font-mono text-xs font-medium"
                required
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Discount
              </label>
              <div className="flex gap-1.5">
                <Input
                  type="number"
                  step="any"
                  min="0"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="font-mono text-xs"
                />
                <select
                  className="text-xs border rounded-md px-2 bg-background text-foreground shrink-0 border-input"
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
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Tax Rate (%)
              </label>
              <Input
                type="number"
                step="any"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
                className="font-mono text-xs"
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

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/40">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetLineForm}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={!productId || !purchaseUomId || (selectedProduct?.hasVariants ? !variantId : false)}
            >
              {editingIndex !== null ? 'Update Item' : 'Add Item'}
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
              {!isReadOnly && <TableHead className="w-20 text-center">Action</TableHead>}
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
                    <div className="font-medium text-foreground">
                      {line.productName || `Product #${line.productId}`}
                      {line.variantName && !line.productName?.includes(`(${line.variantName})`)
                        ? ` (${line.variantName})`
                        : ''}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      {line.sku && <span className="text-xs font-mono text-muted-foreground">{line.sku}</span>}
                      {line.inventoryCode ? (
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono bg-emerald-500/10 text-emerald-600 border-emerald-500/30">
                          {line.inventoryCode}
                        </Badge>
                      ) : !line.inventoryItemId ? (
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-amber-500/10 text-amber-600 border-amber-500/30">
                          Link Inventory at Receiving
                        </Badge>
                      ) : null}
                    </div>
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
                      <div className="flex items-center justify-center gap-1">
                        {onUpdateLine && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Edit line item"
                            className="text-muted-foreground hover:text-primary h-8 w-8"
                            onClick={() => handleStartEditLine(idx)}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Remove line item"
                          className="text-muted-foreground hover:text-destructive h-8 w-8"
                          onClick={() => {
                            if (editingIndex === idx) {
                              resetLineForm();
                            }
                            onRemoveLine && onRemoveLine(idx);
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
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
