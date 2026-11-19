/**
 * Shipments List Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T044
 * @module routes/fulfillment/shipments
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listShipmentsFn,
  postGoodsIssueForShipmentFn,
  recordCourierHandoverFn,
  verifyCustomerPickupAndHandoverFn,
} from '@/modules/fulfillment/api/shipment-management.server';
import { ShipmentsTable, ShipmentRow } from '@/modules/fulfillment/components/shipments/ShipmentsTable';
import { CustomerPickupVerificationModal } from '@/modules/fulfillment/components/shipments/CustomerPickupVerificationModal';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/shipments')({
  component: ShipmentsPage,
});

function ShipmentsPage() {
  const queryClient = useQueryClient();
  const [selectedPickupShipment, setSelectedPickupShipment] = useState<ShipmentRow | null>(null);

  const companyId = '1';

  const { data: shipmentsData, isLoading } = useQuery({
    queryKey: ['shipments', companyId],
    queryFn: () => listShipmentsFn({ data: { companyId } }),
  });

  const postGoodsIssueMutation = useMutation({
    mutationFn: (shipmentId: string) =>
      postGoodsIssueForShipmentFn({
        data: {
          data: {
            companyId,
            shipmentId,
            idempotencyKey: `GI-${shipmentId}-${Date.now()}`,
          },
        },
      }),
    onSuccess: () => {
      toast.success('Goods Issue posted successfully via StockPostingEngine');
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to post Goods Issue');
    },
  });

  const courierHandoverMutation = useMutation({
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
      toast.success('Shipment dispatched and handed over to courier');
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Courier handover failed');
    },
  });

  const customerPickupMutation = useMutation({
    mutationFn: (params: {
      shipmentId: string;
      pickupVerificationCode: string;
      recipientIdDocument?: string;
      handoverNotes?: string;
    }) =>
      verifyCustomerPickupAndHandoverFn({
        data: {
          data: {
            companyId,
            shipmentId: params.shipmentId,
            pickupVerificationCode: params.pickupVerificationCode,
            recipientIdDocument: params.recipientIdDocument,
            handoverNotes: params.handoverNotes,
          },
        },
      }),
    onSuccess: () => {
      toast.success('Customer pickup verified and handed over');
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Pickup verification failed');
    },
  });

  const rows: ShipmentRow[] = (shipmentsData?.items || []).map((s: any) => ({
    id: s.id.toString(),
    shipmentNumber: s.shipmentNumber,
    fulfillmentId: s.fulfillmentId.toString(),
    fulfillmentNumber: s.fulfillment?.fulfillmentNumber || 'N/A',
    shipmentType: s.shipmentType,
    status: s.status,
    carrierCode: s.carrierCode,
    trackingNumber: s.trackingNumber,
    recipientName: s.addressSnapshot?.recipientName || 'Direct Pickup',
    city: s.addressSnapshot?.city || '',
    street: s.addressSnapshot?.street || '',
    deliveryFee: s.deliveryFee?.toString() || '0.00',
    goodsIssueTransactionId: s.goodsIssueTransactionId?.toString() || null,
    pickupVerificationCode: s.pickupVerificationCode,
    createdAt: new Date(s.createdAt).toLocaleDateString(),
  }));

  return (
    <div className="p-6 space-y-6">
      <ShipmentsTable
        shipments={rows}
        isLoading={isLoading}
        onPostGoodsIssue={(id) => postGoodsIssueMutation.mutate(id)}
        onCustomerPickupVerify={(shipment) => setSelectedPickupShipment(shipment)}
        onCourierHandover={(shipment) => {
          const carrier = prompt('Enter Carrier (e.g. DHL, ARAMEX):', 'DHL');
          if (!carrier) return;
          const tracking = prompt('Enter Tracking Number:');
          if (!tracking) return;
          const agent = prompt('Enter Courier Agent Name:');
          if (!agent) return;
          courierHandoverMutation.mutate({
            shipmentId: shipment.id,
            carrierCode: carrier,
            trackingNumber: tracking,
            handoverRecipientName: agent,
          });
        }}
      />

      <CustomerPickupVerificationModal
        isOpen={!!selectedPickupShipment}
        onClose={() => setSelectedPickupShipment(null)}
        shipment={selectedPickupShipment}
        onConfirmPickup={async (params) => {
          await customerPickupMutation.mutateAsync(params);
        }}
      />
    </div>
  );
}
