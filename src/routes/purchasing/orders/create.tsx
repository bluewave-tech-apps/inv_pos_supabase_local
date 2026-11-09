/**
 * Create Purchase Order Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/orders/create
 */

import React, { useState } from 'react';
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { usePurchaseOrderStore } from '@/modules/purchasing/stores/purchase-order.store';
import { PurchaseOrderLineItemsTable } from '@/modules/purchasing/components/orders/PurchaseOrderLineItemsTable';
import { PurchaseOrderFinancialSummary } from '@/modules/purchasing/components/orders/PurchaseOrderFinancialSummary';
import { createPurchaseOrderServerFn } from '@/modules/purchasing/api/purchase-orders.api';

export const Route = createFileRoute('/purchasing/orders/create')({
  component: CreatePurchaseOrderPage,
});

export function CreatePurchaseOrderPage() {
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

  const createMutation = useMutation({
    mutationFn: async () => {
      setErrorMessage(null);
      if (!branchId || !warehouseId || !supplierId) {
        throw new Error('Branch, Warehouse, and Supplier are required.');
      }
      if (lines.length === 0) {
        throw new Error('At least one order line item is required.');
      }

      return await createPurchaseOrderServerFn({
        data: {
          companyId: '', // Filled by server context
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
    onError: (err: any) => {
      setErrorMessage(err.message || 'Failed to create Purchase Order.');
    },
  });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/purchasing/orders">
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <ShoppingBag className="w-6 h-6 text-primary" />
              Create Purchase Order
            </h1>
            <p className="text-sm text-muted-foreground">
              Draft commercial procurement commitment with single-warehouse scoping.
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
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => createMutation.mutate()}
            disabled={createMutation.isPending}
            className="flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" />
            {createMutation.isPending ? 'Saving...' : 'Save Draft PO'}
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
          <CardTitle className="text-base font-semibold">Commercial & Scoping Details</CardTitle>
        </CardHeader>
        <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <Building className="w-3.5 h-3.5" />
              Branch ID *
            </label>
            <Input
              placeholder="Branch ID (e.g. 1)"
              value={branchId}
              onChange={(e) => setHeader({ branchId: e.target.value })}
              required
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <WarehouseIcon className="w-3.5 h-3.5" />
              Receiving Warehouse ID *
            </label>
            <Input
              placeholder="Warehouse ID (e.g. 1)"
              value={warehouseId}
              onChange={(e) => setHeader({ warehouseId: e.target.value })}
              required
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <Users className="w-3.5 h-3.5" />
              Supplier ID *
            </label>
            <Input
              placeholder="Supplier ID (e.g. 1)"
              value={supplierId}
              onChange={(e) => setHeader({ supplierId: e.target.value })}
              required
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Order Date *
            </label>
            <Input
              type="date"
              value={orderDate}
              onChange={(e) => setHeader({ orderDate: e.target.value })}
              required
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Expected Delivery Date
            </label>
            <Input
              type="date"
              value={expectedDeliveryDate}
              onChange={(e) => setHeader({ expectedDeliveryDate: e.target.value })}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <CreditCard className="w-3.5 h-3.5" />
              Payment Terms
            </label>
            <Input
              placeholder="e.g. NET 30, Cash on Delivery"
              value={paymentTerms}
              onChange={(e) => setHeader({ paymentTerms: e.target.value })}
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 mb-1.5">
              <FileText className="w-3.5 h-3.5" />
              Supplier Quotation / Reference #
            </label>
            <Input
              placeholder="External quote / quotation reference"
              value={referenceNumber}
              onChange={(e) => setHeader({ referenceNumber: e.target.value })}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
              Notes / Instructions
            </label>
            <Input
              placeholder="Delivery instructions..."
              value={notes}
              onChange={(e) => setHeader({ notes: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      {/* Line Items Table */}
      <PurchaseOrderLineItemsTable
        lines={lines}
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

