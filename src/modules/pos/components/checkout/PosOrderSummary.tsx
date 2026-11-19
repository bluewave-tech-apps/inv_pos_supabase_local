/**
 * POS Checkout Order Summary Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T050
 * @module modules/pos/components/checkout/PosOrderSummary
 */

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Truck, Store, ShoppingBag, MapPin, Edit3 } from 'lucide-react';
import type { POSDeliveryDetails } from '../../schemas/pos-delivery.schema';

export interface PosOrderSummaryLineItem {
  id: string;
  name: string;
  sku: string;
  quantity: number | string;
  unitPrice: number | string;
  lineTotal: number | string;
}

interface PosOrderSummaryProps {
  items: PosOrderSummaryLineItem[];
  subtotal: number | string;
  tax: number | string;
  discount?: number | string;
  deliveryDetails?: POSDeliveryDetails;
  fulfillmentStatus?: string;
  onEditDelivery?: () => void;
}

export const PosOrderSummary: React.FC<PosOrderSummaryProps> = ({
  items,
  subtotal,
  tax,
  discount = 0,
  deliveryDetails,
  fulfillmentStatus,
  onEditDelivery,
}) => {
  const method = deliveryDetails?.deliveryMethod || 'IMMEDIATE_SALE';
  const deliveryFee = deliveryDetails?.deliveryFee || 0;

  const total =
    parseFloat(subtotal.toString()) +
    parseFloat(tax.toString()) +
    parseFloat(deliveryFee.toString()) -
    parseFloat(discount.toString());

  const getMethodBadge = () => {
    switch (method) {
      case 'CUSTOMER_PICKUP':
        return (
          <Badge className="bg-emerald-600 text-white flex items-center gap-1 text-xs">
            <Store className="w-3 h-3" /> Customer Pickup
          </Badge>
        );
      case 'STORE_DELIVERY':
        return (
          <Badge className="bg-blue-600 text-white flex items-center gap-1 text-xs">
            <Truck className="w-3 h-3" /> Store Delivery
          </Badge>
        );
      case 'COMPANY_DELIVERY':
        return (
          <Badge className="bg-amber-600 text-white flex items-center gap-1 text-xs">
            <Truck className="w-3 h-3" /> Company Fleet
          </Badge>
        );
      case 'EXTERNAL_COURIER':
        return (
          <Badge className="bg-purple-600 text-white flex items-center gap-1 text-xs">
            <Truck className="w-3 h-3" /> Courier Dispatch
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="flex items-center gap-1 text-xs">
            <ShoppingBag className="w-3 h-3" /> Immediate Sale
          </Badge>
        );
    }
  };

  return (
    <Card className="w-full shadow-sm">
      <CardHeader className="pb-3 border-b">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold">Order Summary</CardTitle>
          <div className="flex items-center gap-2">
            {getMethodBadge()}
            {fulfillmentStatus && (
              <Badge variant="secondary" className="text-xs">
                {fulfillmentStatus}
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-4">
        {/* Items List */}
        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {items.map((item) => (
            <div key={item.id} className="flex justify-between items-center text-xs">
              <div>
                <span className="font-medium text-foreground">{item.name}</span>
                <span className="text-muted-foreground ml-2">x{item.quantity}</span>
              </div>
              <span className="font-mono">{parseFloat(item.lineTotal.toString()).toFixed(2)}</span>
            </div>
          ))}
        </div>

        {/* Delivery Details Card */}
        {method !== 'IMMEDIATE_SALE' && (
          <div className="p-2.5 rounded-md bg-muted/40 border text-xs space-y-1">
            <div className="flex items-center justify-between font-medium">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-primary" />
                {method === 'CUSTOMER_PICKUP' ? 'Store Pickup Details' : 'Destination Address'}
              </span>
              {onEditDelivery && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onEditDelivery}
                  className="h-5 px-1.5 text-[11px] text-primary"
                >
                  <Edit3 className="w-3 h-3 mr-1" /> Edit
                </Button>
              )}
            </div>
            <div className="text-muted-foreground text-[11px]">
              <div>
                {deliveryDetails?.inlineAddress?.recipientName ||
                  deliveryDetails?.recipientName ||
                  'Customer'}
                {' - '}
                {deliveryDetails?.inlineAddress?.recipientPhone ||
                  deliveryDetails?.recipientPhone ||
                  ''}
              </div>
              {deliveryDetails?.inlineAddress && (
                <div>
                  {deliveryDetails.inlineAddress.street}, {deliveryDetails.inlineAddress.city}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Financial Breakdown */}
        <div className="pt-2 border-t space-y-1.5 text-xs">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal</span>
            <span className="font-mono">{parseFloat(subtotal.toString()).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Tax (VAT)</span>
            <span className="font-mono">{parseFloat(tax.toString()).toFixed(2)}</span>
          </div>
          {Number(deliveryFee) > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>Delivery Fee</span>
              <span className="font-mono">{parseFloat(deliveryFee.toString()).toFixed(2)}</span>
            </div>
          )}
          {Number(discount) > 0 && (
            <div className="flex justify-between text-emerald-600">
              <span>Discount</span>
              <span className="font-mono">-{parseFloat(discount.toString()).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between font-semibold text-sm pt-1 border-t text-foreground">
            <span>Grand Total</span>
            <span className="font-mono font-bold">{total.toFixed(2)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
