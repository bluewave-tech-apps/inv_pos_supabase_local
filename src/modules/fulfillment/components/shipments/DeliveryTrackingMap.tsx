/**
 * Live Delivery Tracking Map Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T067
 * @module modules/fulfillment/components/shipments/DeliveryTrackingMap
 */

import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import type { FleetbaseDriverTelemetry } from '../../schemas/fleetbase-integration.schema';

interface DeliveryTrackingMapProps {
  shipmentNumber: string;
  recipientName: string;
  destinationAddress: string;
  status: string;
  telemetry: FleetbaseDriverTelemetry | null;
  isLoading?: boolean;
  onRefresh?: () => void;
}

export const DeliveryTrackingMap: React.FC<DeliveryTrackingMapProps> = ({
  shipmentNumber,
  recipientName,
  destinationAddress,
  status,
  telemetry,
  isLoading = false,
  onRefresh,
}) => {
  const isActive = status === 'DISPATCHED' || status === 'IN_TRANSIT';

  return (
    <Card className="w-full shadow-sm overflow-hidden">
      <CardHeader className="border-b bg-muted/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Navigation className="w-5 h-5 text-primary" />
              Live Delivery Telemetry - #{shipmentNumber}
            </CardTitle>
            <CardDescription>
              Real-time driver location and route progression
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {isActive ? (
              <Badge className="bg-emerald-600 text-white animate-pulse">
                <Truck className="w-3 h-3 mr-1" /> Active Delivery
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground flex items-center gap-1">
                <Shield className="w-3 h-3 text-amber-500" /> Location Masked (Inactive)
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
        {/* Simulated Map Viewport */}
        <div className="relative h-72 w-full bg-card overflow-hidden flex items-center justify-center">
          {/* Background grid simulation */}
          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(#334155 1px, transparent 1px), linear-gradient(90deg, #334155 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />

          {isActive && telemetry ? (
            <div className="relative z-10 flex flex-col items-center space-y-3">
              {/* Animated Vehicle Pulse Marker */}
              <div className="relative">
                <div className="absolute -inset-3 bg-emerald-500/30 rounded-full animate-ping" />
                <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg border-2 border-white">
                  <Truck className="w-6 h-6" />
                </div>
              </div>

              <div className="bg-secondary/90 text-foreground px-3 py-1.5 rounded-lg border border-border text-xs backdrop-blur space-y-0.5 text-center shadow-md">
                <div className="font-semibold flex items-center justify-center gap-1">
                  <span>Driver #{telemetry.driverId}</span>
                </div>
                <div className="text-[11px] text-foreground/85 font-mono">
                  {telemetry.latitude.toFixed(4)}° N, {telemetry.longitude.toFixed(4)}° E
                </div>
              </div>
            </div>
          ) : (
            <div className="relative z-10 text-center p-6 max-w-sm text-muted-foreground">
              <Shield className="w-10 h-10 text-amber-400 mx-auto mb-2" />
              <div className="text-sm font-medium text-foreground mb-1">
                Telemetry Coordinates Masked
              </div>
              <p className="text-xs text-muted-foreground">
                Driver location telemetry is accessible only while a delivery is actively in-transit.
                Coordinates are masked before dispatch and following delivery for driver privacy.
              </p>
            </div>
          )}

          {/* Destination Pin overlay */}
          <div className="absolute top-4 right-4 bg-secondary/80 backdrop-blur border border-border text-foreground p-2.5 rounded-md text-xs shadow-md max-w-xs">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-400 mb-0.5">
              <MapPin className="w-3.5 h-3.5" /> Destination
            </div>
            <div className="font-medium truncate">{recipientName}</div>
            <div className="text-[11px] text-foreground/85 truncate">{destinationAddress}</div>
          </div>
        </div>

        {/* Telemetry Stats Bar */}
        {isActive && telemetry && (
          <div className="grid grid-cols-3 divide-x border-t p-3 text-xs bg-muted/20">
            <div className="px-3 flex items-center gap-2">
              <Gauge className="w-4 h-4 text-primary" />
              <div>
                <span className="text-muted-foreground block text-[10px]">Speed</span>
                <span className="font-semibold">{telemetry.speed || 0} km/h</span>
              </div>
            </div>
            <div className="px-3 flex items-center gap-2">
              <Compass className="w-4 h-4 text-primary" />
              <div>
                <span className="text-muted-foreground block text-[10px]">Heading</span>
                <span className="font-semibold">{telemetry.heading || 0}°</span>
              </div>
            </div>
            <div className="px-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" />
              <div>
                <span className="text-muted-foreground block text-[10px]">Last Update</span>
                <span className="font-semibold">{new Date(telemetry.updatedAt).toLocaleTimeString()}</span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
