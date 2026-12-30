/**
 * POS Held / Suspended Orders Modal (Hold Active Order & Resume / Void Held Carts)
 * Feature: 014-pos-management-module
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('pos');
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
    appliedPromotionCodes,
    items,
    clearCart,
    setResumedFromSuspendedCartId,
    setCustomer,
    addItem,
    updateItemQuantity,
    updateItemWarehouse,
    updateItemDiscount,
    addCouponCode,
    addPromotionCode,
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
        throw new Error(t('cartOps.heldOrders.selectTerminalAndItem'));
      }
      return suspendPOSCartServerFn({
        data: {
          posTerminalId: selectedTerminalId,
          posSessionId: selectedSessionId || null,
          customerId: customerId || null,
          cartReference: cartReference.trim() || undefined,
          couponCodes: appliedCoupons,
          promotionCodes: appliedPromotionCodes,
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
        messages: [t('cartOps.heldOrders.orderParked', { reference: held.cartReference })],
      });
    },
    onError: (err: any) => {
      setFeedback({
        type: 'error',
        messages: [err?.message || t('cartOps.heldOrders.holdFailed')],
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
          customerName: res.cart.customerName || t('cartOps.heldOrders.defaultCustomer'),
        });
      }

      for (const coupon of res.cart.couponCodes ?? []) {
        addCouponCode(coupon);
      }
      for (const promoCode of res.cart.promotionCodes ?? []) {
        addPromotionCode(promoCode);
      }

      const warnMap = new Map(
        (res.availabilityWarnings ?? []).map((w) => [w.inventoryItemId, w])
      );

      for (const l of res.cart.lines) {
        const stockInfo = warnMap.get(l.inventoryItemId);
        addItem({
          inventoryItemId: l.inventoryItemId,
          sku: l.itemCode || l.inventoryItemId,
          name: l.itemName || t('cartOps.heldOrders.defaultItem', { id: l.inventoryItemId }),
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
            t('cartOps.heldOrders.resumedWithWarnings', { reference: res.cart.cartReference }),
            ...insufficient.map((w) =>
              t('cartOps.heldOrders.stockWarningLine', {
                id: w.inventoryItemId,
                requested: w.requestedQuantity,
                available: w.availableQuantity,
              })
            ),
          ],
        });
      } else {
        onOpenChange(false);
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        messages: [err?.message || t('cartOps.heldOrders.resumeFailed')],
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
        data: { cartId: cart.id, reason: t('cartOps.heldOrders.voidReason') },
      });
      queryClient.invalidateQueries({ queryKey: ['pos-suspended-carts'] });
      void refetch();
      setFeedback({
        type: 'success',
        messages: [t('cartOps.heldOrders.orderVoided', { reference: cart.cartReference })],
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        messages: [err?.message || t('cartOps.heldOrders.voidFailed')],
      });
    } finally {
      setBusyId(null);
    }
  };

  const totals = getTotals();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[760px] max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PauseCircle className="w-5 h-5 text-amber-500" />
            {t('cartOps.heldOrders.title')}
          </DialogTitle>
          <DialogDescription>
            {t('cartOps.heldOrders.description')}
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
              {t('cartOps.heldOrders.tabList', { count: carts.length })}
            </TabsTrigger>
            <TabsTrigger value="hold" className="text-xs gap-1.5" disabled={items.length === 0}>
              <PauseCircle className="w-3.5 h-3.5" />
              {t('cartOps.heldOrders.tabHold', { count: items.length })}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="space-y-3">
            <PermissionGate
              anyOf={['pos.cart.resume', 'pos.sale.create']}
              fallback={
                <p className="text-xs text-destructive py-6 text-center">
                  {t('cartOps.heldOrders.noResumePermission')}
                </p>
              }
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder={t('cartOps.heldOrders.filterPlaceholder')}
                    className="ps-9 h-8 text-xs"
                  />
                </div>
                <Badge variant="outline" className="text-xs">
                  {t('cartOps.heldOrders.suspendedCount', { count: filteredCarts.length })}
                </Badge>
              </div>

              {isLoading ? (
                <div className="py-10 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('cartOps.heldOrders.loading')}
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
                  {t('cartOps.heldOrders.noHoldPermission')}
                </p>
              }
            >
              <div className="p-3 rounded-lg border bg-muted/20 flex items-center justify-between text-xs">
                <span>
                  {t('cartOps.heldOrders.activeCartLines')}{' '}
                  <strong>{t('cartOps.heldOrders.lineCount', { count: items.length })}</strong>
                </span>
                <span className="font-bold text-primary">
                  {t('cartOps.heldOrders.totalLabel', {
                    currency: currencySymbol,
                    total: Number(totals.grandTotal).toFixed(2),
                  })}
                </span>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">{t('cartOps.heldOrders.referenceTagLabel')}</Label>
                  <Input
                    value={cartReference}
                    onChange={(e) => setCartReference(e.target.value)}
                    placeholder={t('cartOps.heldOrders.referenceTagPlaceholder')}
                    className="h-9 text-xs font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">{t('cartOps.heldOrders.cashierNotesLabel')}</Label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t('cartOps.heldOrders.cashierNotesPlaceholder')}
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
                      <Loader2 className="w-4 h-4 me-2 animate-spin" />
                      {t('cartOps.heldOrders.holding')}
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-4 h-4 me-2" />
                      {t('cartOps.heldOrders.confirmHold')}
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
