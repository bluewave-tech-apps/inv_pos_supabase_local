/**
 * POS Held / Suspended Orders Modal (Hold Active Order & Resume / Void Held Carts)
 * Feature: 014-pos-management-module
 */

import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PauseCircle,
  Play,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Search,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { SuspendedCartsTable } from './SuspendedCartsTable';
import {
  cancelSuspendedPOSCartServerFn,
  listSuspendedPOSCartsServerFn,
  resumePOSCartServerFn,
  suspendPOSCartServerFn,
} from '../api/pos-checkout.api';
import { usePOSCartStore } from '../stores/pos-cart.store';
import type { PosSuspendedCartDto } from '../types/pos.types';

export interface PosHeldOrdersModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: 'hold' | 'list';
  currencySymbol?: string;
}

export function PosHeldOrdersModal({
  open,
  onOpenChange,
  initialTab = 'list',
  currencySymbol = '$',
}: PosHeldOrdersModalProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'hold' | 'list'>(initialTab);
  const [cartReference, setCartReference] = useState('');
  const [notes, setNotes] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    messages: string[];
  } | null>(null);

  const {
    selectedTerminalId,
    selectedSessionId,
    selectedWarehouseId,
    customerId,
    appliedCoupons,
    items,
    clearCart,
    setResumedFromSuspendedCartId,
    setCustomer,
    addItem,
    updateItemQuantity,
    updateItemWarehouse,
    updateItemDiscount,
    addCouponCode,
    getTotals,
  } = usePOSCartStore();

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setFeedback(null);
    }
  }, [open, initialTab]);

  const { data: carts = [], isLoading, refetch } = useQuery({
    queryKey: ['pos-suspended-carts', selectedTerminalId],
    enabled: open,
    queryFn: () =>
      listSuspendedPOSCartsServerFn({
        data: {
          terminalId: selectedTerminalId || undefined,
          status: 'SUSPENDED',
        },
      }),
  });

  const filteredCarts = carts.filter((c) => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      c.cartReference.toLowerCase().includes(q) ||
      (c.customerName ?? '').toLowerCase().includes(q) ||
      (c.notes ?? '').toLowerCase().includes(q)
    );
  });

  const holdMutation = useMutation({
    mutationFn: () => {
      if (!selectedTerminalId || items.length === 0) {
        throw new Error('Select an active terminal and add at least one item before holding the order.');
      }
      return suspendPOSCartServerFn({
        data: {
          posTerminalId: selectedTerminalId,
          posSessionId: selectedSessionId || null,
          customerId: customerId || null,
          cartReference: cartReference.trim() || undefined,
          couponCodes: appliedCoupons,
          notes: notes.trim() || null,
          lines: items.map((it) => ({
            inventoryItemId: it.inventoryItemId,
            warehouseId: it.warehouseId || selectedWarehouseId || '1',
            unitOfMeasureId: it.unitOfMeasureId,
            quantity: it.quantity,
            manualUnitPrice: it.isManualPriceOverride ? it.unitPrice : null,
            manualDiscountAmount: it.discountAmount,
            notes: it.notes || null,
          })),
        },
      });
    },
    onSuccess: (held) => {
      clearCart();
      setCartReference('');
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['pos-suspended-carts'] });
      void refetch();
      setActiveTab('list');
      setFeedback({
        type: 'success',
        messages: [`Order parked under reference ${held.cartReference}.`],
      });
    },
    onError: (err: any) => {
      setFeedback({
        type: 'error',
        messages: [err?.message || 'Failed to hold order.'],
      });
    },
  });

  const handleResume = async (cart: PosSuspendedCartDto) => {
    setBusyId(cart.id);
    setFeedback(null);
    try {
      const res = await resumePOSCartServerFn({ data: { cartId: cart.id } });
      clearCart();
      setResumedFromSuspendedCartId(res.cart.id);

      if (res.cart.customerId) {
        setCustomer({
          customerId: res.cart.customerId,
          customerName: res.cart.customerName || 'Customer',
        });
      }

      for (const coupon of res.cart.couponCodes ?? []) {
        addCouponCode(coupon);
      }

      const warnMap = new Map(
        (res.availabilityWarnings ?? []).map((w) => [w.inventoryItemId, w])
      );

      for (const l of res.cart.lines) {
        const stockInfo = warnMap.get(l.inventoryItemId);
        addItem({
          inventoryItemId: l.inventoryItemId,
          sku: l.itemCode || l.inventoryItemId,
          name: l.itemName || `Item #${l.inventoryItemId}`,
          unitOfMeasureId: l.unitOfMeasureId,
          unitSymbol: 'pc',
          unitPrice: (l.manualUnitPrice ?? 25).toFixed(4),
          availableStock: stockInfo?.availableQuantity ?? '100.0000',
        });
        updateItemQuantity(l.inventoryItemId, l.quantity.toFixed(4));
        updateItemWarehouse(l.inventoryItemId, l.warehouseId);
        if (Number(l.manualDiscountAmount) > 0) {
          updateItemDiscount(l.inventoryItemId, l.manualDiscountAmount.toFixed(4));
        }
      }

      queryClient.invalidateQueries({ queryKey: ['pos-suspended-carts'] });
      void refetch();

      const insufficient = (res.availabilityWarnings ?? []).filter((w) => !w.sufficient);
      if (insufficient.length > 0) {
        setFeedback({
          type: 'warning',
          messages: [
            `Resumed order ${res.cart.cartReference} with stock warnings:`,
            ...insufficient.map(
              (w) =>
                `Item #${w.inventoryItemId}: requested ${w.requestedQuantity}, only ${w.availableQuantity} available.`
            ),
          ],
        });
      } else {
        onOpenChange(false);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        messages: [err?.message || 'Unable to resume held order.'],
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (cart: PosSuspendedCartDto) => {
    setBusyId(cart.id);
    setFeedback(null);
    try {
      await cancelSuspendedPOSCartServerFn({
        data: { cartId: cart.id, reason: 'Voided from POS Terminal Cashier' },
      });
      queryClient.invalidateQueries({ queryKey: ['pos-suspended-carts'] });
      void refetch();
      setFeedback({
        type: 'success',
        messages: [`Held order ${cart.cartReference} voided.`],
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        messages: [err?.message || 'Unable to void held order.'],
      });
    } finally {
      setBusyId(null);
    }
  };

  const totals = getTotals();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[760px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PauseCircle className="w-5 h-5 text-amber-500" />
            Hold &amp; Resume Orders
          </DialogTitle>
          <DialogDescription>
            Park the active customer order without reserving physical warehouse inventory, or
            resume a held order back into the register cart.
          </DialogDescription>
        </DialogHeader>

        {feedback && (
          <div
            className={`p-3 rounded-lg border text-xs space-y-1 ${
              feedback.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : feedback.type === 'warning'
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-destructive/40 bg-destructive/10 text-destructive'
            }`}
          >
            {feedback.messages.map((m, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                {idx === 0 &&
                  (feedback.type === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  ))}
                <span>{m}</span>
              </div>
            ))}
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as 'hold' | 'list')}
          className="space-y-4"
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="list" className="text-xs gap-1.5">
              <Play className="w-3.5 h-3.5" />
              Held Orders ({carts.length})
            </TabsTrigger>
            <TabsTrigger value="hold" className="text-xs gap-1.5" disabled={items.length === 0}>
              <PauseCircle className="w-3.5 h-3.5" />
              Hold Current Cart ({items.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="space-y-3">
            <PermissionGate
              anyOf={['pos.cart.resume', 'pos.sale.create']}
              fallback={
                <p className="text-xs text-destructive py-6 text-center">
                  You do not have permission (pos.cart.resume) to view or resume held orders.
                </p>
              }
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Filter held orders by reference tag, customer, or note..."
                    className="pl-9 h-8 text-xs"
                  />
                </div>
                <Badge variant="outline" className="text-xs">
                  {filteredCarts.length} Suspended
                </Badge>
              </div>

              {isLoading ? (
                <div className="py-10 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading held orders...
                </div>
              ) : (
                <SuspendedCartsTable
                  carts={filteredCarts}
                  onResume={handleResume}
                  onCancel={handleCancel}
                  isBusyId={busyId}
                />
              )}
            </PermissionGate>
          </TabsContent>

          <TabsContent value="hold" className="space-y-4">
            <PermissionGate
              anyOf={['pos.cart.suspend', 'pos.sale.create']}
              fallback={
                <p className="text-xs text-destructive py-6 text-center">
                  You do not have permission (pos.cart.suspend) to hold orders.
                </p>
              }
            >
              <div className="p-3 rounded-lg border bg-muted/20 flex items-center justify-between text-xs">
                <span>
                  Active Cart: <strong>{items.length} line(s)</strong>
                </span>
                <span className="font-bold text-primary">
                  Total: {currencySymbol}
                  {Number(totals.grandTotal).toFixed(2)}
                </span>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Hold Reference Tag (Optional)</Label>
                  <Input
                    value={cartReference}
                    onChange={(e) => setCartReference(e.target.value)}
                    placeholder="e.g. COUNTER-WAIT-1, CUSTOMER-WALLET"
                    className="h-9 text-xs font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Cashier Notes (Optional)</Label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Customer stepped out to fetch card..."
                    className="h-9 text-xs"
                  />
                </div>

                <Button
                  type="button"
                  className="w-full"
                  disabled={items.length === 0 || !selectedTerminalId || holdMutation.isPending}
                  onClick={() => holdMutation.mutate()}
                >
                  {holdMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Holding Order...
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-4 h-4 mr-2" />
                      Confirm Hold Order
                    </>
                  )}
                </Button>
              </div>
            </PermissionGate>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
