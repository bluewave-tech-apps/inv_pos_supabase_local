/**
 * Point of Sale (POS) Terminal Cashier Route
 * Feature: 010-transactions-management (US1: T020)
 * @module routes/pos/index
 */

import React, { useState, useEffect } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Monitor,
  Warehouse,
  Clock,
  Receipt,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  listPOSTerminalsServerFn,
  lookupPOSProductsServerFn,
  listCustomersServerFn,
  executePOSCheckoutServerFn,
} from '@/modules/pos/api/pos-checkout.api';
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store';
import { POSProductGrid } from '@/modules/pos/components/POSProductGrid';
import { POSCart } from '@/modules/pos/components/POSCart';
import {
  POSPaymentModal,
  type SplitPaymentLine,
} from '@/modules/pos/components/POSPaymentModal';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';

export const Route = createFileRoute('/pos/')({
  component: POSTerminalCashierPage,
});

function POSTerminalCashierPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<any | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const {
    selectedTerminalId,
    selectedSessionId,
    selectedWarehouseId,
    customerId,
    availableStoreCredit,
    items,
    appliedCoupons,
    setTerminalSession,
    clearCart,
    getTotals,
  } = usePOSCartStore();

  const { data: terminals = [], refetch: refetchTerminals } = useQuery({
    queryKey: ['pos-terminals'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
  });

  useEffect(() => {
    if (!selectedTerminalId && terminals.length > 0) {
      const first = terminals[0];
      setTerminalSession({
        terminalId: first.id,
        sessionId: first.activeSessionId,
        warehouseId: first.defaultWarehouseId,
      });
    }
  }, [terminals, selectedTerminalId, setTerminalSession]);

  const { data: products = [], isLoading: isProductsLoading, refetch: refetchProducts } = useQuery({
    queryKey: ['pos-products', selectedWarehouseId, searchQuery],
    enabled: Boolean(selectedWarehouseId),
    queryFn: () =>
      lookupPOSProductsServerFn({
        data: {
          warehouseId: selectedWarehouseId!,
          search: searchQuery || undefined,
          limit: 40,
        },
      }),
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['pos-customers'],
    queryFn: () => listCustomersServerFn({ data: { onlyActive: true, limit: 100 } }),
  });

  const checkoutMutation = useMutation({
    mutationFn: (payments: SplitPaymentLine[]) => {
      if (!selectedTerminalId || !selectedSessionId) {
        throw new Error('Please select a terminal with an active OPEN session before checkout.');
      }
      return executePOSCheckoutServerFn({
        data: {
          posTerminalId: selectedTerminalId,
          posSessionId: selectedSessionId,
          customerId,
          exchangeRate: '1.000000',
          allowPartialPayment: false,
          couponCodes: appliedCoupons,
          idempotencyKey: `POS-${selectedTerminalId}-${Date.now()}`,
          items: items.map((i) => ({
            inventoryItemId: i.inventoryItemId,
            quantity: i.quantity,
            unitOfMeasureId: i.unitOfMeasureId,
            unitPrice: i.unitPrice,
            discountAmount: i.discountAmount,
            taxRatePercent: i.taxRatePercent,
            taxAmount: i.taxAmount,
            priceListId: i.priceListId,
            priceListVersionId: i.priceListVersionId,
            basePrice: i.basePrice,
            priceSource: i.priceSource,
            pricingSnapshot: i.pricingSnapshot,
            manualPriceReason: i.manualPriceReason,
            approvedByUserId: i.approvedByUserId,
          })),
          payments: payments.map((p) => ({
            paymentMethod: p.paymentMethod,
            amount: p.amount,
            paymentReference: p.paymentReference || null,
          })),
        },
      });
    },
    onSuccess: (res) => {
      setLastReceipt(res);
      setCheckoutError(null);
      setIsPaymentModalOpen(false);
      clearCart();
      refetchProducts();
    },
    onError: (err: any) => {
      setCheckoutError(err?.message || 'Checkout failed.');
    },
  });

  const totals = getTotals();

  return (
    <ScreenGuard screenKey="pos.terminal">
      <div className="p-4 md:p-6 space-y-4 max-w-[1600px] mx-auto">
      {/* Terminal Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Monitor className="w-6 h-6 text-primary" />
            POS Terminal Cashier
          </h1>
          <p className="text-xs text-muted-foreground">
            Live warehouse stock verification, split-tender checkout, and thermal receipt generation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedTerminalId || ''}
            onChange={(e) => {
              const t = terminals.find((term) => term.id === e.target.value);
              if (t) {
                setTerminalSession({
                  terminalId: t.id,
                  sessionId: t.activeSessionId,
                  warehouseId: t.defaultWarehouseId,
                });
              }
            }}
            className="h-9 rounded-md border bg-background px-3 text-xs font-medium"
          >
            {terminals.length === 0 && <option value="">No Active POS Terminals</option>}
            {terminals.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code} — {t.name} ({t.defaultWarehouseName})
              </option>
            ))}
          </select>

          <Badge
            variant={selectedSessionId ? 'default' : 'destructive'}
            className="flex items-center gap-1 py-1"
          >
            <Clock className="w-3.5 h-3.5" />
            {selectedSessionId ? `Session #${selectedSessionId} OPEN` : 'No Open Session'}
          </Badge>

          <Link to="/pos/sessions">
            <Button variant="outline" size="sm">
              Manage Drawer Session
            </Button>
          </Link>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              refetchTerminals();
              refetchProducts();
            }}
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {checkoutError && (
        <div className="p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{checkoutError}</span>
        </div>
      )}

      {lastReceipt && (
        <Card className="border-emerald-300 bg-emerald-500/5">
          <CardContent className="p-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>
                Posted Invoice <strong>{lastReceipt.invoiceNumber}</strong> — Total:{' '}
                <strong>${Number(lastReceipt.totalAmount).toFixed(2)}</strong> | Change Due:{' '}
                <strong>${Number(lastReceipt.changeDue).toFixed(2)}</strong>
              </span>
            </div>
            <Button variant="outline" size="sm" onClick={() => setLastReceipt(null)}>
              <Receipt className="w-3.5 h-3.5 mr-1" />
              Dismiss Receipt
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Main Split View: Product Grid (Left 8 cols) + Active Cart (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <POSProductGrid
            products={products}
            isLoading={isProductsLoading}
            onSearchChange={setSearchQuery}
          />
        </div>
        <div className="lg:col-span-4">
          <POSCart
            customers={customers}
            onProceedToPayment={() => setIsPaymentModalOpen(true)}
          />
        </div>
      </div>

      <POSPaymentModal
        isOpen={isPaymentModalOpen}
        grandTotal={totals.grandTotal}
        availableStoreCredit={availableStoreCredit}
        hasCustomer={Boolean(customerId)}
        isSubmitting={checkoutMutation.isPending}
        onClose={() => setIsPaymentModalOpen(false)}
        onConfirmCheckout={async (payments) => {
          await checkoutMutation.mutateAsync(payments);
        }}
      />
      </div>
    </ScreenGuard>
  );
}

