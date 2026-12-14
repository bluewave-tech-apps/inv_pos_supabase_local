/**
 * Shipments List Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T044
 * @module routes/fulfillment/shipments
 */

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { formatLocaleDate } from '@/lib/i18n/format';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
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
  errorComponent: FulfillmentErrorBoundary,
});

function ShipmentsPage() {
  const { t, i18n } = useTranslation('fulfillment');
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
        const parts = [t('pages.shipments.toasts.syncedCount', { count: res.updatedCount })];
        if (res.completedCount > 0) {
          parts.push(
            t('pages.shipments.toasts.completedSuffix', { count: res.completedCount })
          );
        }
        if (res.backfilledTrackingCount > 0) {
          parts.push(
            t('pages.shipments.toasts.trackingBackfilledSuffix', {
              count: res.backfilledTrackingCount,
            })
          );
        }
        toast.success(parts.join(' • '));
        invalidateFleetbaseQueries();
      } else {
        toast.info(t('pages.shipments.toasts.allUpToDate', { count: res.checkedCount }));
      }
      if (res.errors.length > 0) {
        toast.warning(
          t('pages.shipments.toasts.syncWarnings', { error: res.errors[0] })
        );
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || t('pages.shipments.toasts.syncAllError'));
    },
  });

  const syncSingleMutation = useMutation({
    mutationFn: (shipmentId: string) => {
      setSyncingShipmentId(shipmentId);
      return syncSingleShipmentFromFleetbaseFn({ data: { shipmentId } });
    },
    onSuccess: (res: any) => {
      if (res?.reconcileResult?.updated) {
        const statusLabel = `${translateFulfillmentEnum(t, 'statuses', res.status)}${res.trackingNumber ? ` • ${res.trackingNumber}` : ''}`;
        toast.success(
          t('pages.shipments.toasts.singleSynced', {
            shipmentNumber: res.shipmentNumber,
            status: statusLabel,
          })
        );
        invalidateFleetbaseQueries();
      } else {
        toast.info(
          t('pages.shipments.toasts.singleAlreadyUpToDate', {
            shipmentNumber: res?.shipmentNumber || '',
          })
        );
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || t('pages.shipments.toasts.singleSyncError'));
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
      toast.success(t('pages.shipments.toasts.giPosted'));
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
    },
    onError: (err: any) => {
      toast.error(err.message || t('pages.shipments.toasts.giError'));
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
      toast.success(t('pages.shipments.toasts.courierDispatched'));
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
    },
    onError: (err: any) => {
      toast.error(err.message || t('pages.shipments.toasts.courierHandoverError'));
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
      toast.success(t('pages.shipments.toasts.pickupVerified'));
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
    },
    onError: (err: any) => {
      toast.error(err.message || t('pages.shipments.toasts.pickupVerifyError'));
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
    fleetbaseOrderId: s.fleetbaseOrderId ?? null,
    deliveredAt: s.deliveredAt ? new Date(s.deliveredAt).toISOString() : null,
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
          <h1 className="text-2xl font-bold tracking-tight">{t('pages.shipments.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('pages.shipments.subtitle')}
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
            {syncAllMutation.isPending
              ? t('pages.shipments.syncingFleetbase')
              : t('pages.shipments.syncFleetbase')}
          </Button>
          <Link to="/fulfillment/fleetbase">
            <Button variant="outline" size="sm" className="gap-2 text-xs border-blue-200 text-blue-700 hover:bg-blue-50">
              <Truck className="w-4 h-4 text-blue-600" />
              {t('pages.shipments.fleetbaseHubBtn')}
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
          const carrier = prompt(t('pages.shipments.prompts.enterCarrier'), 'DHL');
          if (!carrier) return;
          const tracking = prompt(t('pages.shipments.prompts.enterTracking'));
          if (!tracking) return;
          const agent = prompt(t('pages.shipments.prompts.enterAgent'));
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
