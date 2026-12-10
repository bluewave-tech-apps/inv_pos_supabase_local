/**
 * Fleetbase Order Dispatch & Approval Modal
 * Allows operators to select order configuration and dispatch to Fleetbase
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/shipments/FleetbaseOrderDispatchModal
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { translateFulfillmentEnum } from '../../utils/fulfillment-i18n';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Truck,
  Send,
  MapPin,
  Workflow,
  CheckCircle2,
  AlertCircle,
  Building2,
  Package,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getFleetbaseOrderConfigsFn,
  getFleetbasePlacesFn,
  approveAndDispatchToFleetbaseFn,
} from '../../api/fleetbase-integration.server';
import { extractGeoPoint } from '../../utils/fleetbase-status';
import type { ShipmentRow } from './ShipmentsTable';

interface FleetbaseOrderDispatchModalProps {
  shipment: ShipmentRow | null;
  isOpen: boolean;
  onClose: () => void;
  actorEmployeeId?: string;
  companyId?: string;
}

const SNAPSHOT_FALLBACK_VALUE = '__snapshot__';

export const FleetbaseOrderDispatchModal: React.FC<FleetbaseOrderDispatchModalProps> = ({
  shipment,
  isOpen,
  onClose,
  actorEmployeeId,
  companyId = '1',
}) => {
  const { t } = useTranslation('fulfillment');
  const queryClient = useQueryClient();
  const [selectedOrderConfig, setSelectedOrderConfig] = useState<string>('order_config_aeyxgkfxma');
  const [selectedPickupPlace, setSelectedPickupPlace] = useState<string>('');
  const [selectedDropoffPlace, setSelectedDropoffPlace] = useState<string>(SNAPSHOT_FALLBACK_VALUE);
  const [hasEditedDropoff, setHasEditedDropoff] = useState<boolean>(false);
  const [autoDispatch, setAutoDispatch] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');

  // 1. Fetch available order types from Fleetbase
  const { data: orderConfigs = [], isLoading: isLoadingConfigs } = useQuery({
    queryKey: ['fleetbase-order-configs'],
    queryFn: () => getFleetbaseOrderConfigsFn(),
    enabled: isOpen,
  });

  // 2. Fetch internal places from Fleetbase
  const { data: places = [], isLoading: isLoadingPlaces } = useQuery({
    queryKey: ['fleetbase-places'],
    queryFn: () => getFleetbasePlacesFn(),
    enabled: isOpen,
  });

  // Default selection once loaded
  React.useEffect(() => {
    if (orderConfigs.length > 0 && !selectedOrderConfig) {
      const defaultCfg =
        orderConfigs.find((c) => c.key === 'transport') || orderConfigs[0];
      setSelectedOrderConfig(defaultCfg.id);
    }
  }, [orderConfigs, selectedOrderConfig]);

  React.useEffect(() => {
    if (!isOpen) {
      setHasEditedDropoff(false);
      setSelectedDropoffPlace(SNAPSHOT_FALLBACK_VALUE);
      return;
    }
    if (places.length > 0 && !selectedPickupPlace) {
      const originHub =
        places.find(
          (p) =>
            p.name?.toLowerCase().includes('storefront') ||
            p.name?.toLowerCase().includes('origin hub') ||
            p.name?.toLowerCase().includes('suez')
        ) || places[0];
      setSelectedPickupPlace(originHub.id);
    }
  }, [isOpen, places, selectedPickupPlace]);

  React.useEffect(() => {
    if (!isOpen || !shipment || places.length === 0 || hasEditedDropoff) return;
    const streetLower = (shipment.street || '').trim().toLowerCase();
    const cityLower = (shipment.city || '').trim().toLowerCase();
    const matched = places.find((p) => {
      const pName = (p.name || '').toLowerCase();
      const pAddr = (p.address || p.street1 || '').toLowerCase();
      const pCity = (p.city || '').toLowerCase();
      if (streetLower && (pAddr.includes(streetLower) || pName.includes(streetLower))) {
        return true;
      }
      return Boolean(cityLower && streetLower && pCity === cityLower && pAddr.includes(streetLower));
    });
    if (matched) {
      setSelectedDropoffPlace(matched.id);
    } else {
      setSelectedDropoffPlace(SNAPSHOT_FALLBACK_VALUE);
    }
  }, [isOpen, shipment, places, hasEditedDropoff]);

  // Mutation to approve & dispatch
  const dispatchMutation = useMutation({
    mutationFn: async () => {
      if (!shipment) throw new Error(t('components.fleetbaseDispatchModal.errors.noShipment'));
      return await approveAndDispatchToFleetbaseFn({
        data: {
          data: {
            companyId,
            shipmentId: shipment.id,
            orderConfigId: selectedOrderConfig,
            pickupPlaceId: selectedPickupPlace || undefined,
            dropoffPlaceId:
              selectedDropoffPlace && selectedDropoffPlace !== SNAPSHOT_FALLBACK_VALUE
                ? selectedDropoffPlace
                : undefined,
            notes: notes || undefined,
            autoDispatch,
          },
          actorEmployeeId,
        },
      });
    },
    onSuccess: (res: any) => {
      if (res?.trackingNumber) {
        toast.success(
          t('components.fleetbaseDispatchModal.toasts.sentWithTracking', {
            orderId: res.fleetbaseOrderId,
            trackingNumber: res.trackingNumber,
          })
        );
      } else {
        toast.success(
          t('components.fleetbaseDispatchModal.toasts.sent', {
            orderId: res.fleetbaseOrderId,
          })
        );
      }
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['shipments-dispatch'] });
      queryClient.invalidateQueries({ queryKey: ['shipments-tracking'] });
      queryClient.invalidateQueries({ queryKey: ['fleetbase-orders'] });
      onClose();
    },
    onError: (err: any) => {
      toast.error(err.message || t('components.fleetbaseDispatchModal.errors.dispatchFailed'));
    },
  });

  if (!shipment) return null;

  const currentConfigObj = orderConfigs.find((c) => c.id === selectedOrderConfig);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[580px] p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 bg-muted/30 border-b">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg">
                {t('components.fleetbaseDispatchModal.title')}
              </DialogTitle>
              <DialogDescription className="text-xs">
                {t('components.fleetbaseDispatchModal.subtitle', {
                  shipmentNumber: shipment.shipmentNumber,
                  recipientName: shipment.recipientName,
                })}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-5">
          {/* Destination Snapshot Preview */}
          <div className="p-3.5 bg-muted/40 rounded-lg border text-xs space-y-1">
            <div className="flex items-center justify-between font-medium">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <MapPin className="w-3.5 h-3.5 text-rose-500" />{' '}
                {t('components.fleetbaseDispatchModal.destinationLabel')}
              </span>
              <Badge variant="outline" className="text-[10px]">
                {translateFulfillmentEnum(t, 'statuses', shipment.status)}
              </Badge>
            </div>
            <p className="font-semibold text-foreground">
              {shipment.recipientName} • {shipment.city}
            </p>
            <p className="text-muted-foreground">{shipment.street}</p>
          </div>

          {/* 1. Fleetbase Order Configuration Selection */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Workflow className="w-3.5 h-3.5 text-blue-500" />
              {t('components.fleetbaseDispatchModal.orderTypeLabel')}
            </Label>
            <Select
              value={selectedOrderConfig}
              onValueChange={setSelectedOrderConfig}
              disabled={isLoadingConfigs || dispatchMutation.isPending}
            >
              <SelectTrigger className="w-full text-xs">
                <SelectValue
                  placeholder={t('components.fleetbaseDispatchModal.orderTypePlaceholder')}
                />
              </SelectTrigger>
              <SelectContent>
                {orderConfigs.map((cfg) => (
                  <SelectItem key={cfg.id} value={cfg.id} className="text-xs">
                    <span className="font-medium">{cfg.name}</span>
                    <span className="text-muted-foreground ms-2 font-mono text-[10px]" dir="ltr">
                      ({cfg.namespace})
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {currentConfigObj && (
              <div className="mt-1.5 p-2.5 rounded bg-blue-50/50 border border-blue-100 text-[11px] text-blue-900 space-y-1">
                <p className="font-medium">
                  {currentConfigObj.description || currentConfigObj.name}
                </p>
                {currentConfigObj.flow && currentConfigObj.flow.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1 pt-1 border-t border-blue-200/60">
                    {currentConfigObj.flow.map((step) => (
                      <span
                        key={step.code}
                        className="px-1.5 py-0.5 rounded bg-white text-[10px] border border-blue-200 text-blue-800"
                      >
                        {translateFulfillmentEnum(t, 'fleetbaseStatuses', step.status)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Pickup Origin Place Selection */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-600" />
              {t('components.fleetbaseDispatchModal.pickupOriginLabel')}
            </Label>
            <Select
              value={selectedPickupPlace}
              onValueChange={setSelectedPickupPlace}
              disabled={isLoadingPlaces || dispatchMutation.isPending}
            >
              <SelectTrigger className="w-full text-xs">
                <SelectValue
                  placeholder={t('components.fleetbaseDispatchModal.pickupOriginPlaceholder')}
                />
              </SelectTrigger>
              <SelectContent>
                {places.map((p) => {
                  const geo = extractGeoPoint(p.location);
                  return (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      <span className="font-medium">{p.name || p.address}</span>
                      <span className="text-muted-foreground ms-2 text-[10px]" dir="ltr">
                        • {p.city || p.province || 'EG'}
                        {geo
                          ? ` (${geo.latitude.toFixed(4)}, ${geo.longitude.toFixed(4)})`
                          : ''}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {/* 3. Destination Dropoff Place Selection (Pre-Geocoded Fleetbase Places) */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-rose-500" />
              {t('components.fleetbaseDispatchModal.dropoffLabel')}
            </Label>
            <Select
              value={selectedDropoffPlace}
              onValueChange={(val) => {
                setHasEditedDropoff(true);
                setSelectedDropoffPlace(val);
              }}
              disabled={isLoadingPlaces || dispatchMutation.isPending}
            >
              <SelectTrigger className="w-full text-xs">
                <SelectValue
                  placeholder={t('components.fleetbaseDispatchModal.dropoffPlaceholder')}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SNAPSHOT_FALLBACK_VALUE} className="text-xs">
                  {t('components.fleetbaseDispatchModal.snapshotOption')}
                </SelectItem>
                {places.map((p) => {
                  const geo = extractGeoPoint(p.location);
                  return (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      <span className="font-medium">{p.name || p.address}</span>
                      <span className="text-muted-foreground ms-2 text-[10px]" dir="ltr">
                        • {p.city || p.province || 'EG'}
                        {geo
                          ? ` • ${t('components.fleetbaseDispatchModal.geoVerified')} (${geo.latitude.toFixed(4)}, ${geo.longitude.toFixed(4)})`
                          : ''}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {/* 3. Dispatch Options */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between p-2.5 rounded-lg border bg-muted/20">
              <div className="space-y-0.5">
                <label
                  htmlFor="autoDispatch"
                  className="text-xs font-medium leading-none cursor-pointer"
                >
                  {t('components.fleetbaseDispatchModal.autoDispatchTitle')}
                </label>
                <p className="text-[10px] text-muted-foreground">
                  {t('components.fleetbaseDispatchModal.autoDispatchDesc')}
                </p>
              </div>
              <Switch
                id="autoDispatch"
                checked={autoDispatch}
                onCheckedChange={(checked) => setAutoDispatch(checked)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                {t('components.fleetbaseDispatchModal.notesLabel')}
              </Label>
              <Textarea
                placeholder={t('components.fleetbaseDispatchModal.notesPlaceholder')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="text-xs h-18 resize-none"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="p-4 bg-muted/20 border-t flex items-center justify-between sm:justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={dispatchMutation.isPending}
            className="text-xs"
          >
            {t('common.cancel')}
          </Button>

          <Button
            size="sm"
            onClick={() => dispatchMutation.mutate()}
            disabled={
              !selectedOrderConfig ||
              dispatchMutation.isPending ||
              isLoadingConfigs
            }
            className="text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Send
              className={`w-3.5 h-3.5 ${
                dispatchMutation.isPending ? 'animate-spin' : ''
              }`}
            />
            {dispatchMutation.isPending
              ? t('components.fleetbaseDispatchModal.submitting')
              : t('components.fleetbaseDispatchModal.submitBtn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
