/**
 * Shipments List Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T044
 * @module routes/fulfillment/shipments
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listShipmentsFn,
  postGoodsIssueForShipmentFn,
  recordCourierHandoverFn,
  verifyCustomerPickupAndHandoverFn,
} from '@/modules/fulfillment/api/shipment-management.server';
import { ShipmentsTable, ShipmentRow } from '@/modules/fulfillment/components/shipments/ShipmentsTable';
import { CustomerPickupVerificationModal } from '@/modules/fulfillment/components/shipments/CustomerPickupVerificationModal';
import { FleetbaseOrderDispatchModal } from '@/modules/fulfillment/components/shipments/FleetbaseOrderDispatchModal';
import { Button } from '@/components/ui/button';
import { Truck } from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/shipments')({
  component: ShipmentsPage,
});

function ShipmentsPage() {
  const queryClient = useQueryClient();
  const [selectedPickupShipment, setSelectedPickupShipment] = useState<ShipmentRow | null>(null);
  const [selectedFleetbaseShipment, setSelectedFleetbaseShipment] = useState<ShipmentRow | null>(null);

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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Shipment Management</h1>
          <p className="text-sm text-muted-foreground">
            Monitor shipments, handle customer pickup verification, and dispatch parcels to Fleetbase
          </p>
        </div>
        <Link to="/fulfillment/fleetbase">
          <Button variant="outline" className="gap-2 text-xs border-blue-200 text-blue-700 hover:bg-blue-50">
            <Truck className="w-4 h-4 text-blue-600" />
            Fleetbase Fleet Hub
          </Button>
        </Link>
      </div>

      <ShipmentsTable
        shipments={rows}
        isLoading={isLoading}
        onPostGoodsIssue={(id) => postGoodsIssueMutation.mutate(id)}
        onCustomerPickupVerify={(shipment) => setSelectedPickupShipment(shipment)}
        onFleetbaseDispatch={(shipment) => setSelectedFleetbaseShipment(shipment)}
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

      <FleetbaseOrderDispatchModal
        isOpen={!!selectedFleetbaseShipment}
        onClose={() => setSelectedFleetbaseShipment(null)}
        shipment={selectedFleetbaseShipment}
        companyId={companyId}
      />
    </div>
  );
}
