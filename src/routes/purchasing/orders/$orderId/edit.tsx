/**
 * Edit Draft Purchase Order & Resubmit Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/orders/$orderId/edit
 */

import React, { useState, useMemo, useEffect } from 'react';
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ShoppingBag,
  Save,
  Send,
  Building,
  Warehouse as WarehouseIcon,
  Users,
  Calendar,
  CreditCard,
  FileText,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { VirtualCombobox, type VirtualComboboxOption } from '@/components/ui/virtual-combobox';
import { DatePicker } from '@/components/ui/date-picker';
import { usePurchaseOrderStore } from '@/modules/purchasing/stores/purchase-order.store';
import { PurchaseOrderLineItemsTable } from '@/modules/purchasing/components/orders/PurchaseOrderLineItemsTable';
import { PurchaseOrderFinancialSummary } from '@/modules/purchasing/components/orders/PurchaseOrderFinancialSummary';
import { POReturnedFeedbackBanner } from '@/modules/purchasing/components/orders/POReturnedFeedbackBanner';
import { formatPurchasingError } from '@/modules/purchasing/utils/error-formatter';
import {
  getPurchaseOrderServerFn,
  updateDraftPurchaseOrderServerFn,
  submitPurchaseOrderServerFn,
  listPurchasingBranchesServerFn,
  listPurchasingWarehousesServerFn,
  listPurchasingSuppliersServerFn,
} from '@/modules/purchasing/api/purchase-orders.api';

export const Route = createFileRoute('/purchasing/orders/$orderId/edit')({
  component: EditPurchaseOrderPage,
});

function EditPurchaseOrderPage() {
  const { t } = useTranslation('purchasing');
  const { orderId } = Route.useParams();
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
    currencyId,
    exchangeRate,
    hydratedOrderId,
    hydratedVersion,
    isDirty,
    lines,
    subtotal,
    discountAmount,
    taxAmount,
    grandTotal,
    setHeader,
    addLine,
    updateLine,
    removeLine,
    hydrateFromPO,
    syncFromPO,
    clearStore,
  } = usePurchaseOrderStore();

  const { data: po, isLoading: isLoadingPO } = useQuery({
    queryKey: ['purchase-order', orderId],
    queryFn: () => getPurchaseOrderServerFn({ data: orderId }),
    refetchOnWindowFocus: false,
  });

  // Hydrate Zustand form state safely under React StrictMode and protect unsaved edits
  useEffect(() => {
    if (!po) return;
    syncFromPO(po);
  }, [po, syncFromPO]);

  useEffect(() => {
    return () => {
      clearStore();
    };
  }, [clearStore]);

  const hasNewerServerVersion = Boolean(
    po &&
      hydratedOrderId === po.id &&
      hydratedVersion !== null &&
      hydratedVersion !== `${po.id}:${po.updatedAt}` &&
      isDirty
  );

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

  const branchOptions: VirtualComboboxOption[] = useMemo(() => {
    const mapped: VirtualComboboxOption[] = branches.map((b) => ({
      value: b.id,
      label: `[${b.branchCode}] ${b.name}`,
      code: b.branchCode,
      subLabel: b.branchTypeName ? t('orders.typePrefix', { type: b.branchTypeName }) : (b.email ?? undefined),
      badge: t('common.active'),
      keywords: [b.branchCode, b.name, b.branchTypeName],
    }));
    if (po && branchId === po.branchId && !mapped.some((b) => b.value === po.branchId)) {
      mapped.unshift({
        value: po.branchId,
        label: po.branchName || t('orders.branchFallback', { id: po.branchId }),
        code: '',
        subLabel: t('orders.savedOnDraftPo'),
        badge: t('orders.currentBadge'),
        keywords: [po.branchName],
      });
    }
    return mapped;
  }, [branches, po, branchId, t]);

  const warehouseOptions: VirtualComboboxOption[] = useMemo(() => {
    const mapped: VirtualComboboxOption[] = warehouses.map((w) => ({
      value: w.id,
      label: `[${w.warehouseCode}] ${w.name}`,
      code: w.warehouseCode,
      subLabel: `${w.warehouseTypeName}${w.isCentral ? ` • ${t('common.central')}` : ''}`,
      badge: w.isCentral ? t('common.central') : w.warehouseStatusName,
      keywords: [w.warehouseCode, w.name, w.warehouseTypeName],
    }));
    if (
      po &&
      warehouseId === po.warehouseId &&
      branchId === po.branchId &&
      !mapped.some((w) => w.value === po.warehouseId)
    ) {
      mapped.unshift({
        value: po.warehouseId,
        label: po.warehouseCode ? `[${po.warehouseCode}] ${po.warehouseName}` : (po.warehouseName || t('orders.warehouseFallback', { id: po.warehouseId })),
        code: po.warehouseCode || undefined,
        subLabel: po.isVirtualTransitWarehouse ? t('orders.virtualTransitWarehouse') : t('orders.savedOnDraftPo'),
        badge: po.isVirtualTransitWarehouse ? t('orders.virtualTransit') : t('orders.currentBadge'),
        keywords: [po.warehouseCode || '', po.warehouseName],
      });
    }
    return mapped;
  }, [warehouses, po, branchId, warehouseId, t]);

  const supplierOptions: VirtualComboboxOption[] = useMemo(() => {
    const mapped: VirtualComboboxOption[] = suppliers.map((s) => ({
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
    if (po && supplierId === po.supplierId && !mapped.some((s) => s.value === po.supplierId)) {
      mapped.unshift({
        value: po.supplierId,
        label: po.supplierCode ? `[${po.supplierCode}] ${po.supplierName}` : (po.supplierName || t('orders.supplierFallback', { id: po.supplierId })),
        code: po.supplierCode || undefined,
        subLabel: t('orders.savedOnDraftPo'),
        badge: t('orders.currentBadge'),
        keywords: [po.supplierCode, po.supplierName],
      });
    }
    return mapped;
  }, [suppliers, po, supplierId, t]);

  const handleBranchChange = (newBranchId: string) => {
    if (newBranchId === branchId) return;
    setHeader({
      branchId: newBranchId,
      warehouseId: '',
    });
  };

  const handleSupplierChange = (newSupplierId: string) => {
    const selected = suppliers.find((s) => s.id === newSupplierId);
    setHeader({
      supplierId: newSupplierId,
      paymentTerms: !paymentTerms && selected?.paymentTerms ? selected.paymentTerms : paymentTerms,
    });
  };

  const buildUpdatePayload = () => {
    if (!branchId || !warehouseId || !supplierId) {
      throw new Error(t('orders.errMissingScoping'));
    }
    if (lines.length === 0) {
      throw new Error(t('orders.errMissingLines'));
    }

    return {
      purchaseOrderId: orderId,
      branchId,
      warehouseId,
      supplierId,
      orderDate,
      expectedDeliveryDate: expectedDeliveryDate || null,
      currencyId: currencyId ?? null,
      exchangeRate: exchangeRate || '1.000000',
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
    };
  };

  const saveDraftMutation = useMutation({
    mutationFn: async (resubmitAfterSave: boolean) => {
      setErrorMessage(null);
      const payload = buildUpdatePayload();
      const updated = await updateDraftPurchaseOrderServerFn({ data: payload });
      if (resubmitAfterSave) {
        return await submitPurchaseOrderServerFn({
          data: {
            purchaseOrderId: orderId,
            comments: 'Corrected and resubmitted for approval',
          },
        });
      }
      return updated;
    },
    onSuccess: (updatedPO) => {
      clearStore();
      queryClient.setQueryData(['purchase-order', orderId], updatedPO);
      queryClient.invalidateQueries({ queryKey: ['purchase-order', orderId] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      navigate({ to: '/purchasing/orders/$orderId', params: { orderId } });
    },
    onError: (err: unknown) => {
      setErrorMessage(formatPurchasingError(err, t('orders.errUpdateFailed')));
    },
  });

  if (isLoadingPO) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        {t('orders.loadingForEdit')}
      </div>
    );
  }

  if (!po) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <Card>
          <CardContent className="pt-6 space-y-4 text-center">
            <p className="text-muted-foreground">{t('orders.notFound')}</p>
            <Link to="/purchasing/orders">
              <Button variant="outline" size="sm">
                {t('orders.backToOrders')}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (po.status !== 'DRAFT') {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="flex items-center gap-2 text-amber-600 font-semibold">
              <AlertCircle className="w-5 h-5" />
              <span>{t('orders.cannotEditTitle')}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {t('orders.cannotEditDesc', {
                poNumber: po.poNumber,
                status: t(`status.${po.status}`, { defaultValue: po.status }),
              })}
            </p>
            <Link to="/purchasing/orders/$orderId" params={{ orderId: po.id }}>
              <Button variant="outline" size="sm" className="flex items-center gap-1.5">
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                {t('orders.backToOrderDetails')}
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/purchasing/orders/$orderId" params={{ orderId: po.id }}>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <ShoppingBag className="w-6 h-6 text-primary" />
              {t('orders.editDraftTitle')} <span className="font-mono">{po.poNumber}</span>
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('orders.editDraftSubtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saveDraftMutation.isPending}
            onClick={() => {
              clearStore();
              navigate({ to: '/purchasing/orders/$orderId', params: { orderId } });
            }}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => saveDraftMutation.mutate(false)}
            disabled={saveDraftMutation.isPending}
            className="flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            {saveDraftMutation.isPending ? t('orders.saving') : t('orders.saveDraft')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => saveDraftMutation.mutate(true)}
            disabled={saveDraftMutation.isPending}
            className="flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            {saveDraftMutation.isPending ? t('orders.submitting') : t('orders.saveAndResubmit')}
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-md border border-destructive/30 bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {hasNewerServerVersion && po && (
        <div className="p-4 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {t('orders.staleVersionBanner')}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => hydrateFromPO(po)}
            className="shrink-0 flex items-center gap-1.5 border-amber-500/40 hover:bg-amber-500/20"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t('orders.reloadLatest')}
          </Button>
        </div>
      )}

      <POReturnedFeedbackBanner status={po.status} approvals={po.approvals} />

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

      {/* Line Items Table with Add / Edit / Remove */}
      <PurchaseOrderLineItemsTable
        lines={lines}
        supplierId={supplierId}
        orderDate={orderDate}
        onAddLine={addLine}
        onUpdateLine={updateLine}
        onRemoveLine={removeLine}
        currencyCode={po.currencyCode || 'EGP'}
      />

      {/* Summary Section */}
      <div className="flex justify-end">
        <div className="w-full md:w-96">
          <PurchaseOrderFinancialSummary
            subtotal={subtotal}
            discountAmount={discountAmount}
            taxAmount={taxAmount}
            grandTotal={grandTotal}
            currencyCode={po.currencyCode || 'EGP'}
            linesCount={lines.length}
          />
        </div>
      </div>
    </div>
  );
}
