/**
 * Link Catalog Product to Supplier Dialog
 * Feature: 009-supplier-management (US4: T042)
 * @module modules/suppliers/components/profile/LinkProductDialog
 */

import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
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
import { UomCombobox } from './UomCombobox';

interface LinkProductDialogProps {
  supplierId: string;
  isOpen: boolean;
  onClose: () => void;
}

const INITIAL_LINK_FORM = {
  productId: '',
  variantId: '',
  purchaseUomId: '',
  supplierSku: '',
  supplierBarcode: '',
  minOrderQuantity: '1.0000',
  leadTimeDays: 7,
  isPreferred: false,
  notes: '',
};

export const LinkProductDialog: React.FC<LinkProductDialogProps> = ({
  supplierId,
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation('suppliers');
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [formData, setFormData] = useState(INITIAL_LINK_FORM);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setProductSearch('');
      setFormData(INITIAL_LINK_FORM);
    }
  }, [isOpen]);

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
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('products.linkDialog.successToast'));
      onClose();
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('products.linkDialog.failedError');
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <Boxes className="h-4 w-4 text-primary" />
            <span>{t('products.linkDialog.title')}</span>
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
              {t('products.linkDialog.searchLabel')} <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-1">
              <Search className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={t('products.linkDialog.searchPlaceholder')}
                className="ps-8 h-8 text-xs"
              />
            </div>

            <div className="mt-2 max-h-36 overflow-y-auto border rounded-md divide-y text-xs">
              {isLoadingProducts ? (
                <div className="p-3 text-center text-muted-foreground text-xs">
                  {t('products.linkDialog.searching')}
                </div>
              ) : products.length === 0 ? (
                <div className="p-3 text-center text-muted-foreground text-xs">
                  {t('products.linkDialog.noMatches')}
                </div>
              ) : (
                products.map((p) => {
                  const isSelected = formData.productId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProductSelect(p.id)}
                      className={`w-full text-start p-2.5 flex items-center justify-between hover:bg-muted/60 transition-colors ${
                        isSelected ? 'bg-primary/10 text-primary font-semibold' : ''
                      }`}
                    >
                      <div>
                        <div className="text-foreground font-medium">{p.name}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {t('products.linkDialog.baseUomMeta', {
                            code: p.productCode,
                            sku: p.primarySku,
                            uom: p.baseUomName,
                          })}
                        </div>
                      </div>
                      {isSelected && (
                        <span className="text-xs text-primary font-bold">
                          {t('products.linkDialog.selected')}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Variant Selector (if product has variants) */}
          {selectedProduct && selectedProduct.variants.length > 0 && (
            <div>
              <Label className="text-xs">{t('products.linkDialog.variantLabel')}</Label>
              <Select
                value={formData.variantId || '__ALL__'}
                onValueChange={(val: string) =>
                  setFormData((p) => ({ ...p, variantId: val === '__ALL__' ? '' : val }))
                }
              >
                <SelectTrigger className="h-8 text-xs mt-1">
                  <SelectValue placeholder={t('products.linkDialog.allVariantsPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ALL__" className="text-xs">
                    {t('products.linkDialog.allVariantsOption')}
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
              {t('products.linkDialog.uomLabel')} <span className="text-destructive">*</span>
            </Label>
            <div className="mt-1">
              <UomCombobox
                uoms={uoms}
                value={formData.purchaseUomId}
                onChange={(val: string) => setFormData((p) => ({ ...p, purchaseUomId: val }))}
              />
            </div>
            <span className="text-[10px] text-muted-foreground mt-1 block">
              {t('products.linkDialog.uomHint')}
            </span>
          </div>

          {/* Supplier SKU & Barcode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="supplierSku" className="text-xs">
                {t('products.linkDialog.supplierSkuLabel')}
              </Label>
              <Input
                id="supplierSku"
                dir="ltr"
                value={formData.supplierSku}
                onChange={(e) => setFormData((p) => ({ ...p, supplierSku: e.target.value }))}
                placeholder={t('products.linkDialog.supplierSkuPlaceholder')}
                className="h-8 text-xs font-mono mt-1"
              />
            </div>

            <div>
              <Label htmlFor="supplierBarcode" className="text-xs">
                {t('products.linkDialog.barcodeLabel')}
              </Label>
              <Input
                id="supplierBarcode"
                dir="ltr"
                value={formData.supplierBarcode}
                onChange={(e) => setFormData((p) => ({ ...p, supplierBarcode: e.target.value }))}
                placeholder={t('products.linkDialog.barcodePlaceholder')}
                className="h-8 text-xs font-mono mt-1"
              />
            </div>
          </div>

          {/* MOQ & Lead Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="minOrderQty" className="text-xs">
                {t('products.linkDialog.moqLabel')} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="minOrderQty"
                dir="ltr"
                value={formData.minOrderQuantity}
                onChange={(e) => setFormData((p) => ({ ...p, minOrderQuantity: e.target.value }))}
                className="h-8 text-xs font-mono mt-1"
                required
              />
            </div>

            <div>
              <Label htmlFor="leadTimeDays" className="text-xs">
                {t('products.linkDialog.leadTimeLabel')} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="leadTimeDays"
                dir="ltr"
                type="number"
                min="0"
                value={formData.leadTimeDays}
                onChange={(e) =>
                  setFormData((p) => ({
                    ...p,
                    leadTimeDays: Number.parseInt(e.target.value, 10) || 0,
                  }))
                }
                className="h-8 text-xs font-mono mt-1"
                required
              />
            </div>
          </div>

          {/* Preferred Vendor Toggle */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isPreferred"
              checked={formData.isPreferred}
              onChange={(e) => setFormData((p) => ({ ...p, isPreferred: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
            />
            <Label
              htmlFor="isPreferred"
              className="text-xs font-medium cursor-pointer flex items-center gap-1.5"
            >
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              <span>{t('products.linkDialog.isPreferredLabel')}</span>
            </Label>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={mutation.isPending}
            onClick={onClose}
            className="text-xs"
          >
            {t('common.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={mutation.isPending || !formData.productId || !formData.purchaseUomId}
            onClick={() => mutation.mutate()}
            className="text-xs"
          >
            {mutation.isPending
              ? t('products.linkDialog.linking')
              : t('products.linkDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
