/**
 * POS Order Fulfillment Status Tracker (Cashier View)
 * Feature: 020-fulfillment-shipment-management
 * Task: T051
 *
 * Read-only fulfillment tracker for POS Order History without exposing
 * warehouse preparation controls or goods issue actions to cashiers.
 * @module modules/pos/components/orders/PosOrderFulfillmentStatus
 */

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle2,
  Clock,
  Package,
  Truck,
  Store,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import type { POSDeliveryMethod } from '../../schemas/pos-delivery.schema';

export interface PosOrderFulfillmentStatusProps {
  orderNumber: string;
  deliveryMethod?: POSDeliveryMethod;
  fulfillmentStatus: string;
  shipmentStatus?: string | null;
  carrierCode?: string | null;
  trackingNumber?: string | null;
  pickupVerificationCode?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  city?: string | null;
  street?: string | null;
  lastUpdated?: string | null;
}

export const PosOrderFulfillmentStatus: React.FC<PosOrderFulfillmentStatusProps> = ({
  orderNumber,
  deliveryMethod = 'IMMEDIATE_SALE',
  fulfillmentStatus,
  shipmentStatus,
  carrierCode,
  trackingNumber,
  pickupVerificationCode,
  recipientName,
  recipientPhone,
  city,
  street,
  lastUpdated,
}) => {
  const isPickup = deliveryMethod === 'CUSTOMER_PICKUP';
  const isDirect = deliveryMethod === 'IMMEDIATE_SALE';

  const getStatusBadge = () => {
    if (isDirect) {
      return (
        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
          <CheckCircle2 className="w-3 h-3 mr-1" /> Immediate Sale
        </Badge>
      );
    }

    const current = shipmentStatus || fulfillmentStatus;
    switch (current) {
      case 'DELIVERED':
        return (
          <Badge className="bg-emerald-600 text-white">
            <CheckCircle2 className="w-3 h-3 mr-1" /> Delivered
          </Badge>
        );
      case 'READY_FOR_PICKUP':
        return (
          <Badge className="bg-emerald-500 text-white animate-pulse">
            <Store className="w-3 h-3 mr-1" /> Ready for Customer Pickup
          </Badge>
        );
      case 'READY_FOR_DISPATCH':
        return (
          <Badge className="bg-blue-600 text-white">
            <Package className="w-3 h-3 mr-1" /> Ready for Dispatch
          </Badge>
        );
      case 'DISPATCHED':
      case 'IN_TRANSIT':
        return (
          <Badge className="bg-amber-600 text-white">
            <Truck className="w-3 h-3 mr-1" /> In Transit
          </Badge>
        );
      case 'PACKED':
      case 'PICKED':
      case 'ALLOCATED':
      case 'PENDING':
        return (
          <Badge variant="secondary" className="text-muted-foreground">
            <Clock className="w-3 h-3 mr-1" /> Warehouse Preparing
          </Badge>
        );
      case 'DELIVERY_FAILED':
        return (
          <Badge variant="destructive">
            <AlertCircle className="w-3 h-3 mr-1" /> Delivery Failed
          </Badge>
        );
      default:
        return <Badge variant="outline">{current}</Badge>;
    }
  };

  // Determine active step index (0 to 4)
  const getStepIndex = () => {
    if (isDirect) return 4;
    const current = (shipmentStatus || fulfillmentStatus).toUpperCase();
    if (current === 'DELIVERED') return 4;
    if (current === 'DISPATCHED' || current === 'IN_TRANSIT') return 3;
    if (current === 'READY_FOR_DISPATCH' || current === 'READY_FOR_PICKUP') return 2;
    if (current === 'PICKED' || current === 'PACKED' || current === 'PACKING') return 1;
    return 0; // PENDING / ALLOCATED
  };

  const currentStep = getStepIndex();
  const steps = [
    { title: 'Allocated', desc: 'Order committed & stock reserved' },
    { title: 'Preparing', desc: 'Warehouse picking & packing' },
    {
      title: isPickup ? 'Ready for Pickup' : 'Ready for Dispatch',
      desc: isPickup ? 'Awaiting customer arrival' : 'Packed for driver',
    },
    { title: isPickup ? 'Counter Handover' : 'Dispatched', desc: 'Out for delivery' },
    { title: 'Delivered', desc: 'Fulfilled' },
  ];

  return (
    <Card className="w-full shadow-sm">
      <CardHeader className="pb-3 border-b">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              {isPickup ? (
                <Store className="w-4 h-4 text-emerald-600" />
              ) : (
                <Truck className="w-4 h-4 text-primary" />
              )}
              Fulfillment Status #{orderNumber}
            </CardTitle>
            <CardDescription className="text-xs">
              Live fulfillment & shipment tracker (Read-only Cashier View)
            </CardDescription>
          </div>
          <div>{getStatusBadge()}</div>
        </div>
      </CardHeader>
      <CardContent className="p-4 space-y-4">
        {/* Progress Stepper */}
        <div className="grid grid-cols-5 gap-2 text-center text-xs pt-1">
          {steps.map((step, idx) => {
            const isCompleted = currentStep >= idx;
            const isCurrent = currentStep === idx;
            return (
              <div key={idx} className="flex flex-col items-center space-y-1">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${
                    isCompleted
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  } ${isCurrent ? 'ring-2 ring-primary ring-offset-2' : ''}`}
                >
                  {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                </div>
                <div className={`font-medium text-[11px] ${isCompleted ? 'text-foreground' : 'text-muted-foreground'}`}>
                  {step.title}
                </div>
              </div>
            );
          })}
        </div>

        {/* Info Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-muted/40 rounded-lg text-xs">
          <div>
            <span className="text-muted-foreground">Fulfillment Method:</span>{' '}
            <span className="font-semibold text-foreground">
              {deliveryMethod.replace(/_/g, ' ')}
            </span>
          </div>

          {recipientName && (
            <div>
              <span className="text-muted-foreground">Recipient:</span>{' '}
              <span className="font-medium text-foreground">
                {recipientName} {recipientPhone ? `(${recipientPhone})` : ''}
              </span>
            </div>
          )}

          {city && street && (
            <div className="md:col-span-2">
              <span className="text-muted-foreground">Destination:</span>{' '}
              <span className="font-medium text-foreground">
                {street}, {city}
              </span>
            </div>
          )}

          {pickupVerificationCode && (
            <div className="md:col-span-2 p-2 bg-emerald-50 border border-emerald-200 rounded flex items-center justify-between">
              <span className="text-emerald-800 font-medium">Customer Pickup Verification Code:</span>
              <span className="font-mono font-bold text-sm tracking-widest text-emerald-900 bg-white px-2 py-0.5 rounded border border-emerald-300">
                {pickupVerificationCode}
              </span>
            </div>
          )}

          {trackingNumber && (
            <div className="md:col-span-2 flex items-center justify-between">
              <span className="text-muted-foreground">Carrier / Tracking:</span>
              <span className="font-mono font-semibold text-foreground">
                {carrierCode ? `${carrierCode} - ` : ''}{trackingNumber}
              </span>
            </div>
          )}

          {lastUpdated && (
            <div className="md:col-span-2 text-[11px] text-muted-foreground text-right">
              Last updated: {new Date(lastUpdated).toLocaleString()}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
