/**
 * Supplier Products Table Component
 * Feature: 009-supplier-management (US4: T043)
 * @module modules/suppliers/components/profile/SupplierProductsTable
 */

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Star, Trash2, Boxes, Clock } from 'lucide-react';
import {
  deleteSupplierProductServerFn,
  updateSupplierProductServerFn,
} from '../../api/supplier-products.api';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { formatLocaleNumber } from '@/lib/i18n/format';
import type { SupplierProductDTO } from '../../types/supplier.types';

interface SupplierProductsTableProps {
  supplierId: string;
  products: SupplierProductDTO[];
}

export const SupplierProductsTable: React.FC<SupplierProductsTableProps> = ({
  supplierId,
  products,
}) => {
  const { t, i18n } = useTranslation('suppliers');
  const { hasPermission } = useAuthorization();
  const canManage = hasPermission('suppliers.product.manage');
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<SupplierProductDTO | null>(null);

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
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('products.preferredUpdatedToast'));
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('products.preferredFailedError')
      );
    },
  });

  // Delete product link
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await deleteSupplierProductServerFn({
        data: { id, supplierId },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-products', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      setDeleteTarget(null);
      toast.success(t('products.unlinkedToast'));
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('products.unlinkFailedError')
      );
    },
  });

  if (products.length === 0) {
    return (
      <div className="text-center py-10 border border-dashed rounded-lg bg-muted/20 text-muted-foreground text-xs">
        {t('products.empty')}
      </div>
    );
  }

  return (
    <>
      <div className="rounded-lg border border-border/80 overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="text-xs">{t('products.colProduct')}</TableHead>
              <TableHead className="text-xs">{t('products.colSupplierSku')}</TableHead>
              <TableHead className="text-xs">{t('products.colPurchaseUom')}</TableHead>
              <TableHead className="text-xs">{t('products.colMoqLeadTime')}</TableHead>
              <TableHead className="text-xs">{t('products.colPreferred')}</TableHead>
              <TableHead className="text-xs text-end">{t('products.colActions')}</TableHead>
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
                      <span className="font-semibold text-foreground block">
                        {item.productName}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {t('products.skuLabel', { sku: item.productSku })}
                        {item.variantName
                          ? t('products.variantLabel', { variant: item.variantName })
                          : ''}
                      </span>
                    </div>
                  </div>
                </TableCell>

                {/* Supplier SKU & Barcode */}
                <TableCell>
                  <span dir="ltr" className="font-mono text-xs text-foreground inline-block">
                    {item.supplierSku || t('common.none')}
                  </span>
                  {item.supplierBarcode && (
                    <span dir="ltr" className="font-mono text-[10px] text-muted-foreground block">
                      {t('products.upcLabel', { upc: item.supplierBarcode })}
                    </span>
                  )}
                </TableCell>

                {/* Purchase UOM & Conversion */}
                <TableCell>
                  <span className="font-semibold text-foreground">{item.purchaseUomName}</span>
                  <span className="text-[10px] text-muted-foreground block">
                    {t('products.conversionLine', {
                      purchaseUom: item.purchaseUomName,
                      factor: formatLocaleNumber(item.uomConversionFactor, i18n.language),
                      baseUom: item.baseUomName,
                    })}
                  </span>
                </TableCell>

                {/* MOQ & Lead Time */}
                <TableCell>
                  <div className="flex items-center gap-1 text-foreground font-medium">
                    <span>
                      {t('products.moqValue', {
                        moq: formatLocaleNumber(parseFloat(item.minOrderQuantity), i18n.language),
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                    <Clock className="h-3 w-3" />
                    <span>
                      {t('products.leadTimeDays', {
                        days: formatLocaleNumber(item.leadTimeDays, i18n.language),
                      })}
                    </span>
                  </div>
                </TableCell>

                {/* Preferred Vendor Designation */}
                <TableCell>
                  {canManage ? (
                    <button
                      type="button"
                      disabled={togglePreferredMutation.isPending}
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
                      title={t('products.togglePreferredTitle')}
                    >
                      <Star
                        className={`h-3 w-3 ${
                          item.isPreferred
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-muted-foreground'
                        }`}
                      />
                      <span>
                        {item.isPreferred ? t('products.preferred') : t('products.standard')}
                      </span>
                    </button>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        item.isPreferred
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400 font-semibold'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      <Star
                        className={`h-3 w-3 ${
                          item.isPreferred
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-muted-foreground'
                        }`}
                      />
                      <span>
                        {item.isPreferred ? t('products.preferred') : t('products.standard')}
                      </span>
                    </span>
                  )}
                </TableCell>

                {/* Actions */}
                <TableCell className="text-end">
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(item)}
                      disabled={deleteMutation.isPending}
                      className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      title={t('products.unlinkProductTitle')}
                      aria-label={t('products.unlinkProductTitle')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('products.unlinkConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('products.unlinkConfirmDesc', {
                name: deleteTarget?.productName || '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deleteTarget) {
                  deleteMutation.mutate(deleteTarget.id);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? t('common.processing') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

