/**
 * Dispatch Center Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T044
 * @module routes/fulfillment/dispatch
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, Link } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { formatLocaleDate } from '@/lib/i18n/format';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listShipmentsFn,
  postGoodsIssueForShipmentFn,
  recordCourierHandoverFn,
} from '@/modules/fulfillment/api/shipment-management.server';
import { DispatchCenterView } from '@/modules/fulfillment/components/shipments/DispatchCenterView';
import { FleetbaseOrderDispatchModal } from '@/modules/fulfillment/components/shipments/FleetbaseOrderDispatchModal';
import { ShipmentRow } from '@/modules/fulfillment/components/shipments/ShipmentsTable';
import { Button } from '@/components/ui/button';
import { Truck } from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/dispatch')({
  component: DispatchCenterPage,
  errorComponent: FulfillmentErrorBoundary,
});

function DispatchCenterPage() {
  const { t, i18n } = useTranslation('fulfillment');
  const queryClient = useQueryClient();
  const companyId = '1';
  const [selectedFleetbaseShipment, setSelectedFleetbaseShipment] = useState<ShipmentRow | null>(null);

  const { data: shipmentsData, isLoading } = useQuery({
    queryKey: ['shipments-dispatch', companyId],
    queryFn: () => listShipmentsFn({ data: { companyId } }),
  });

  const postGoodsIssueMutation = useMutation({
    mutationFn: (shipmentId: string) =>
      postGoodsIssueForShipmentFn({
        data: {
          data: {
            companyId,
            shipmentId,
            idempotencyKey: `GI-DISP-${shipmentId}-${Date.now()}`,
          },
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shipments-dispatch'] });
    },
    onError: (err: any) => {
      toast.error(err.message || t('pages.dispatch.toasts.giError'));
    },
  });

  const dispatchMutation = useMutation({
    mutationFn: (params: {
      shipmentId: string;
      carrierCode: string;
      trackingNumber: string;
      handoverRecipientName: string;
      notes?: string;
    }) =>
      recordCourierHandoverFn({
        data: {
          data: {
            companyId,
            shipmentId: params.shipmentId,
            carrierCode: params.carrierCode,
            trackingNumber: params.trackingNumber,
            handoverRecipientName: params.handoverRecipientName,
            notes: params.notes,
          },
        },
      }),
    onSuccess: () => {
      toast.success(t('pages.dispatch.toasts.dispatched'));
      queryClient.invalidateQueries({ queryKey: ['shipments-dispatch'] });
    },
    onError: (err: any) => {
      toast.error(err.message || t('pages.dispatch.toasts.dispatchError'));
    },
  });

  const rows: ShipmentRow[] = (shipmentsData?.items || []).map((s: any) => ({
    id: s.id.toString(),
    shipmentNumber: s.shipmentNumber,
    fulfillmentId: s.fulfillmentId.toString(),
    fulfillmentNumber: s.fulfillment?.fulfillmentNumber || t('common.na'),
    shipmentType: s.shipmentType,
    status: s.status,
    carrierCode: s.carrierCode,
    trackingNumber: s.trackingNumber,
    recipientName: s.addressSnapshot?.recipientName || t('common.directPickup'),
    city: s.addressSnapshot?.city || '',
    street: s.addressSnapshot?.street || '',
    deliveryFee: s.deliveryFee?.toString() || '0.00',
    goodsIssueTransactionId: s.goodsIssueTransactionId?.toString() || null,
    pickupVerificationCode: s.pickupVerificationCode,
    fleetbaseCustomerId: s.fleetbasePreferences?.customerId ?? null,
    fleetbaseCustomerName: s.fleetbasePreferences?.customerName ?? null,
    fleetbaseOrderConfigId: s.fleetbasePreferences?.orderConfigId ?? null,
    fleetbaseServiceType: s.fleetbasePreferences?.serviceType ?? null,
    fleetbaseServiceRateId: s.fleetbasePreferences?.serviceRateId ?? null,
    fleetbaseServiceRateName: s.fleetbasePreferences?.serviceRateName ?? null,
    fleetbaseDropoffPlaceId: s.fleetbasePreferences?.dropoffPlaceId ?? null,
    createdAt: formatLocaleDate(s.createdAt, i18n.language),
  }));

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('pages.dispatch.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('pages.dispatch.subtitle')}
          </p>
        </div>
        <Link to="/fulfillment/fleetbase">
          <Button variant="outline" className="gap-2 text-xs border-blue-200 text-blue-700 hover:bg-blue-50">
            <Truck className="w-4 h-4 text-blue-600" />
            {t('pages.dispatch.fleetbaseHubBtn')}
          </Button>
        </Link>
      </div>

      <DispatchCenterView
        shipments={rows}
        isLoading={isLoading}
        onPostGoodsIssue={async (id) => {
          await postGoodsIssueMutation.mutateAsync(id);
        }}
        onDispatchShipment={async (params) => {
          await dispatchMutation.mutateAsync(params);
        }}
        onFleetbaseDispatch={(shipment) => {
          setSelectedFleetbaseShipment(shipment);
        }}
      />

      <FleetbaseOrderDispatchModal
        isOpen={!!selectedFleetbaseShipment}
        onClose={() => setSelectedFleetbaseShipment(null)}
        shipment={selectedFleetbaseShipment}
        companyId={companyId}
      />
    </div>
  );
}
