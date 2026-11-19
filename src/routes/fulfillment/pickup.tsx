/**
 * Customer Pickup Center Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T044
 * @module routes/fulfillment/pickup
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listShipmentsFn,
  verifyCustomerPickupAndHandoverFn,
} from '@/modules/fulfillment/api/shipment-management.server';
import { ShipmentsTable, ShipmentRow } from '@/modules/fulfillment/components/shipments/ShipmentsTable';
import { CustomerPickupVerificationModal } from '@/modules/fulfillment/components/shipments/CustomerPickupVerificationModal';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Store, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/pickup')({
  component: CustomerPickupPage,
});

function CustomerPickupPage() {
  const queryClient = useQueryClient();
  const [selectedPickupShipment, setSelectedPickupShipment] = useState<ShipmentRow | null>(null);

  const companyId = '1';

  const { data: shipmentsData, isLoading } = useQuery({
    queryKey: ['shipments-pickup', companyId],
    queryFn: () =>
      listShipmentsFn({
        data: {
          companyId,
          shipmentType: 'CUSTOMER_PICKUP',
        },
      }),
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
      toast.success('Pickup verified and order marked delivered!');
      queryClient.invalidateQueries({ queryKey: ['shipments-pickup'] });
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
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200">
          <Store className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customer Pickup Counter</h1>
          <p className="text-sm text-muted-foreground">
            Verify customer identity and verification codes before releasing ready store pickups
          </p>
        </div>
      </div>

      <ShipmentsTable
        shipments={rows}
        isLoading={isLoading}
        onCustomerPickupVerify={(shipment) => setSelectedPickupShipment(shipment)}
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
