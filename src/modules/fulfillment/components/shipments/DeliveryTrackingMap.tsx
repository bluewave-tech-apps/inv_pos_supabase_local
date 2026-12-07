/**
 * Live Delivery Tracking Map Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T067
 * @module modules/fulfillment/components/shipments/DeliveryTrackingMap
 */

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Navigation,
  Truck,
  MapPin,
  RefreshCw,
  Shield,
  Clock,
  Compass,
  Gauge,
  ExternalLink,
  CheckCircle2,
  User,
  Phone,
  Building2,
  Route as RouteIcon,
} from 'lucide-react';
import type {
  FleetbaseDriverTelemetry,
  FleetbaseLiveTrackingSnapshotDTO,
} from '../../schemas/fleetbase-integration.schema';
import { buildFleetbaseTrackingUrl, getFleetbaseConsoleUrl } from '../../utils/fleetbase-urls';

interface DeliveryTrackingMapProps {
  shipmentNumber: string;
  recipientName: string;
  destinationAddress: string;
  status: string;
  telemetry: FleetbaseDriverTelemetry | null;
  liveTracking?: FleetbaseLiveTrackingSnapshotDTO | null;
  isLoading?: boolean;
  onRefresh?: () => void;
}

export const DeliveryTrackingMap: React.FC<DeliveryTrackingMapProps> = ({
  shipmentNumber,
  recipientName,
  destinationAddress,
  status,
  telemetry,
  liveTracking = null,
  isLoading = false,
  onRefresh,
}) => {
  const effectiveStatus = liveTracking?.shipmentStatus || status;
  const isActive =
    effectiveStatus === 'DISPATCHED' ||
    effectiveStatus === 'IN_TRANSIT' ||
    effectiveStatus === 'PENDING_PROVIDER';
  const isCompleted = effectiveStatus === 'DELIVERED' || effectiveStatus === 'AWAITING_REVIEW';
  const effectiveTelemetry = liveTracking ? liveTracking.telemetry : telemetry;
  const fleetbaseConsoleUrl = getFleetbaseConsoleUrl(import.meta.env.VITE_FLEETBASE_CONSOLE_URL);
  const trackingUrl =
    liveTracking?.trackingUrl ||
    buildFleetbaseTrackingUrl(liveTracking?.trackingNumber, fleetbaseConsoleUrl);

  const driverName =
    effectiveTelemetry?.driverName || liveTracking?.driver?.name || null;
  const driverPhone =
    effectiveTelemetry?.driverPhone || liveTracking?.driver?.phone || null;
  const vehicleLabel =
    [
      effectiveTelemetry?.vehicleName || liveTracking?.driver?.vehicleName,
      effectiveTelemetry?.vehiclePlate || liveTracking?.driver?.vehiclePlate,
    ]
      .filter(Boolean)
      .join(' • ') || null;

  return (
    <Card className="w-full shadow-sm overflow-hidden">
      <CardHeader className="border-b bg-muted/20 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg flex flex-wrap items-center gap-2">
              <Navigation className="w-5 h-5 text-primary" />
              <span>Live Delivery Telemetry - #{shipmentNumber}</span>
              {liveTracking?.fleetbaseStatus && (
                <Badge variant="outline" className="text-[11px] font-mono uppercase">
                  Fleetbase: {liveTracking.fleetbaseStatus}
                </Badge>
              )}
            </CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-2 mt-1">
              <span>Real-time Fleetbase status, tracking code, and route surveillance</span>
              {liveTracking?.fleetbaseOrderId && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  • Order: {liveTracking.fleetbaseOrderId}
                </span>
              )}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {liveTracking?.trackingNumber && trackingUrl && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 text-xs font-mono text-blue-600 border-blue-200 hover:bg-blue-50 gap-1.5"
              >
                <a href={trackingUrl} target="_blank" rel="noopener noreferrer">
                  <span>{liveTracking.trackingNumber}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </Button>
            )}
            {isActive ? (
              <Badge className="bg-emerald-600 text-white animate-pulse">
                <Truck className="w-3 h-3 mr-1" />{' '}
                {effectiveStatus === 'IN_TRANSIT' ? 'In Transit' : 'Active Delivery'}
              </Badge>
            ) : isCompleted ? (
              <Badge className="bg-emerald-700 text-white flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />{' '}
                {effectiveStatus === 'AWAITING_REVIEW' ? 'Awaiting Review' : 'Delivered'}
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground flex items-center gap-1">
                <Shield className="w-3 h-3 text-amber-500" /> {effectiveStatus.replace(/_/g, ' ')}
              </Badge>
            )}
            {onRefresh && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRefresh}
                disabled={isLoading}
                className="h-8 text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {/* Telemetry Viewport */}
        <div className="relative min-h-72 w-full bg-card overflow-hidden flex items-center justify-center p-4">
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(#334155 1px, transparent 1px), linear-gradient(90deg, #334155 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />

          {isActive && effectiveTelemetry ? (
            <div className="relative z-10 flex flex-col items-center space-y-3">
              <div className="relative">
                <div className="absolute -inset-3 bg-emerald-500/30 rounded-full animate-ping" />
                <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg border-2 border-white">
                  <Truck className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-secondary/90 text-foreground px-3.5 py-2 rounded-lg border border-border text-xs backdrop-blur space-y-1 text-center shadow-md">
                <div className="font-semibold flex items-center justify-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{driverName || `Driver #${effectiveTelemetry.driverId}`}</span>
                </div>
                {driverPhone && (
                  <div className="text-[11px] text-muted-foreground font-mono flex items-center justify-center gap-1">
                    <Phone className="w-3 h-3" /> {driverPhone}
                  </div>
                )}
                {vehicleLabel && (
                  <div className="text-[11px] text-muted-foreground">{vehicleLabel}</div>
                )}
                <div className="text-[11px] text-foreground/85 font-mono">
                  {effectiveTelemetry.latitude.toFixed(5)}° N,{' '}
                  {effectiveTelemetry.longitude.toFixed(5)}° E
                </div>
              </div>
            </div>
          ) : isActive ? (
            <div className="relative z-10 text-center p-6 max-w-sm text-muted-foreground">
              <Truck className="w-10 h-10 text-blue-500 mx-auto mb-2" />
              <div className="text-sm font-medium text-foreground mb-1">
                Awaiting Live GPS from Fleetbase Driver
              </div>
              <p className="text-xs text-muted-foreground">
                {driverName
                  ? `Assigned to ${driverName}${driverPhone ? ` (${driverPhone})` : ''}. Live coordinates will appear once the driver app reports GPS telemetry.`
                  : 'Order is synced with Fleetbase and waiting for driver GPS telemetry.'}
              </p>
            </div>
          ) : (
            <div className="relative z-10 text-center p-6 max-w-sm text-muted-foreground">
              {isCompleted ? (
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              ) : (
                <Shield className="w-10 h-10 text-amber-400 mx-auto mb-2" />
              )}
              <div className="text-sm font-medium text-foreground mb-1">
                {isCompleted ? 'Delivery Completed — Telemetry Masked' : 'Telemetry Coordinates Masked'}
              </div>
              <p className="text-xs text-muted-foreground">
                Driver location telemetry is accessible only while a delivery is actively in-transit.
                Coordinates are masked before dispatch and following delivery for driver privacy.
              </p>
            </div>
          )}

          {/* Origin Pickup Pin overlay */}
          {liveTracking?.pickup && (
            <div className="hidden sm:block absolute top-4 left-4 bg-secondary/85 backdrop-blur border border-border text-foreground p-2.5 rounded-md text-xs shadow-md max-w-xs">
              <div className="flex items-center gap-1.5 font-semibold text-blue-400 mb-0.5">
                <Building2 className="w-3.5 h-3.5" /> Pickup Hub
              </div>
              <div className="font-medium truncate">
                {liveTracking.pickup.name || 'Origin Hub'}
              </div>
              {liveTracking.pickup.address && (
                <div className="text-[11px] text-foreground/85 truncate">
                  {liveTracking.pickup.address}
                </div>
              )}
              {liveTracking.pickup.latitude != null && liveTracking.pickup.longitude != null && (
                <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                  {liveTracking.pickup.latitude.toFixed(4)},{' '}
                  {liveTracking.pickup.longitude.toFixed(4)}
                </div>
              )}
            </div>
          )}

          {/* Destination Pin overlay */}
          <div className="hidden sm:block absolute top-4 right-4 bg-secondary/85 backdrop-blur border border-border text-foreground p-2.5 rounded-md text-xs shadow-md max-w-xs">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-400 mb-0.5">
              <MapPin className="w-3.5 h-3.5" /> Destination
            </div>
            <div className="font-medium truncate">
              {liveTracking?.dropoff?.name || recipientName}
            </div>
            <div className="text-[11px] text-foreground/85 truncate">
              {liveTracking?.dropoff?.address || destinationAddress}
            </div>
            {liveTracking?.dropoff?.latitude != null &&
              liveTracking?.dropoff?.longitude != null && (
                <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                  {liveTracking.dropoff.latitude.toFixed(4)},{' '}
                  {liveTracking.dropoff.longitude.toFixed(4)}
                </div>
              )}
          </div>
        </div>

        {/* Telemetry Stats Bar */}
        {isActive && effectiveTelemetry && (
          <div className="grid grid-cols-3 divide-x border-t p-3 text-xs bg-muted/20">
            <div className="px-3 flex items-center gap-2">
              <Gauge className="w-4 h-4 text-primary" />
              <div>
                <span className="text-muted-foreground block text-[10px]">Speed</span>
                <span className="font-semibold">{effectiveTelemetry.speed || 0} km/h</span>
              </div>
            </div>
            <div className="px-3 flex items-center gap-2">
              <Compass className="w-4 h-4 text-primary" />
              <div>
                <span className="text-muted-foreground block text-[10px]">Heading</span>
                <span className="font-semibold">{effectiveTelemetry.heading || 0}°</span>
              </div>
            </div>
            <div className="px-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" />
              <div>
                <span className="text-muted-foreground block text-[10px]">Last Update</span>
                <span className="font-semibold">
                  {new Date(effectiveTelemetry.updatedAt).toLocaleTimeString()}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Fleetbase Status Timeline */}
        {liveTracking && liveTracking.trackingStatuses.length > 0 && (
          <div className="border-t p-4 bg-muted/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <RouteIcon className="w-3.5 h-3.5 text-primary" />
                Fleetbase Tracking Timeline ({liveTracking.trackingStatuses.length})
              </div>
              <span className="text-[10px] text-muted-foreground font-mono">
                Synced {new Date(liveTracking.syncedAt).toLocaleTimeString()}
              </span>
            </div>
            <div className="space-y-2">
              {liveTracking.trackingStatuses.map((step, idx) => {
                const isLast = idx === liveTracking.trackingStatuses.length - 1;
                return (
                  <div
                    key={step.id}
                    className="flex items-start justify-between gap-3 text-xs rounded-md border bg-card px-3 py-2"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                          isLast ? 'bg-emerald-500' : 'bg-blue-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">{step.status}</span>
                          {step.code && (
                            <Badge variant="outline" className="text-[10px] font-mono">
                              {step.code}
                            </Badge>
                          )}
                        </div>
                        {step.details && (
                          <p className="text-[11px] text-muted-foreground truncate">
                            {step.details}
                          </p>
                        )}
                      </div>
                    </div>
                    {step.createdAt && (
                      <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                        {new Date(step.createdAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
