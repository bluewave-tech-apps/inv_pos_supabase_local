/**
 * POS Active Cart & Customer Price Recalculation Component
 * Feature: 010-transactions-management (US1: T019)
 */

import React, { useState } from 'react';
import { ShoppingCart, Trash2, UserCheck, Percent, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { usePOSCartStore } from '../stores/pos-cart.store';

interface POSCartProps {
  customers: Array<{
    id: string;
    name: string;
    code: string;
    discountPercent: string;
    availableCreditBalance: string;
  }>;
  onProceedToPayment: () => void;
}

export function POSCart({ customers, onProceedToPayment }: POSCartProps) {
  const {
    items,
    customerId,
    customerName,
    customerDiscountPercent,
    availableStoreCredit,
    setCustomer,
    updateItemQuantity,
    updateItemDiscount,
    removeItem,
    clearCart,
    getTotals,
  } = usePOSCartStore();

  const [pendingCustomer, setPendingCustomer] = useState<{
    id: string;
    name: string;
    discountPercent: string;
    availableCreditBalance: string;
  } | null>(null);

  const totals = getTotals();

  const handleSelectCustomer = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (!val) {
      setCustomer({
        customerId: null,
        customerName: null,
        discountPercent: '0.00',
        availableStoreCredit: '0.0000',
        applyGroupDiscountToCart: true,
      });
      return;
    }

    const found = customers.find((c) => c.id === val);
    if (!found) return;

    if (items.length > 0 && Number(found.discountPercent) > 0) {
      setPendingCustomer(found);
    } else {
      setCustomer({
        customerId: found.id,
        customerName: found.name,
        discountPercent: found.discountPercent,
        availableStoreCredit: found.availableCreditBalance,
        applyGroupDiscountToCart: true,
      });
    }
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3 border-b">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-primary" />
            Active Register Cart ({items.length})
          </CardTitle>
          {items.length > 0 && (
            <Button variant="ghost" size="sm" onClick={clearCart} className="text-destructive h-7">
              Clear
            </Button>
          )}
        </div>

        {/* Customer Selector */}
        <div className="pt-2 space-y-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-muted-foreground" />
            <select
              value={customerId || ''}
              onChange={handleSelectCustomer}
              className="flex-1 h-8 rounded-md border bg-background px-2 text-xs"
            >
              <option value="">Walk-In Retail Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code}) {Number(c.discountPercent) > 0 ? `- ${c.discountPercent}% VIP` : ''}
                </option>
              ))}
            </select>
          </div>

          {customerId && (
            <div className="flex items-center justify-between text-xs bg-muted/50 px-2.5 py-1.5 rounded">
              <span>
                Customer: <strong>{customerName}</strong> ({customerDiscountPercent}% disc)
              </span>
              {Number(availableStoreCredit) > 0 && (
                <Badge variant="secondary" className="text-[10px]">
                  Credit: ${Number(availableStoreCredit).toFixed(2)}
                </Badge>
              )}
            </div>
          )}

          {/* Customer Mid-Cart Price Recalculation Prompt */}
          {pendingCustomer && (
            <div className="p-2.5 rounded-md border border-amber-300 bg-amber-500/10 text-xs space-y-2">
              <p className="font-medium text-amber-800 dark:text-amber-300">
                Apply {pendingCustomer.name}&apos;s {pendingCustomer.discountPercent}% group discount to{' '}
                {items.length} existing cart item(s)?
              </p>
              <div className="flex items-center gap-2 justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => {
                    setCustomer({
                      customerId: pendingCustomer.id,
                      customerName: pendingCustomer.name,
                      discountPercent: pendingCustomer.discountPercent,
                      availableStoreCredit: pendingCustomer.availableCreditBalance,
                      applyGroupDiscountToCart: false,
                    });
                    setPendingCustomer(null);
                  }}
                >
                  Keep Current Prices
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    setCustomer({
                      customerId: pendingCustomer.id,
                      customerName: pendingCustomer.name,
                      discountPercent: pendingCustomer.discountPercent,
                      availableStoreCredit: pendingCustomer.availableCreditBalance,
                      applyGroupDiscountToCart: true,
                    });
                    setPendingCustomer(null);
                  }}
                >
                  Recalculate Cart
                </Button>
              </div>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[420px]">
        {items.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground text-sm">
            Scan a barcode or click a product to add items to the cart.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.inventoryItemId}
              className="p-2.5 rounded-lg border bg-card space-y-2 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-foreground">{item.name}</div>
                  <div className="text-muted-foreground font-mono text-[11px]">
                    {item.sku} • ${Number(item.unitPrice).toFixed(2)} / {item.unitSymbol}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold text-sm">
                    ${Number(item.lineTotal).toFixed(2)}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeItem(item.inventoryItemId)}
                    className="h-6 w-6 p-0 text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="text-[10px] text-muted-foreground block">Qty</label>
                  <Input
                    type="number"
                    min="0.0001"
                    step="1"
                    value={Number(item.quantity)}
                    onChange={(e) => updateItemQuantity(item.inventoryItemId, e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Percent className="w-2.5 h-2.5" /> Discount ($)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    value={Number(item.discountAmount)}
                    onChange={(e) => updateItemDiscount(item.inventoryItemId, e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </CardContent>

      {/* Totals & Checkout CTA */}
      <div className="p-4 border-t bg-muted/20 space-y-3">
        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Subtotal</span>
            <span>${Number(totals.subtotal).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-amber-600">
            <span>Discounts</span>
            <span>-${Number(totals.discountTotal).toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Tax</span>
            <span>${Number(totals.taxTotal).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-base font-bold pt-1 border-t">
            <span>Grand Total</span>
            <span className="text-primary">${Number(totals.grandTotal).toFixed(2)}</span>
          </div>
        </div>

        <Button
          className="w-full"
          size="lg"
          disabled={items.length === 0}
          onClick={onProceedToPayment}
        >
          <CreditCard className="w-4 h-4 mr-2" />
          Settle & Pay (${Number(totals.grandTotal).toFixed(2)})
        </Button>
      </div>
    </Card>
  );
}

