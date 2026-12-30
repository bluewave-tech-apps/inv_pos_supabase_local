/**
 * Create Purchase Receipt Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/receipts/create
 */

import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '@/lib/i18n/format';
import {
  ArrowLeft,
  Truck,
  Save,
  Building,
  Warehouse as WarehouseIcon,
  Users,
  Calendar,
  FileText,
  AlertCircle,
  PackageCheck,
  CheckCircle2,
  AlertTriangle,
  PackagePlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { usePurchaseReceiveStore } from '@/modules/purchasing/stores/purchase-receive.store';
import { GoodsReceivingLinesTable } from '@/modules/purchasing/components/receiving/GoodsReceivingLinesTable';
import { BatchSerialEntryModal } from '@/modules/purchasing/components/receiving/BatchSerialEntryModal';
import {
  AssociateInventoryItemModal,
  type AssociateInventoryLineContext,
} from '@/modules/purchasing/components/receiving/AssociateInventoryItemModal';
import { formatPurchasingError } from '@/modules/purchasing/utils/error-formatter';
import {
  getPOLineBalancesServerFn,
  createPurchaseReceiptServerFn,
} from '@/modules/purchasing/api/purchase-receiving.api';
import {
  getPurchaseOrderServerFn,
  listPurchaseOrdersServerFn,
} from '@/modules/purchasing/api/purchase-orders.api';
import type { TrackingItemInput } from '@/modules/purchasing/schemas/purchase-receipt.schema';

interface SearchParams {
  orderId?: string;
}

export const Route = createFileRoute('/purchasing/receipts/create')({
  validateSearch: (search: Record<string, unknown>): SearchParams => ({
    orderId: typeof search.orderId === 'string' ? search.orderId : undefined,
  }),
  component: CreatePurchaseReceiptPage,
});

function CreatePurchaseReceiptPage() {
  const { t, i18n } = useTranslation('purchasing');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const searchParams = Route.useSearch();
  const [selectedOrderId, setSelectedOrderId] = useState<string>(searchParams.orderId || '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [associatingLine, setAssociatingLine] = useState<AssociateInventoryLineContext | null>(null);
  const [trackingLine, setTrackingLine] = useState<{
    lineIndex: number;
    productName: string;
    sku: string;
    inventoryItemId: string;
    receivedQuantity: string;
    trackingItems: TrackingItemInput[];
  } | null>(null);

  useEffect(() => {
    if (searchParams.orderId && searchParams.orderId !== selectedOrderId) {
      setSelectedOrderId(searchParams.orderId);
    }
  }, [searchParams.orderId]);

  const {
    purchaseOrderId,
    poNumber,
    branchId,
    warehouseId,
    supplierId,
    supplierName,
    deliveryNoteNumber,
    receivedDate,
    notes,
    lines,
    setHeader,
    initFromPOLines,
    updateLineQuantity,
    updateLinePrice,
    setLineTrackingItems,
    setLineInventoryItem,
    clearStore,
  } = usePurchaseReceiveStore();

  // Query eligible approved or partially received purchase orders
  const { data: approvedOrdersData, isLoading: isLoadingOrders } = useQuery({
    queryKey: ['eligible-purchase-orders-for-receipt'],
    queryFn: async () => {
      return await listPurchaseOrdersServerFn({
        data: {
          statuses: ['APPROVED', 'PARTIALLY_RECEIVED'],
          pageSize: 50,
        },
      });
    },
  });

  // Query order details & line balances when order is selected
  const { data: poDetails, isLoading: isLoadingPO } = useQuery({
    queryKey: ['purchase-order-details-for-receipt', selectedOrderId],
    queryFn: async () => {
      if (!selectedOrderId) return null;
      return await getPurchaseOrderServerFn({ data: selectedOrderId });
    },
    enabled: Boolean(selectedOrderId),
  });

  const { data: lineBalances, isLoading: isLoadingBalances } = useQuery({
    queryKey: ['po-line-balances', selectedOrderId],
    queryFn: async () => {
      if (!selectedOrderId) return null;
      return await getPOLineBalancesServerFn({ data: selectedOrderId });
    },
    enabled: Boolean(selectedOrderId),
  });

  // When PO details and line balances are loaded, initialize store
  useEffect(() => {
    if (poDetails && lineBalances) {
      initFromPOLines(
        {
          id: poDetails.id,
          poNumber: poDetails.poNumber,
          branchId: poDetails.branchId,
          warehouseId: poDetails.warehouseId,
          supplierId: poDetails.supplierId,
          supplierName: poDetails.supplierName || t('common.supplier'),
        },
        lineBalances
      );
    }
  }, [poDetails, lineBalances, initFromPOLines, t]);

  // Create receipt mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      setErrorMessage(null);
      if (!purchaseOrderId || !branchId || !warehouseId || !supplierId) {
        throw new Error(t('receipts.errSelectApprovedPo'));
      }

      const activeLines = lines.filter((l) => Number(l.receivedQuantity) > 0);
      if (activeLines.length === 0) {
        throw new Error(t('receipts.errNoReceivedQty'));
      }

      const missingInv = activeLines.find((l) => !l.inventoryItemId);
      if (missingInv) {
        throw new Error(
          t('receipts.errLineMissingInv', {
            lineNumber: missingInv.lineNumber,
            productName: missingInv.productName,
          })
        );
      }

      return await createPurchaseReceiptServerFn({
        data: {
          purchaseOrderId,
          branchId,
          warehouseId,
          supplierId,
          deliveryNoteNumber: deliveryNoteNumber || null,
          receivedDate,
          notes: notes || null,
          lines: activeLines.map((l) => ({
            purchaseOrderLineId: l.purchaseOrderLineId,
            lineNumber: l.lineNumber,
            productId: l.productId,
            variantId: l.variantId || null,
            inventoryItemId: l.inventoryItemId || null,
            receivingUomId: l.receivingUomId,
            conversionFactorSnapshot: l.conversionFactorSnapshot,
            receivedQuantity: l.receivedQuantity,
            actualSupplierPriceBase: l.actualSupplierPriceBase || l.poUnitPriceBase,
            acceptedBaseQuantity: l.acceptedBaseQuantity,
            damagedStockBaseQuantity: l.damagedStockBaseQuantity,
            damagedRejectedBaseQuantity: l.damagedRejectedBaseQuantity,
            rejectedBaseQuantity: l.rejectedBaseQuantity,
            quarantineBaseQuantity: l.quarantineBaseQuantity,
            notes: l.notes || null,
            trackingItems: l.trackingItems,
          })),
        },
      });
    },
    onSuccess: (receipt) => {
      clearStore();
      queryClient.invalidateQueries({ queryKey: ['purchase-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      navigate({
        to: '/purchasing/receipts/$receiptId',
        params: { receiptId: receipt.id },
      });
    },
    onError: (err: unknown) => {
      setErrorMessage(formatPurchasingError(err, t('receipts.errCreateFailed')));
    },
  });

  const totalBaseQty = lines.reduce(
    (sum, l) => sum + (Number(l.receivedBaseQuantity) || 0),
    0
  );
  const totalInspectionItems = lines.filter((l) => l.isInspectionRequired).length;
  const missingInventoryLines = lines.filter(
    (l) => Number(l.receivedQuantity) > 0 && !l.inventoryItemId
  );

  const openAssociateModalForIndex = (idx: number) => {
    const line = lines[idx];
    if (!line) return;
    setAssociatingLine({
      lineIndex: idx,
      lineNumber: line.lineNumber,
      productId: line.productId,
      productName: line.productName,
      sku: line.sku,
      variantId: line.variantId ?? null,
      purchaseOrderLineId: line.purchaseOrderLineId,
      baseUomId: line.baseUomId ?? null,
      baseUomCode: line.baseUomCode ?? null,
      baseUomName: line.baseUomName ?? null,
      trackBatchLot: line.trackBatchLot,
      trackSerialNumber: line.trackSerialNumber,
      trackExpiration: line.trackExpiration,
    });
  };

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Header & Navigation */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <Link to="/purchasing/receipts">
            <Button variant="ghost" size="icon" className="h-9 w-9">
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Truck className="h-6 w-6 text-primary" />
              {t('receipts.createTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('receipts.createSubtitle')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/purchasing/receipts">
            <Button variant="outline">{t('common.cancel')}</Button>
          </Link>
          <Button
            onClick={() => createMutation.mutate()}
            disabled={
              createMutation.isPending ||
              lines.length === 0 ||
              missingInventoryLines.length > 0
            }
            title={
              missingInventoryLines.length > 0
                ? t('receipts.associateAllTooltip')
                : undefined
            }
            className="gap-2"
          >
            <Save className="h-4 w-4" />
            {createMutation.isPending ? t('receipts.savingReceipt') : t('receipts.saveDraftReceipt')}
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg flex items-center gap-3 text-sm">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* PO Selection & Delivery Metadata */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-2 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-primary" />
              {t('receipts.sourceCardTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
                  <FileText className="h-3.5 w-3.5" /> {t('receipts.purchaseOrderRequired')}
                </label>
                <select
                  className="w-full h-9 px-3 rounded-md border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  value={selectedOrderId}
                  onChange={(e) => setSelectedOrderId(e.target.value)}
                  disabled={isLoadingOrders}
                >
                  <option value="">{t('receipts.selectApprovedPo')}</option>
                  {approvedOrdersData?.items.map((po) => (
                    <option key={po.id} value={po.id}>
                      {po.poNumber} — {po.supplierName} ({po.warehouseName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
                  <Calendar className="h-3.5 w-3.5" /> {t('receipts.receivedDateRequired')}
                </label>
                <Input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setHeader({ receivedDate: e.target.value })}
                  className="h-9"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
                  <Truck className="h-3.5 w-3.5" /> {t('receipts.deliveryNoteLabel')}
                </label>
                <Input
                  placeholder={t('receipts.deliveryNotePlaceholder')}
                  value={deliveryNoteNumber}
                  onChange={(e) => setHeader({ deliveryNoteNumber: e.target.value })}
                  className="h-9"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
                  <FileText className="h-3.5 w-3.5" /> {t('receipts.receivingNotesLabel')}
                </label>
                <Input
                  placeholder={t('receipts.receivingNotesPlaceholder')}
                  value={notes}
                  onChange={(e) => setHeader({ notes: e.target.value })}
                  className="h-9"
                />
              </div>
            </div>

            {/* Warehouse & Supplier Tags */}
            {poDetails && (
              <div className="pt-2 border-t flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <Users className="h-3.5 w-3.5 text-primary" /> {poDetails.supplierName}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Building className="h-3.5 w-3.5" /> {t('receipts.branchMeta', { name: poDetails.branchName })}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <WarehouseIcon className="h-3.5 w-3.5" /> {t('receipts.warehouseMeta', { name: poDetails.warehouseName })}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Dock Summary Card */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">{t('receipts.dockSummaryTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center text-sm">
              <span className="text-muted-foreground">{t('receipts.orderLinesLabel')}</span>
              <span className="font-semibold">{t('receipts.linesCount', { count: lines.length })}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-muted-foreground">{t('receipts.totalBaseUnitsLabel')}</span>
              <span className="font-mono font-bold text-foreground">
                {formatLocaleNumber(totalBaseQty, i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-muted-foreground">{t('receipts.inspectionItemsLabel')}</span>
              <span className="font-medium text-amber-600">
                {totalInspectionItems === 1
                  ? t('receipts.itemsSingular')
                  : t('receipts.itemsPlural', { count: totalInspectionItems })}
              </span>
            </div>

            <div className="pt-3 border-t">
              <div className="p-3 bg-muted/40 rounded-md text-xs text-muted-foreground space-y-1.5">
                <div className="flex items-center gap-1 font-medium text-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> {t('receipts.singleWarehouseTitle')}
                </div>
                <p>
                  {t('receipts.singleWarehouseDesc', {
                    warehouse: poDetails?.warehouseName || t('receipts.selectedAbove'),
                  })}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Missing InventoryItem Warning Banner */}
      {missingInventoryLines.length > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-semibold">
                {t('receipts.missingInvBannerTitle', { count: missingInventoryLines.length })}
              </p>
              <p className="text-xs opacity-90">
                {t('receipts.missingInvCreateDesc')}
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-amber-500/50 bg-background hover:bg-amber-500/10 gap-1.5 shrink-0"
            onClick={() => {
              const firstIdx = lines.findIndex(
                (l) => Number(l.receivedQuantity) > 0 && !l.inventoryItemId
              );
              if (firstIdx >= 0) openAssociateModalForIndex(firstIdx);
            }}
          >
            <PackagePlus className="h-4 w-4 text-amber-600" />
            {t('receipts.fixLineBtn', { lineNumber: missingInventoryLines[0].lineNumber })}
          </Button>
        </div>
      )}

      {/* Line Items Table */}
      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-semibold tracking-tight">{t('receipts.deliveryLinesTitle')}</h2>
          <span className="text-xs text-muted-foreground">
            {t('receipts.deliveryLinesHint')}
          </span>
        </div>

        {isLoadingPO || isLoadingBalances ? (
          <div className="p-12 text-center text-muted-foreground bg-card border rounded-md">
            {t('receipts.loadingPoBalances')}
          </div>
        ) : (
          <GoodsReceivingLinesTable
            lines={lines}
            onQuantityChange={(idx, qty) => updateLineQuantity(idx, qty)}
            onPriceChange={(idx, price) => updateLinePrice(idx, price)}
            onOpenAssociateInventoryModal={openAssociateModalForIndex}
            onOpenTrackingModal={(idx) => {
              const line = lines[idx];
              setTrackingLine({
                lineIndex: idx,
                productName: line.productName,
                sku: line.sku,
                inventoryItemId: line.inventoryItemId || '',
                receivedQuantity: line.receivedQuantity,
                trackingItems: line.trackingItems || [],
              });
            }}
          />
        )}
      </div>

      {/* Associate / Quick-Onboard Inventory Item Modal */}
      <AssociateInventoryItemModal
        isOpen={Boolean(associatingLine)}
        onClose={() => setAssociatingLine(null)}
        line={associatingLine}
        warehouseId={warehouseId}
        warehouseName={poDetails?.warehouseName}
        onAssociated={(res) => {
          if (associatingLine?.lineIndex !== undefined) {
            setLineInventoryItem(associatingLine.lineIndex, res);
          }
          queryClient.invalidateQueries({ queryKey: ['po-line-balances', selectedOrderId] });
          queryClient.invalidateQueries({ queryKey: ['purchasing-products'] });
          queryClient.invalidateQueries({ queryKey: ['inventory-items'] });
        }}
      />

      {/* Batch & Serial Entry Modal */}
      <BatchSerialEntryModal
        isOpen={Boolean(trackingLine)}
        onClose={() => setTrackingLine(null)}
        line={trackingLine}
        onSave={(lineIdx, items) => {
          setLineTrackingItems(lineIdx, items);
        }}
      />
    </div>
  );
}
