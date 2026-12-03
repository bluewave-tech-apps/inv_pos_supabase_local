/**
 * Shipments List Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T044
 * @module routes/fulfillment/shipments
 */

import React, { useEffect, useRef, useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  listShipmentsFn,
  postGoodsIssueForShipmentFn,
  recordCourierHandoverFn,
  verifyCustomerPickupAndHandoverFn,
} from '@/modules/fulfillment/api/shipment-management.server';
import {
  syncFleetbaseShipmentsFn,
  syncSingleShipmentFromFleetbaseFn,
} from '@/modules/fulfillment/api/fleetbase-integration.server';
import { ShipmentsTable, ShipmentRow } from '@/modules/fulfillment/components/shipments/ShipmentsTable';
import { CustomerPickupVerificationModal } from '@/modules/fulfillment/components/shipments/CustomerPickupVerificationModal';
import { FleetbaseOrderDispatchModal } from '@/modules/fulfillment/components/shipments/FleetbaseOrderDispatchModal';
import { Button } from '@/components/ui/button';
import { RefreshCw, Truck } from 'lucide-react';
import { toast } from 'sonner';

export const Route = createFileRoute('/fulfillment/shipments')({
  component: ShipmentsPage,
});

function ShipmentsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedPickupShipment, setSelectedPickupShipment] = useState<ShipmentRow | null>(null);
  const [selectedFleetbaseShipment, setSelectedFleetbaseShipment] = useState<ShipmentRow | null>(null);
  const [syncingShipmentId, setSyncingShipmentId] = useState<string | null>(null);
  const isAutoSyncingRef = useRef(false);
  const hasRunInitialSyncRef = useRef(false);

  const companyId = '1';

  const { data: shipmentsData, isLoading } = useQuery({
    queryKey: ['shipments', companyId],
    queryFn: () => listShipmentsFn({ data: { companyId } }),
  });

  const invalidateFleetbaseQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['shipments'] });
    queryClient.invalidateQueries({ queryKey: ['shipments-tracking'] });
    queryClient.invalidateQueries({ queryKey: ['shipments-dispatch'] });
    queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    queryClient.invalidateQueries({ queryKey: ['fleetbase-orders'] });
  };

  const syncAllMutation = useMutation({
    mutationFn: () => syncFleetbaseShipmentsFn({}),
    onSuccess: (res) => {
      if (res.updatedCount > 0) {
        const parts = [`Synced ${res.updatedCount} shipment(s)`];
        if (res.completedCount > 0) parts.push(`${res.completedCount} completed`);
        if (res.backfilledTrackingCount > 0) {
          parts.push(`${res.backfilledTrackingCount} tracking code(s) linked`);
        }
        toast.success(parts.join(' • '));
        invalidateFleetbaseQueries();
      } else {
        toast.info(`Checked ${res.checkedCount} Fleetbase shipment(s) — all up to date`);
      }
      if (res.errors.length > 0) {
        toast.warning(`Some Fleetbase orders reported errors: ${res.errors[0]}`);
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to sync Fleetbase shipments');
    },
  });

  const syncSingleMutation = useMutation({
    mutationFn: (shipmentId: string) => {
      setSyncingShipmentId(shipmentId);
      return syncSingleShipmentFromFleetbaseFn({ data: { shipmentId } });
    },
    onSuccess: (res: any) => {
      if (res?.reconcileResult?.updated) {
        toast.success(
          `Shipment ${res.shipmentNumber} synced (${res.status}${res.trackingNumber ? ` • ${res.trackingNumber}` : ''})`
        );
        invalidateFleetbaseQueries();
      } else {
        toast.info(`Shipment ${res?.shipmentNumber || ''} is already up to date with Fleetbase`);
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to sync shipment with Fleetbase');
    },
    onSettled: () => {
      setSyncingShipmentId(null);
    },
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
    fleetbaseOrderId: s.fleetbaseOrderId ?? null,
    deliveredAt: s.deliveredAt ? new Date(s.deliveredAt).toISOString() : null,
    recipientName: s.addressSnapshot?.recipientName || 'Direct Pickup',
    city: s.addressSnapshot?.city || '',
    street: s.addressSnapshot?.street || '',
    deliveryFee: s.deliveryFee?.toString() || '0.00',
    goodsIssueTransactionId: s.goodsIssueTransactionId?.toString() || null,
    pickupVerificationCode: s.pickupVerificationCode,
    createdAt: new Date(s.createdAt).toLocaleDateString(),
  }));

  const hasPendingFleetbaseSync = rows.some(
    (r) =>
      (r.carrierCode === 'FLEETBASE' || Boolean(r.fleetbaseOrderId)) &&
      (r.status === 'READY_FOR_DISPATCH' ||
        r.status === 'PENDING_PROVIDER' ||
        r.status === 'DISPATCHED' ||
        r.status === 'IN_TRANSIT' ||
        !r.trackingNumber)
  );

  useEffect(() => {
    if (isLoading || !hasPendingFleetbaseSync) return;

    const runBackgroundSync = async () => {
      if (isAutoSyncingRef.current) return;
      isAutoSyncingRef.current = true;
      try {
        const res = await syncFleetbaseShipmentsFn({});
        if (res.updatedCount > 0) {
          invalidateFleetbaseQueries();
        }
      } catch {
        // Silent background reconciliation; manual sync surfaces errors
      } finally {
        isAutoSyncingRef.current = false;
      }
    };

    if (!hasRunInitialSyncRef.current) {
      hasRunInitialSyncRef.current = true;
      void runBackgroundSync();
    }

    const timer = setInterval(() => {
      void runBackgroundSync();
    }, 30000);

    return () => clearInterval(timer);
  }, [isLoading, hasPendingFleetbaseSync]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Shipment Management</h1>
          <p className="text-sm text-muted-foreground">
            Monitor shipments, handle customer pickup verification, and dispatch parcels to Fleetbase
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => syncAllMutation.mutate()}
            disabled={syncAllMutation.isPending}
            className="gap-1.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncAllMutation.isPending ? 'animate-spin' : ''}`} />
            {syncAllMutation.isPending ? 'Syncing Fleetbase...' : 'Sync Fleetbase'}
          </Button>
          <Link to="/fulfillment/fleetbase">
            <Button variant="outline" size="sm" className="gap-2 text-xs border-blue-200 text-blue-700 hover:bg-blue-50">
              <Truck className="w-4 h-4 text-blue-600" />
              Fleetbase Fleet Hub
            </Button>
          </Link>
        </div>
      </div>

      <ShipmentsTable
        shipments={rows}
        isLoading={isLoading}
        syncingShipmentId={syncingShipmentId}
        onPostGoodsIssue={(id) => postGoodsIssueMutation.mutate(id)}
        onCustomerPickupVerify={(shipment) => setSelectedPickupShipment(shipment)}
        onFleetbaseDispatch={(shipment) => setSelectedFleetbaseShipment(shipment)}
        onSyncFleetbaseShipment={(shipment) => syncSingleMutation.mutate(shipment.id)}
        onViewDetails={(shipmentId) => {
          navigate({
            to: '/fulfillment/tracking',
            search: { shipmentId },
          });
        }}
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
