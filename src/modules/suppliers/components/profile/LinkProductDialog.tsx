/**
 * Link Catalog Product to Supplier Dialog
 * Feature: 009-supplier-management (US4: T042)
 * @module modules/suppliers/components/profile/LinkProductDialog
 */

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle, Boxes, Search, Star } from 'lucide-react';
import {
  linkSupplierProductServerFn,
  searchCatalogProductsServerFn,
  listUnitOfMeasuresServerFn,
} from '../../api/supplier-products.api';

interface LinkProductDialogProps {
  supplierId: string;
  isOpen: boolean;
  onClose: () => void;
}

export const LinkProductDialog: React.FC<LinkProductDialogProps> = ({
  supplierId,
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');

  const [formData, setFormData] = useState({
    productId: '',
    variantId: '',
    purchaseUomId: '',
    supplierSku: '',
    supplierBarcode: '',
    minOrderQuantity: '1.0000',
    leadTimeDays: 7,
    isPreferred: false,
    notes: '',
  });

  // Query catalog products
  const { data: products = [], isLoading: isLoadingProducts } = useQuery({
    queryKey: ['catalog-products-search', productSearch],
    queryFn: async () => {
      return await searchCatalogProductsServerFn({ data: productSearch });
    },
    enabled: isOpen,
  });

  // Query UOMs
  const { data: uoms = [] } = useQuery({
    queryKey: ['unit-of-measures-list'],
    queryFn: async () => {
      return await listUnitOfMeasuresServerFn();
    },
    enabled: isOpen,
  });

  const selectedProduct = products.find((p) => p.id === formData.productId);

  const handleProductSelect = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    setFormData((prev) => ({
      ...prev,
      productId,
      variantId: '',
      // default purchase UOM to product's base UOM
      purchaseUomId: prod?.baseUomId || prev.purchaseUomId,
    }));
  };

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      return await linkSupplierProductServerFn({
        data: {
          supplierId,
          productId: formData.productId,
          variantId: formData.variantId || null,
          purchaseUomId: formData.purchaseUomId,
          supplierSku: formData.supplierSku.trim() || null,
          supplierBarcode: formData.supplierBarcode.trim() || null,
          minOrderQuantity: formData.minOrderQuantity,
          leadTimeDays: Number(formData.leadTimeDays),
          isPreferred: formData.isPreferred,
          notes: formData.notes.trim() || null,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-products', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] });
      onClose();
    },
    onError: (err: any) => {
      setErrorMsg(err.message || 'Failed to link product to supplier');
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <Boxes className="h-4 w-4 text-primary" />
            <span>Link Catalog Item to Supplier</span>
          </DialogTitle>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-4 py-2">
          {/* Product Search & Select */}
          <div>
            <Label className="text-xs">
              Search & Select Product <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-1">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search catalog by name, code or SKU..."
                className="pl-8 h-8 text-xs"
              />
            </div>

            <div className="mt-2 max-h-36 overflow-y-auto border rounded-md divide-y text-xs">
              {isLoadingProducts ? (
                <div className="p-3 text-center text-muted-foreground text-xs">
                  Searching catalog...
                </div>
              ) : products.length === 0 ? (
                <div className="p-3 text-center text-muted-foreground text-xs">
                  No matching products found.
                </div>
              ) : (
                products.map((p) => {
                  const isSelected = formData.productId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProductSelect(p.id)}
                      className={`w-full text-left p-2.5 flex items-center justify-between hover:bg-muted/60 transition-colors ${
                        isSelected ? 'bg-primary/10 text-primary font-semibold' : ''
                      }`}
                    >
                      <div>
                        <div className="text-foreground font-medium">{p.name}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {p.productCode} • SKU: {p.primarySku} • Base UOM: {p.baseUomName}
                        </div>
                      </div>
                      {isSelected && <span className="text-xs text-primary font-bold">Selected</span>}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Variant Selector (if product has variants) */}
          {selectedProduct && selectedProduct.variants.length > 0 && (
            <div>
              <Label className="text-xs">Specific Variant (Optional)</Label>
              <Select
                value={formData.variantId}
                onValueChange={(val: string) => setFormData((p) => ({ ...p, variantId: val }))}
              >
                <SelectTrigger className="h-8 text-xs mt-1">
                  <SelectValue placeholder="All Variants / Base Product" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="" className="text-xs">
                    All Variants (Master Product)
                  </SelectItem>
                  {selectedProduct.variants.map((v) => (
                    <SelectItem key={v.id} value={v.id} className="text-xs">
                      {v.variantName} ({v.sku})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Purchase UOM Selector */}
          <div>
            <Label className="text-xs">
              Purchase Unit of Measure (UOM) <span className="text-destructive">*</span>
            </Label>
            <Select
              value={formData.purchaseUomId}
              onValueChange={(val: string) => setFormData((p) => ({ ...p, purchaseUomId: val }))}
            >
              <SelectTrigger className="h-8 text-xs mt-1">
                <SelectValue placeholder="Select Purchasing UOM" />
              </SelectTrigger>
              <SelectContent>
                {uoms.map((u) => (
                  <SelectItem key={u.id} value={u.id} className="text-xs">
                    {u.name} ({u.code}) - {u.categoryName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              Must have an approved base conversion to the product's base inventory unit.
            </span>
          </div>

          {/* Supplier SKU & Barcode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="supplierSku" className="text-xs">
                Supplier External SKU
              </Label>
              <Input
                id="supplierSku"
                value={formData.supplierSku}
                onChange={(e) => setFormData((p) => ({ ...p, supplierSku: e.target.value }))}
                placeholder="Vendor's Item Code"
                className="h-8 text-xs font-mono mt-1"
              />
            </div>

            <div>
              <Label htmlFor="supplierBarcode" className="text-xs">
                Supplier Barcode / UPC
              </Label>
              <Input
                id="supplierBarcode"
                value={formData.supplierBarcode}
                onChange={(e) => setFormData((p) => ({ ...p, supplierBarcode: e.target.value }))}
                placeholder="EAN / UPC / GTIN"
                className="h-8 text-xs font-mono mt-1"
              />
            </div>
          </div>

          {/* MOQ & Lead Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="minOrderQty" className="text-xs">
                Min Order Quantity (MOQ) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="minOrderQty"
                value={formData.minOrderQuantity}
                onChange={(e) => setFormData((p) => ({ ...p, minOrderQuantity: e.target.value }))}
                className="h-8 text-xs font-mono mt-1"
                required
              />
            </div>

            <div>
              <Label htmlFor="leadTimeDays" className="text-xs">
                Lead Time (Days) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="leadTimeDays"
                type="number"
                min="0"
                value={formData.leadTimeDays}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, leadTimeDays: parseInt(e.target.value, 10) || 0 }))
                }
                className="h-8 text-xs font-mono mt-1"
                required
              />
            </div>
          </div>

          {/* Preferred Vendor Toggle */}
          <div className="flex items-center space-x-2 pt-1">
            <input
              type="checkbox"
              id="isPreferred"
              checked={formData.isPreferred}
              onChange={(e) => setFormData((p) => ({ ...p, isPreferred: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
            />
            <Label htmlFor="isPreferred" className="text-xs font-medium cursor-pointer flex items-center gap-1.5">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              <span>Designate as Preferred Supplier for this item</span>
            </Label>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={mutation.isPending || !formData.productId || !formData.purchaseUomId}
            onClick={() => mutation.mutate()}
            className="text-xs"
          >
            {mutation.isPending ? 'Linking...' : 'Link Product'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
