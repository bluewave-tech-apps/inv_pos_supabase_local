/**
 * Live Delivery Tracking Route View
 * Feature: 020-fulfillment-shipment-management
 * Task: T068
 * @module routes/fulfillment/tracking
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { listShipmentsFn } from '@/modules/fulfillment/api/shipment-management.server';
import { getDriverTelemetryFn } from '@/modules/fulfillment/api/fleetbase-integration.server';
import { DeliveryTrackingMap } from '@/modules/fulfillment/components/shipments/DeliveryTrackingMap';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Navigation, Truck, Search, MapPin } from 'lucide-react';

export const Route = createFileRoute('/fulfillment/tracking')({
  component: DeliveryTrackingPage,
});

function DeliveryTrackingPage() {
  const companyId = '1';
  const [selectedShipmentId, setSelectedShipmentId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const { data: shipmentsData, isLoading: isLoadingShipments } = useQuery({
    queryKey: ['shipments-tracking', companyId],
    queryFn: () => listShipmentsFn({ data: { companyId } }),
  });

  const activeShipments = (shipmentsData?.items || []).filter(
    (s: any) =>
      s.shipmentType !== 'CUSTOMER_PICKUP' &&
      (s.status === 'DISPATCHED' || s.status === 'IN_TRANSIT' || s.status === 'READY_FOR_DISPATCH')
  );

  const selectedShipment =
    activeShipments.find((s: any) => s.id.toString() === selectedShipmentId) ||
    activeShipments[0] ||
    null;

  const { data: telemetry, isLoading: isLoadingTelemetry, refetch } = useQuery({
    queryKey: ['driver-telemetry', companyId, selectedShipment?.id?.toString()],
    queryFn: () =>
      selectedShipment
        ? getDriverTelemetryFn({
            data: {
              companyId,
              shipmentId: selectedShipment.id.toString(),
            },
          })
        : null,
    enabled: !!selectedShipment,
    refetchInterval: 15000, // Poll active location every 15 seconds
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200">
          <Navigation className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Active Delivery Fleet Tracking</h1>
          <p className="text-sm text-muted-foreground">
            Live telemetry and route surveillance for in-transit parcels and company drivers
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Dispatches List */}
        <div className="space-y-4">
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Active Deliveries</span>
                <Badge variant="secondary" className="font-mono">
                  {activeShipments.length}
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                Select an in-transit parcel to inspect live coordinates
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoadingShipments ? (
                <div className="p-6 text-center text-xs text-muted-foreground">Loading dispatches...</div>
              ) : activeShipments.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  No active fleet deliveries currently in transit.
                </div>
              ) : (
                activeShipments.map((s: any) => {
                  const isSelected = selectedShipment?.id === s.id;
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
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono font-semibold">{s.shipmentNumber}</span>
                        <Badge
                          className={
                            s.status === 'IN_TRANSIT'
                              ? 'bg-amber-600 text-white text-[10px]'
                              : 'bg-blue-600 text-white text-[10px]'
                          }
                        >
                          {s.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <div className="text-muted-foreground">
                        <div>
                          <strong>To:</strong> {s.addressSnapshot?.recipientName || 'Customer'}
                        </div>
                        <div className="truncate">
                          {s.addressSnapshot?.city}, {s.addressSnapshot?.street}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Live Telemetry Map Panel */}
        <div className="lg:col-span-2 space-y-4">
          {selectedShipment ? (
            <DeliveryTrackingMap
              shipmentNumber={selectedShipment.shipmentNumber}
              recipientName={selectedShipment.addressSnapshot?.recipientName || 'Customer'}
              destinationAddress={`${selectedShipment.addressSnapshot?.city || ''}, ${
                selectedShipment.addressSnapshot?.street || ''
              }`}
              status={selectedShipment.status}
              telemetry={telemetry ?? null}
              isLoading={isLoadingTelemetry}
              onRefresh={() => refetch()}
            />
          ) : (
            <div className="p-12 text-center text-muted-foreground border rounded-lg border-dashed">
              <Truck className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
              No active shipment selected for telemetry display.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
