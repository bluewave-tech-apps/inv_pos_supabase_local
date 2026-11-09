/**
 * Supplier Products Table Component
 * Feature: 009-supplier-management (US4: T043)
 * @module modules/suppliers/components/profile/SupplierProductsTable
 */

import React from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Star, Trash2, Boxes, Clock } from 'lucide-react';
import {
  deleteSupplierProductServerFn,
  updateSupplierProductServerFn,
} from '../../api/supplier-products.api';
import type { SupplierProductDTO } from '../../types/supplier.types';

interface SupplierProductsTableProps {
  supplierId: string;
  products: SupplierProductDTO[];
}

export const SupplierProductsTable: React.FC<SupplierProductsTableProps> = ({
  supplierId,
  products,
}) => {
  const queryClient = useQueryClient();

  // Toggle preferred supplier
  const togglePreferredMutation = useMutation({
    mutationFn: async ({ id, isPreferred }: { id: string; isPreferred: boolean }) => {
      return await updateSupplierProductServerFn({
        data: {
          id,
          supplierId,
          isPreferred,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-products', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] });
    },
    onError: (err: any) => {
      alert(err.message || 'Failed to update preferred supplier status');
    },
  });

  // Delete product link
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!confirm('Are you sure you want to unlink this product from this supplier?')) return;
      return await deleteSupplierProductServerFn({
        data: { id, supplierId },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-products', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] });
    },
  });

  if (products.length === 0) {
    return (
      <div className="text-center py-10 border border-dashed rounded-lg bg-muted/20 text-muted-foreground text-xs">
        No catalog items linked to this supplier. Click "Link Product" to map inventory items.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border/80 overflow-hidden">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead className="text-xs">Catalog Product / SKU</TableHead>
            <TableHead className="text-xs">Supplier Item SKU</TableHead>
            <TableHead className="text-xs">Purchase UOM</TableHead>
            <TableHead className="text-xs">MOQ & Lead Time</TableHead>
            <TableHead className="text-xs">Preferred</TableHead>
            <TableHead className="text-xs text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((item) => (
            <TableRow key={item.id} className="text-xs">
              {/* Product Info */}
              <TableCell>
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-md bg-muted text-muted-foreground">
                    <Boxes className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-foreground block">{item.productName}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      SKU: {item.productSku}
                      {item.variantName ? ` • Variant: ${item.variantName}` : ''}
                    </span>
                  </div>
                </div>
              </TableCell>

              {/* Supplier SKU & Barcode */}
              <TableCell>
                <span className="font-mono text-xs text-foreground block">
                  {item.supplierSku || '—'}
                </span>
                {item.supplierBarcode && (
                  <span className="font-mono text-[10px] text-muted-foreground block">
                    UPC: {item.supplierBarcode}
                  </span>
                )}
              </TableCell>

              {/* Purchase UOM & Conversion */}
              <TableCell>
                <span className="font-semibold text-foreground">{item.purchaseUomName}</span>
                <span className="text-[10px] text-muted-foreground block">
                  1 {item.purchaseUomName} = {item.uomConversionFactor} {item.baseUomName}
                </span>
              </TableCell>

              {/* MOQ & Lead Time */}
              <TableCell>
                <div className="flex items-center gap-1 text-foreground font-medium">
                  <span>MOQ: {parseFloat(item.minOrderQuantity)}</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                  <Clock className="h-3 w-3" />
                  <span>{item.leadTimeDays} days lead time</span>
                </div>
              </TableCell>

              {/* Preferred Vendor Designation */}
              <TableCell>
                <button
                  type="button"
                  onClick={() =>
                    togglePreferredMutation.mutate({
                      id: item.id,
                      isPreferred: !item.isPreferred,
                    })
                  }
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                    item.isPreferred
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400 font-semibold'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80'
                  }`}
                  title="Click to toggle preferred supplier status"
                >
                  <Star
                    className={`h-3 w-3 ${
                      item.isPreferred ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground'
                    }`}
                  />
                  <span>{item.isPreferred ? 'Preferred' : 'Standard'}</span>
                </button>
              </TableCell>

              {/* Actions */}
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => deleteMutation.mutate(item.id)}
                  disabled={deleteMutation.isPending}
                  className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  title="Unlink Product"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

