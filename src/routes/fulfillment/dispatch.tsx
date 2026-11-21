/**
 * Dispatch Center Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T044
 * @module routes/fulfillment/dispatch
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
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
});

function DispatchCenterPage() {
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
      toast.error(err.message || 'Goods Issue posting failed');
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
      toast.success('Dispatched parcel successfully');
      queryClient.invalidateQueries({ queryKey: ['shipments-dispatch'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Dispatch failed');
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
          <h1 className="text-2xl font-bold tracking-tight">Dispatch Center</h1>
          <p className="text-sm text-muted-foreground">
            Manage handover and autonomous dispatch to Fleetbase driver fleet
          </p>
        </div>
        <Link to="/fulfillment/fleetbase">
          <Button variant="outline" className="gap-2 text-xs border-blue-200 text-blue-700 hover:bg-blue-50">
            <Truck className="w-4 h-4 text-blue-600" />
            Fleetbase Fleet Hub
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
