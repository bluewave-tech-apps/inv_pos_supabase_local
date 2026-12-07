/**
 * Create Purchase Order Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/orders/create
 */

import React, { useState, useMemo, useEffect } from 'react';
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ShoppingBag,
  Save,
  Building,
  Warehouse as WarehouseIcon,
  Users,
  Calendar,
  CreditCard,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { VirtualCombobox, type VirtualComboboxOption } from '@/components/ui/virtual-combobox';
import { DatePicker } from '@/components/ui/date-picker';
import { usePurchaseOrderStore } from '@/modules/purchasing/stores/purchase-order.store';
import { PurchaseOrderLineItemsTable } from '@/modules/purchasing/components/orders/PurchaseOrderLineItemsTable';
import { PurchaseOrderFinancialSummary } from '@/modules/purchasing/components/orders/PurchaseOrderFinancialSummary';
import { formatPurchasingError } from '@/modules/purchasing/utils/error-formatter';
import {
  createPurchaseOrderServerFn,
  listPurchasingBranchesServerFn,
  listPurchasingWarehousesServerFn,
  listPurchasingSuppliersServerFn,
} from '@/modules/purchasing/api/purchase-orders.api';

export const Route = createFileRoute('/purchasing/orders/create')({
  component: CreatePurchaseOrderPage,
});

function CreatePurchaseOrderPage() {
  const { t } = useTranslation('purchasing');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    branchId,
    warehouseId,
    supplierId,
    orderDate,
    expectedDeliveryDate,
    paymentTerms,
    referenceNumber,
    notes,
    lines,
    subtotal,
    discountAmount,
    taxAmount,
    grandTotal,
    setHeader,
    addLine,
    removeLine,
    clearStore,
  } = usePurchaseOrderStore();

  // Clear leftover edit-draft state if user navigates here without unmount cleanup
  useEffect(() => {
    const state = usePurchaseOrderStore.getState();
    if (state.hydratedOrderId !== null || state.hydratedVersion !== null) {
      clearStore();
    }
  }, [clearStore]);

  // Queries for lookups
  const { data: branches = [], isLoading: isLoadingBranches } = useQuery({
    queryKey: ['purchasing-branches'],
    queryFn: () => listPurchasingBranchesServerFn(),
  });

  const { data: warehouses = [], isLoading: isLoadingWarehouses } = useQuery({
    queryKey: ['purchasing-warehouses', branchId],
    queryFn: () => listPurchasingWarehousesServerFn({ data: branchId }),
    enabled: !!branchId,
  });

  const { data: suppliers = [], isLoading: isLoadingSuppliers } = useQuery({
    queryKey: ['purchasing-suppliers'],
    queryFn: () => listPurchasingSuppliersServerFn(),
  });

  // Transform branches to options
  const branchOptions: VirtualComboboxOption[] = useMemo(() => {
    return branches.map((b) => ({
      value: b.id,
      label: `[${b.branchCode}] ${b.name}`,
      code: b.branchCode,
      subLabel: b.branchTypeName ? t('orders.typePrefix', { type: b.branchTypeName }) : (b.email ?? undefined),
      badge: t('common.active'),
      keywords: [b.branchCode, b.name, b.branchTypeName],
    }));
  }, [branches, t]);

  // Transform warehouses to options
  const warehouseOptions: VirtualComboboxOption[] = useMemo(() => {
    return warehouses.map((w) => ({
      value: w.id,
      label: `[${w.warehouseCode}] ${w.name}`,
      code: w.warehouseCode,
      subLabel: `${w.warehouseTypeName}${w.isCentral ? ` • ${t('common.central')}` : ''}`,
      badge: w.isCentral ? t('common.central') : w.warehouseStatusName,
      keywords: [w.warehouseCode, w.name, w.warehouseTypeName],
    }));
  }, [warehouses, t]);

  // Transform suppliers to options
  const supplierOptions: VirtualComboboxOption[] = useMemo(() => {
    return suppliers.map((s) => ({
      value: s.id,
      label: `[${s.code}] ${s.name}`,
      code: s.code,
      subLabel: [
        s.taxNumber ? t('orders.taxPrefix', { tax: s.taxNumber }) : null,
        s.paymentTerms ? t('orders.termsPrefix', { terms: s.paymentTerms }) : null,
      ]
        .filter(Boolean)
        .join(' • '),
      badge: s.complianceStatus || t('common.active'),
      keywords: [s.code, s.name, s.taxNumber || ''],
    }));
  }, [suppliers, t]);

  // Handle branch change with single-warehouse integrity cascading
  const handleBranchChange = (newBranchId: string) => {
    setHeader({
      branchId: newBranchId,
      warehouseId: '', // Reset receiving warehouse when branch changes
    });
  };

  // Handle supplier change with smart payment terms prefill
  const handleSupplierChange = (newSupplierId: string) => {
    const selected = suppliers.find((s) => s.id === newSupplierId);
    setHeader({
      supplierId: newSupplierId,
      paymentTerms: !paymentTerms && selected?.paymentTerms ? selected.paymentTerms : paymentTerms,
    });
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      setErrorMessage(null);
      if (!branchId || !warehouseId || !supplierId) {
        throw new Error(t('orders.errMissingScoping'));
      }
      if (lines.length === 0) {
        throw new Error(t('orders.errMissingLines'));
      }

      return await createPurchaseOrderServerFn({
        data: {
          branchId,
          warehouseId,
          supplierId,
          orderDate,
          expectedDeliveryDate: expectedDeliveryDate || null,
          paymentTerms: paymentTerms || null,
          referenceNumber: referenceNumber || null,
          notes: notes || null,
          lines: lines.map((l, idx) => ({
            lineNumber: idx + 1,
            productId: l.productId,
            variantId: l.variantId || null,
            inventoryItemId: l.inventoryItemId || null,
            purchaseUomId: l.purchaseUomId,
            conversionFactor: l.conversionFactor || '1.000000',
            orderedQuantity: l.orderedQuantity,
            unitPrice: l.unitPrice,
            discountType: l.discountType || null,
            discountValue: l.discountValue || '0.0000',
            taxRatePercent: l.taxRatePercent || '0.0000',
            isInspectionRequired: l.isInspectionRequired || false,
            notes: l.notes || null,
          })),
        },
      });
    },
    onSuccess: (newPO) => {
      clearStore();
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      navigate({ to: '/purchasing/orders/$orderId', params: { orderId: newPO.id } });
    },
    onError: (err: unknown) => {
      setErrorMessage(formatPurchasingError(err, t('orders.errCreateFailed')));
    },
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/purchasing/orders">
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <ShoppingBag className="w-6 h-6 text-primary" />
              {t('orders.createPageTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('orders.createPageSubtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              clearStore();
              navigate({ to: '/purchasing/orders' });
            }}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => createMutation.mutate()}
            disabled={createMutation.isPending}
            className="flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            {createMutation.isPending ? t('orders.saving') : t('orders.saveDraftPo')}
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-md border border-destructive/30 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Header Fields Form */}
      <Card>
        <CardHeader className="pb-3 border-b border-border/50">
          <CardTitle className="text-base font-semibold">{t('orders.scopingCardTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <Building className="w-3.5 h-3.5" />
              {t('orders.branchRequired')}
            </label>
            <VirtualCombobox
              options={branchOptions}
              value={branchId}
              onChange={handleBranchChange}
              isLoading={isLoadingBranches}
              placeholder={t('orders.selectBranchPlaceholder')}
              searchPlaceholder={t('orders.searchBranchPlaceholder')}
              emptyText={t('orders.emptyBranchText')}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <WarehouseIcon className="w-3.5 h-3.5" />
              {t('orders.receivingWarehouseRequired')}
            </label>
            <VirtualCombobox
              options={warehouseOptions}
              value={warehouseId}
              onChange={(val) => setHeader({ warehouseId: val })}
              isLoading={isLoadingWarehouses}
              disabled={!branchId}
              placeholder={branchId ? t('orders.selectWarehousePlaceholder') : t('orders.selectBranchFirst')}
              searchPlaceholder={t('orders.searchWarehousePlaceholder')}
              emptyText={branchId ? t('orders.emptyWarehouseBranch') : t('orders.emptyWarehouseNoBranch')}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <Users className="w-3.5 h-3.5" />
              {t('orders.supplierRequired')}
            </label>
            <VirtualCombobox
              options={supplierOptions}
              value={supplierId}
              onChange={handleSupplierChange}
              isLoading={isLoadingSuppliers}
              placeholder={t('orders.selectSupplierPlaceholder')}
              searchPlaceholder={t('orders.searchSupplierPlaceholder')}
              emptyText={t('orders.emptySupplierText')}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {t('orders.orderDateRequired')}
            </label>
            <DatePicker
              value={orderDate}
              onChange={(val) => setHeader({ orderDate: val })}
              placeholder={t('orders.pickOrderDate')}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {t('orders.expectedDeliveryDate')}
            </label>
            <DatePicker
              value={expectedDeliveryDate}
              minDate={orderDate}
              onChange={(val) => setHeader({ expectedDeliveryDate: val })}
              placeholder={t('orders.pickDeliveryDate')}
              allowClear
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <CreditCard className="w-3.5 h-3.5" />
              {t('orders.paymentTerms')}
            </label>
            <Input
              placeholder={t('orders.paymentTermsPlaceholder')}
              value={paymentTerms}
              onChange={(e) => setHeader({ paymentTerms: e.target.value })}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <FileText className="w-3.5 h-3.5" />
              {t('orders.referenceNumber')}
            </label>
            <Input
              placeholder={t('orders.referencePlaceholder')}
              value={referenceNumber}
              onChange={(e) => setHeader({ referenceNumber: e.target.value })}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
              {t('orders.notesLabel')}
            </label>
            <Input
              placeholder={t('orders.notesPlaceholder')}
              value={notes}
              onChange={(e) => setHeader({ notes: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      {/* Line Items Table */}
      <PurchaseOrderLineItemsTable
        lines={lines}
        supplierId={supplierId}
        orderDate={orderDate}
        onAddLine={addLine}
        onRemoveLine={removeLine}
      />

      {/* Summary Section */}
      <div className="flex justify-end">
        <div className="w-full md:w-96">
          <PurchaseOrderFinancialSummary
            subtotal={subtotal}
            discountAmount={discountAmount}
            taxAmount={taxAmount}
            grandTotal={grandTotal}
            linesCount={lines.length}
          />
        </div>
      </div>
    </div>
  );
}

