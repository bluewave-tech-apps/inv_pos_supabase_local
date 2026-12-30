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
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle2,
  Clock,
  Package,
  Truck,
  Store,
  AlertCircle,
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
  const { t, i18n } = useTranslation('pos');
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US';
  const isPickup = deliveryMethod === 'CUSTOMER_PICKUP';
  const isDirect = deliveryMethod === 'IMMEDIATE_SALE';

  const getStatusBadge = () => {
    if (isDirect) {
      return (
        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
          <CheckCircle2 className="w-3 h-3 me-1" /> {t('orderFulfillment.statuses.IMMEDIATE_SALE')}
        </Badge>
      );
    }

    const current = shipmentStatus || fulfillmentStatus;
    switch (current) {
      case 'DELIVERED':
        return (
          <Badge className="bg-emerald-600 text-white">
            <CheckCircle2 className="w-3 h-3 me-1" /> {t('orderFulfillment.statuses.DELIVERED')}
          </Badge>
        );
      case 'READY_FOR_PICKUP':
        return (
          <Badge className="bg-emerald-500 text-white animate-pulse">
            <Store className="w-3 h-3 me-1" /> {t('orderFulfillment.statuses.READY_FOR_PICKUP')}
          </Badge>
        );
      case 'READY_FOR_DISPATCH':
        return (
          <Badge className="bg-blue-600 text-white">
            <Package className="w-3 h-3 me-1" /> {t('orderFulfillment.statuses.READY_FOR_DISPATCH')}
          </Badge>
        );
      case 'DISPATCHED':
      case 'IN_TRANSIT':
        return (
          <Badge className="bg-amber-600 text-white">
            <Truck className="w-3 h-3 me-1" /> {t('orderFulfillment.statuses.IN_TRANSIT')}
          </Badge>
        );
      case 'PACKED':
      case 'PICKED':
      case 'ALLOCATED':
      case 'PENDING':
        return (
          <Badge variant="secondary" className="text-muted-foreground">
            <Clock className="w-3 h-3 me-1" /> {t('orderFulfillment.statuses.PREPARING')}
          </Badge>
        );
      case 'DELIVERY_FAILED':
        return (
          <Badge variant="destructive">
            <AlertCircle className="w-3 h-3 me-1" /> {t('orderFulfillment.statuses.DELIVERY_FAILED')}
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
    {
      title: t('orderFulfillment.steps.allocatedTitle'),
      desc: t('orderFulfillment.steps.allocatedDesc'),
    },
    {
      title: t('orderFulfillment.steps.preparingTitle'),
      desc: t('orderFulfillment.steps.preparingDesc'),
    },
    {
      title: isPickup
        ? t('orderFulfillment.steps.readyPickupTitle')
        : t('orderFulfillment.steps.readyDispatchTitle'),
      desc: isPickup
        ? t('orderFulfillment.steps.readyPickupDesc')
        : t('orderFulfillment.steps.readyDispatchDesc'),
    },
    {
      title: isPickup
        ? t('orderFulfillment.steps.handoverTitle')
        : t('orderFulfillment.steps.dispatchedTitle'),
      desc: t('orderFulfillment.steps.dispatchedDesc'),
    },
    {
      title: t('orderFulfillment.steps.deliveredTitle'),
      desc: t('orderFulfillment.steps.deliveredDesc'),
    },
  ];

  const deliveryMethodLabel = t(`orderFulfillment.deliveryMethods.${deliveryMethod}`, {
    defaultValue: deliveryMethod.replace(/_/g, ' '),
  });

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
              {t('orderFulfillment.title', { orderNumber })}
            </CardTitle>
            <CardDescription className="text-xs">
              {t('orderFulfillment.subtitle')}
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
            <span className="text-muted-foreground">{t('orderFulfillment.fulfillmentMethod')}</span>{' '}
            <span className="font-semibold text-foreground">{deliveryMethodLabel}</span>
          </div>

          {recipientName && (
            <div>
              <span className="text-muted-foreground">{t('orderFulfillment.recipient')}</span>{' '}
              <span className="font-medium text-foreground">
                {recipientName} {recipientPhone ? `(${recipientPhone})` : ''}
              </span>
            </div>
          )}

          {city && street && (
            <div className="md:col-span-2">
              <span className="text-muted-foreground">{t('orderFulfillment.destination')}</span>{' '}
              <span className="font-medium text-foreground">
                {street}, {city}
              </span>
            </div>
          )}

          {pickupVerificationCode && (
            <div className="md:col-span-2 p-2 bg-emerald-50 border border-emerald-200 rounded flex items-center justify-between">
              <span className="text-emerald-800 font-medium">{t('orderFulfillment.pickupCode')}</span>
              <span className="font-mono font-bold text-sm tracking-widest text-emerald-900 bg-white px-2 py-0.5 rounded border border-emerald-300">
                {pickupVerificationCode}
              </span>
            </div>
          )}

          {trackingNumber && (
            <div className="md:col-span-2 flex items-center justify-between">
              <span className="text-muted-foreground">{t('orderFulfillment.carrierTracking')}</span>
              <span className="font-mono font-semibold text-foreground">
                {carrierCode ? `${carrierCode} - ` : ''}{trackingNumber}
              </span>
            </div>
          )}

          {lastUpdated && (
            <div className="md:col-span-2 text-[11px] text-muted-foreground text-end">
              {t('orderFulfillment.lastUpdated', {
                date: new Date(lastUpdated).toLocaleString(locale),
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
