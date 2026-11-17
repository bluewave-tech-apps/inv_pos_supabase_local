/**
 * Associate or Quick-Onboard InventoryItem Modal for Receiving Dock & Draft Receipts
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/receiving/AssociateInventoryItemModal
 */

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  PackagePlus,
  Link2,
  AlertCircle,
  CheckCircle2,
  Search,
  Warehouse,
  Info,
} from 'lucide-react';
import { searchActiveInventoryItemsServerFn } from '@/modules/inventory/api/inventory-items.server';
import {
  associateReceiptLineInventoryItemServerFn,
  quickOnboardAndAssociateLineServerFn,
} from '@/modules/purchasing/api/purchase-receiving.api';
import { formatPurchasingError } from '@/modules/purchasing/utils/error-formatter';
import type { TrackingIssueStrategy } from '@/modules/inventory/schemas/inventory-item.schema';

export interface AssociateInventoryLineContext {
  lineIndex?: number;
  lineNumber: number;
  productId: string;
  productName: string;
  sku: string;
  variantId?: string | null;
  purchaseOrderLineId?: string;
  purchaseReceiptLineId?: string;
  baseUomId?: string | null;
  baseUomCode?: string | null;
  baseUomName?: string | null;
  trackBatchLot?: boolean;
  trackSerialNumber?: boolean;
  trackExpiration?: boolean;
}

interface AssociateInventoryItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  line: AssociateInventoryLineContext | null;
  warehouseId?: string;
  warehouseName?: string;
  onAssociated: (result: {
    inventoryItemId: string;
    inventoryCode: string;
    variantId?: string | null;
  }) => void;
}

function suggestInventoryCode(sku: string): string {
  const cleaned = sku
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `INV-${cleaned || 'ITEM'}`.slice(0, 40);
}

export const AssociateInventoryItemModal: React.FC<AssociateInventoryItemModalProps> = ({
  isOpen,
  onClose,
  line,
  warehouseId,
  warehouseName,
  onAssociated,
}) => {
  const [mode, setMode] = useState<'create' | 'link'>('create');
  const [inventoryCode, setInventoryCode] = useState('');
  const [isBatchTracked, setIsBatchTracked] = useState(false);
  const [isSerialTracked, setIsSerialTracked] = useState(false);
  const [isExpiryTracked, setIsExpiryTracked] = useState(false);
  const [isMfgDateTracked, setIsMfgDateTracked] = useState(false);
  const [issueStrategy, setIssueStrategy] = useState<TrackingIssueStrategy>('FIFO');
  const [assignWarehouse, setAssignWarehouse] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (line && isOpen) {
      setInventoryCode(suggestInventoryCode(line.sku));
      const batch = Boolean(line.trackBatchLot);
      const serial = Boolean(line.trackSerialNumber);
      const expiry = Boolean(line.trackExpiration);
      setIsBatchTracked(batch);
      setIsSerialTracked(serial);
      setIsExpiryTracked(expiry);
      setIsMfgDateTracked(false);
      setIssueStrategy(batch && expiry ? 'FEFO' : 'FIFO');
      setAssignWarehouse(Boolean(warehouseId));
      setSearchTerm('');
      setErrorMessage(null);
      setMode('create');
    }
  }, [line, isOpen, warehouseId]);

  const { data: matchingItems = [], isLoading: isLoadingMatches } = useQuery({
    queryKey: [
      'matching-inventory-items',
      line?.productId,
      line?.variantId,
      searchTerm,
    ],
    queryFn: () =>
      searchActiveInventoryItemsServerFn({
        data: {
          productId: line?.productId,
          variantId: line?.variantId ?? undefined,
          search: searchTerm || undefined,
        },
      }),
    enabled: Boolean(isOpen && line && mode === 'link'),
  });

  useEffect(() => {
    if (isOpen && matchingItems.length > 0 && mode === 'create') {
      // Keep user in create unless they switch; query stays light
    }
  }, [isOpen, matchingItems.length, mode]);

  const quickCreateMutation = useMutation({
    mutationFn: async () => {
      if (!line) throw new Error('Missing receipt line context.');
      setErrorMessage(null);
      return await quickOnboardAndAssociateLineServerFn({
        data: {
          productId: line.productId,
          variantId: line.variantId || null,
          inventoryCode: inventoryCode.trim() || undefined,
          stockUomId: line.baseUomId || undefined,
          warehouseId: warehouseId || null,
          assignWarehouse: Boolean(warehouseId && assignWarehouse),
          purchaseOrderLineId: line.purchaseOrderLineId || null,
          purchaseReceiptLineId: line.purchaseReceiptLineId || null,
          trackingPolicy: {
            isBatchTracked,
            isSerialTracked,
            isExpiryTracked,
            isMfgDateTracked,
            issueStrategy,
            minShelfLifeDays: 0,
            requireSupplierBatch: false,
          },
        },
      });
    },
    onSuccess: (res) => {
      onAssociated({
        inventoryItemId: res.inventoryItemId,
        inventoryCode: res.inventoryCode,
        variantId: res.variantId,
      });
      onClose();
    },
    onError: (err: unknown) => {
      setErrorMessage(formatPurchasingError(err, 'Failed to create and link inventory item.'));
    },
  });

  const linkExistingMutation = useMutation({
    mutationFn: async (selected: { id: string; inventoryCode: string; variantId: string }) => {
      if (!line) throw new Error('Missing receipt line context.');
      setErrorMessage(null);
      if (line.purchaseReceiptLineId) {
        await associateReceiptLineInventoryItemServerFn({
          data: {
            purchaseReceiptLineId: line.purchaseReceiptLineId,
            inventoryItemId: selected.id,
            alsoUpdatePoLine: true,
          },
        });
      }
      return selected;
    },
    onSuccess: (selected) => {
      onAssociated({
        inventoryItemId: selected.id,
        inventoryCode: selected.inventoryCode,
        variantId: selected.variantId,
      });
      onClose();
    },
    onError: (err: unknown) => {
      setErrorMessage(formatPurchasingError(err, 'Failed to associate existing inventory item.'));
    },
  });

  if (!line) return null;

  const isPending = quickCreateMutation.isPending || linkExistingMutation.isPending;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <PackagePlus className="h-5 w-5 text-primary" />
            Associate Inventory Item — Line #{line.lineNumber}
          </DialogTitle>
          <DialogDescription>
            Inventory posting requires an active Inventory Item master record for{' '}
            <span className="font-semibold text-foreground">{line.productName}</span>{' '}
            <span className="font-mono text-xs">(SKU: {line.sku})</span>.
          </DialogDescription>
        </DialogHeader>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-muted/60 border">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setErrorMessage(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
              mode === 'create'
                ? 'bg-background text-foreground shadow-sm border'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <PackagePlus className="h-3.5 w-3.5" />
            Create &amp; Link New Item
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('link');
              setErrorMessage(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
              mode === 'link'
                ? 'bg-background text-foreground shadow-sm border'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            Link Existing Item
          </button>
        </div>

        {errorMessage && (
          <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-md flex items-center gap-2 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {mode === 'create' ? (
          <div className="space-y-4 text-sm">
            {!line.variantId && (
              <div className="p-3 rounded-md bg-blue-500/10 border border-blue-500/20 text-xs text-blue-700 dark:text-blue-300 flex items-start gap-2">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  This is a standalone product without variants. A default Product Variant will be
                  provisioned automatically using SKU <span className="font-mono font-semibold">{line.sku}</span>.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Inventory Code *
                </label>
                <Input
                  value={inventoryCode}
                  onChange={(e) => setInventoryCode(e.target.value)}
                  placeholder="INV-SKU-001"
                  className="h-9 font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Letters, numbers, hyphens, and underscores only.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Stock Base UOM
                </label>
                <Input
                  readOnly
                  value={
                    line.baseUomName
                      ? `${line.baseUomName}${line.baseUomCode ? ` (${line.baseUomCode})` : ''}`
                      : 'Product Base UOM'
                  }
                  className="h-9 bg-muted/40 text-xs"
                />
              </div>
            </div>

            {/* Tracking Policy */}
            <div className="p-3 rounded-md border bg-muted/20 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Inventory Tracking Policy
                </span>
                <div className="flex items-center gap-2">
                  <label className="text-[11px] text-muted-foreground">Issue Strategy:</label>
                  <select
                    value={issueStrategy}
                    onChange={(e) => {
                      const next = e.target.value as TrackingIssueStrategy;
                      setIssueStrategy(next);
                      if (next === 'FEFO') {
                        setIsBatchTracked(true);
                        setIsExpiryTracked(true);
                      }
                    }}
                    className="h-7 px-2 rounded border bg-background text-xs"
                  >
                    <option value="FIFO">FIFO</option>
                    <option value="FEFO">FEFO (Batch + Expiry)</option>
                    <option value="LIFO">LIFO</option>
                    <option value="SPECIFIC">SPECIFIC</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBatchTracked}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setIsBatchTracked(next);
                      if (!next && issueStrategy === 'FEFO') {
                        setIssueStrategy('FIFO');
                      }
                    }}
                    className="rounded border-border"
                  />
                  Batch / Lot Tracked
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSerialTracked}
                    onChange={(e) => setIsSerialTracked(e.target.checked)}
                    className="rounded border-border"
                  />
                  Serial Number Tracked
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isExpiryTracked}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setIsExpiryTracked(next);
                      if (!next && issueStrategy === 'FEFO') {
                        setIssueStrategy('FIFO');
                      }
                    }}
                    className="rounded border-border"
                  />
                  Expiry Date Tracked
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isMfgDateTracked}
                    onChange={(e) => setIsMfgDateTracked(e.target.checked)}
                    className="rounded border-border"
                  />
                  Mfg Date Tracked
                </label>
              </div>
            </div>

            {warehouseId && (
              <label className="flex items-center gap-2 p-2.5 rounded-md border bg-muted/10 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={assignWarehouse}
                  onChange={(e) => setAssignWarehouse(e.target.checked)}
                  className="rounded border-border"
                />
                <Warehouse className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  Assign to receiving warehouse{' '}
                  <span className="font-semibold">{warehouseName || `#${warehouseId}`}</span>{' '}
                  (enable receiving &amp; purchasing)
                </span>
              </label>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isPending || inventoryCode.trim().length < 2}
                onClick={() => quickCreateMutation.mutate()}
                className="gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                {quickCreateMutation.isPending ? 'Creating & Linking...' : 'Create & Link Inventory Item'}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter active inventory items for this product by code or SKU..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <div className="max-h-60 overflow-y-auto border rounded-md divide-y">
              {isLoadingMatches ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Searching matching inventory items...
                </div>
              ) : matchingItems.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-xs text-muted-foreground">
                    No active Inventory Item exists yet for this product/variant.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setMode('create')}
                    className="gap-1.5 text-xs"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    Switch to Create &amp; Link New Item
                  </Button>
                </div>
              ) : (
                matchingItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 flex items-center justify-between gap-3 hover:bg-muted/30"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-xs text-foreground">
                          {item.inventoryCode}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {item.stockUomCode}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {item.productName} • {item.variantName} (SKU: {item.sku})
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isPending}
                      onClick={() => linkExistingMutation.mutate(item)}
                      className="h-7 text-xs shrink-0"
                    >
                      {linkExistingMutation.isPending ? 'Linking...' : 'Link Item'}
                    </Button>
                  </div>
                ))
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
                Close
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
