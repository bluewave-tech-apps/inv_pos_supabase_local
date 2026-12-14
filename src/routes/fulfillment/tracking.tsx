/**
 * Live Delivery Tracking Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T068
 * @module routes/fulfillment/tracking
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createFileRoute } from '@tanstack/react-router';
import { FulfillmentErrorBoundary } from '@/modules/fulfillment/components/FulfillmentErrorBoundary';
import { translateFulfillmentEnum } from '@/modules/fulfillment/utils/fulfillment-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { listShipmentsFn } from '@/modules/fulfillment/api/shipment-management.server';
import {
  getShipmentLiveTrackingFn,
  syncFleetbaseShipmentsFn,
} from '@/modules/fulfillment/api/fleetbase-integration.server';
import { DeliveryTrackingMap } from '@/modules/fulfillment/components/shipments/DeliveryTrackingMap';
import { buildFleetbaseTrackingUrl, getFleetbaseConsoleUrl } from '@/modules/fulfillment/utils/fleetbase-urls';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Navigation, Truck, Search, RefreshCw, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

const TrackingSearchSchema = z.object({
  shipmentId: z.string().optional(),
});

export const Route = createFileRoute('/fulfillment/tracking')({
  validateSearch: (search) => TrackingSearchSchema.parse(search),
  component: DeliveryTrackingPage,
  errorComponent: FulfillmentErrorBoundary,
});

type StatusFilterTab = 'ACTIVE' | 'COMPLETED' | 'ALL';

function DeliveryTrackingPage() {
  const { t } = useTranslation('fulfillment');
  const { shipmentId: searchShipmentId } = Route.useSearch();
  const queryClient = useQueryClient();
  const companyId = '1';
  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(
    searchShipmentId ?? null
  );
  const [statusTab, setStatusTab] = useState<StatusFilterTab>('ALL');
  const [search, setSearch] = useState('');
  const isAutoSyncingRef = useRef(false);
  const hasRunInitialSyncRef = useRef(false);
  const fleetbaseConsoleUrl = getFleetbaseConsoleUrl(import.meta.env.VITE_FLEETBASE_CONSOLE_URL);

  useEffect(() => {
    if (searchShipmentId) {
      setSelectedShipmentId(searchShipmentId);
      setStatusTab('ALL');
    }
  }, [searchShipmentId]);

  const { data: shipmentsData, isLoading: isLoadingShipments } = useQuery({
    queryKey: ['shipments-tracking', companyId],
    queryFn: () => listShipmentsFn({ data: { companyId } }),
  });

  const invalidateTrackingQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['shipments-tracking'] });
    queryClient.invalidateQueries({ queryKey: ['shipments'] });
    queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
    queryClient.invalidateQueries({ queryKey: ['fleetbase-orders'] });
  };

  const syncAllMutation = useMutation({
    mutationFn: () => syncFleetbaseShipmentsFn({}),
    onSuccess: (res) => {
      if (res.updatedCount > 0) {
        const base = t('pages.tracking.toasts.synced', { count: res.updatedCount });
        const suffix =
          res.completedCount > 0
            ? t('pages.tracking.toasts.completedSuffix', { count: res.completedCount })
            : '';
        toast.success(`${base}${suffix}`);
        invalidateTrackingQueries();
      } else {
        toast.info(t('pages.tracking.toasts.allUpToDate', { count: res.checkedCount }));
      }
      queryClient.invalidateQueries({ queryKey: ['shipment-live-tracking'] });
    },
    onError: (err: any) => {
      toast.error(err?.message || t('pages.tracking.toasts.syncError'));
    },
  });

  const deliveryShipments = useMemo(() => {
    return (shipmentsData?.items || []).filter(
      (s: any) => s.shipmentType !== 'CUSTOMER_PICKUP'
    );
  }, [shipmentsData]);

  const activeCount = useMemo(
    () =>
      deliveryShipments.filter(
        (s: any) =>
          s.status === 'READY_FOR_DISPATCH' ||
          s.status === 'PENDING_PROVIDER' ||
          s.status === 'DISPATCHED' ||
          s.status === 'IN_TRANSIT'
      ).length,
    [deliveryShipments]
  );

  const completedCount = useMemo(
    () =>
      deliveryShipments.filter(
        (s: any) => s.status === 'DELIVERED' || s.status === 'AWAITING_REVIEW'
      ).length,
    [deliveryShipments]
  );

  const filteredShipments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deliveryShipments.filter((s: any) => {
      const isActive =
        s.status === 'READY_FOR_DISPATCH' ||
        s.status === 'PENDING_PROVIDER' ||
        s.status === 'DISPATCHED' ||
        s.status === 'IN_TRANSIT';
      const isCompleted = s.status === 'DELIVERED' || s.status === 'AWAITING_REVIEW';

      if (statusTab === 'ACTIVE' && !isActive) return false;
      if (statusTab === 'COMPLETED' && !isCompleted) return false;

      if (!q) return true;
      return (
        (s.shipmentNumber || '').toLowerCase().includes(q) ||
        (s.trackingNumber || '').toLowerCase().includes(q) ||
        (s.fleetbaseOrderId || '').toLowerCase().includes(q) ||
        (s.addressSnapshot?.recipientName || '').toLowerCase().includes(q) ||
        (s.addressSnapshot?.city || '').toLowerCase().includes(q)
      );
    });
  }, [deliveryShipments, statusTab, search]);

  const selectedShipment =
    filteredShipments.find((s: any) => s.id.toString() === selectedShipmentId) ||
    deliveryShipments.find((s: any) => s.id.toString() === selectedShipmentId) ||
    filteredShipments[0] ||
    null;

  const selectedIsActive =
    selectedShipment?.status === 'READY_FOR_DISPATCH' ||
    selectedShipment?.status === 'PENDING_PROVIDER' ||
    selectedShipment?.status === 'DISPATCHED' ||
    selectedShipment?.status === 'IN_TRANSIT';

  const {
    data: liveTracking,
    isLoading: isLoadingTelemetry,
    isRefetching: isRefetchingLive,
    refetch,
  } = useQuery({
    queryKey: ['shipment-live-tracking', companyId, selectedShipment?.id?.toString()],
    queryFn: () =>
      selectedShipment
        ? getShipmentLiveTrackingFn({
            data: {
              shipmentId: selectedShipment.id.toString(),
            },
          })
        : null,
    enabled: !!selectedShipment,
    refetchInterval: selectedIsActive ? 15000 : false,
  });

  useEffect(() => {
    if (liveTracking?.statusChanged) {
      invalidateTrackingQueries();
    }
  }, [liveTracking?.statusChanged, liveTracking?.shipmentStatus]);

  useEffect(() => {
    if (isLoadingShipments) return;

    const hasPendingFleetbase = deliveryShipments.some(
      (s: any) =>
        (s.carrierCode === 'FLEETBASE' || Boolean(s.fleetbaseOrderId)) &&
        (s.status === 'READY_FOR_DISPATCH' ||
          s.status === 'PENDING_PROVIDER' ||
          s.status === 'DISPATCHED' ||
          s.status === 'IN_TRANSIT' ||
          !s.trackingNumber)
    );

    if (!hasPendingFleetbase) return;

    const runSync = async () => {
      if (isAutoSyncingRef.current) return;
      isAutoSyncingRef.current = true;
      try {
        const res = await syncFleetbaseShipmentsFn({});
        if (res.updatedCount > 0) {
          invalidateTrackingQueries();
        }
      } catch {
        // Silent background sync
      } finally {
        isAutoSyncingRef.current = false;
      }
    };

    if (!hasRunInitialSyncRef.current) {
      hasRunInitialSyncRef.current = true;
      void runSync();
    }

    const timer = setInterval(() => {
      void runSync();
    }, 20000);

    return () => clearInterval(timer);
  }, [isLoadingShipments, deliveryShipments]);

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'DELIVERED':
        return 'bg-emerald-600 text-white text-[10px]';
      case 'AWAITING_REVIEW':
        return 'bg-purple-600 text-white text-[10px]';
      case 'IN_TRANSIT':
        return 'bg-amber-600 text-white text-[10px]';
      case 'DISPATCHED':
        return 'bg-blue-600 text-white text-[10px]';
      case 'DELIVERY_FAILED':
        return 'bg-destructive text-destructive-foreground text-[10px]';
      default:
        return 'bg-slate-600 text-white text-[10px]';
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200">
            <Navigation className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('pages.tracking.title')}</h1>
            <p className="text-sm text-muted-foreground">
              {t('pages.tracking.subtitle')}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => syncAllMutation.mutate()}
          disabled={syncAllMutation.isPending}
          className="gap-1.5 text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncAllMutation.isPending ? 'animate-spin' : ''}`} />
          {syncAllMutation.isPending
            ? t('pages.tracking.syncing')
            : t('pages.tracking.syncBtn')}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Deliveries List */}
        <div className="space-y-4">
          <Card className="shadow-sm">
            <CardHeader className="pb-3 space-y-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{t('pages.tracking.listTitle')}</CardTitle>
                <Badge variant="secondary" className="font-mono">
                  {filteredShipments.length}
                </Badge>
              </div>
              <CardDescription className="text-xs">
                {t('pages.tracking.listDesc')}
              </CardDescription>

              <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-md">
                {(
                  [
                    {
                      key: 'ALL',
                      label: t('pages.tracking.tabs.all', {
                        count: deliveryShipments.length,
                      }),
                    },
                    {
                      key: 'ACTIVE',
                      label: t('pages.tracking.tabs.active', { count: activeCount }),
                    },
                    {
                      key: 'COMPLETED',
                      label: t('pages.tracking.tabs.completed', {
                        count: completedCount,
                      }),
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusTab(tab.key)}
                    className={`flex-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                      statusTab === tab.key
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder={t('pages.tracking.searchPlaceholder')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="ps-8 h-8 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 max-h-[540px] overflow-y-auto">
              {isLoadingShipments ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  {t('pages.tracking.loading')}
                </div>
              ) : filteredShipments.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  {t('pages.tracking.empty')}
                </div>
              ) : (
                filteredShipments.map((s: any) => {
                  const isSelected = selectedShipment?.id === s.id;
                  const trackingUrl =
                    (s.carrierCode === 'FLEETBASE' || s.fleetbaseOrderId) && s.trackingNumber
                      ? buildFleetbaseTrackingUrl(s.trackingNumber, fleetbaseConsoleUrl)
                      : null;

                  return (
                    <div
                      key={s.id}
                      onClick={() => setSelectedShipmentId(s.id.toString())}
                      className={`p-3 rounded-lg border text-xs cursor-pointer transition-all ${
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <span className="font-mono font-semibold truncate" dir="ltr">
                          {s.shipmentNumber}
                        </span>
                        <Badge className={getStatusBadgeClass(s.status)}>
                          {translateFulfillmentEnum(t, 'statuses', s.status)}
                        </Badge>
                      </div>
                      <div className="text-muted-foreground space-y-0.5">
                        <div className="truncate">
                          <strong>{t('pages.tracking.toLabel')}</strong>{' '}
                          {s.addressSnapshot?.recipientName || t('pages.tracking.customerFallback')}
                        </div>
                        <div className="truncate">
                          {s.addressSnapshot?.city}, {s.addressSnapshot?.street}
                        </div>
                        {s.trackingNumber && (
                          <div className="flex items-center justify-between pt-1 font-mono text-[11px]">
                            <span className="text-foreground/80" dir="ltr">
                              {s.trackingNumber}
                            </span>
                            {trackingUrl && (
                              <a
                                href={trackingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-blue-600 hover:underline inline-flex items-center gap-0.5"
                              >
                                {t('pages.tracking.trackLink')} <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Live Telemetry & Sync Panel */}
        <div className="lg:col-span-2 space-y-4">
          {selectedShipment ? (
            <DeliveryTrackingMap
              shipmentNumber={selectedShipment.shipmentNumber}
              recipientName={
                selectedShipment.addressSnapshot?.recipientName ||
                t('pages.tracking.customerFallback')
              }
              destinationAddress={`${selectedShipment.addressSnapshot?.city || ''}, ${
                selectedShipment.addressSnapshot?.street || ''
              }`}
              status={selectedShipment.status}
              telemetry={liveTracking?.telemetry ?? null}
              liveTracking={liveTracking ?? null}
              isLoading={isLoadingTelemetry || isRefetchingLive}
              onRefresh={() => refetch()}
            />
          ) : (
            <div className="p-12 text-center text-muted-foreground border rounded-lg border-dashed">
              <Truck className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
              {t('pages.tracking.noSelection')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
