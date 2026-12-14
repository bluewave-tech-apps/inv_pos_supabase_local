/**
 * Fleetbase Order Dispatch & Approval Modal
 * Allows operators to select order configuration and dispatch to Fleetbase
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/shipments/FleetbaseOrderDispatchModal
 */

import React, { useMemo, useState } from 'react';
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
import { Input } from '@/components/ui/input';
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
  AlertCircle,
  Building2,
  UserCheck,
  Tag,
  Search,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getFleetbaseOrderConfigsFn,
  getFleetbasePlacesFn,
  getFleetbaseCustomersFn,
  getFleetbaseServiceRatesFn,
  getFleetbaseServiceQuotesFn,
  approveAndDispatchToFleetbaseFn,
} from '../../api/fleetbase-integration.server';
import {
  extractGeoPoint,
  partitionCustomerPlaces,
} from '../../utils/fleetbase-status';
import type { FleetbaseServiceQuoteDTO } from '../../schemas/fleetbase-integration.schema';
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
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [selectedOrderConfig, setSelectedOrderConfig] = useState<string>('order_config_aeyxgkfxma');
  const [selectedServiceRateId, setSelectedServiceRateId] = useState<string>('');
  const [selectedPickupPlace, setSelectedPickupPlace] = useState<string>('');
  const [selectedDropoffPlace, setSelectedDropoffPlace] = useState<string>(SNAPSHOT_FALLBACK_VALUE);
  const [hasEditedDropoff, setHasEditedDropoff] = useState<boolean>(false);
  const [autoDispatch, setAutoDispatch] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>('');

  // 1. Fetch active Fleetbase customers
  const { data: customers = [], isLoading: isLoadingCustomers } = useQuery({
    queryKey: ['fleetbase-customers'],
    queryFn: () => getFleetbaseCustomersFn(),
    enabled: isOpen,
  });

  // 2. Fetch available order types from Fleetbase
  const { data: orderConfigs = [], isLoading: isLoadingConfigs } = useQuery({
    queryKey: ['fleetbase-order-configs'],
    queryFn: () => getFleetbaseOrderConfigsFn(),
    enabled: isOpen,
  });

  // 3. Fetch internal places from Fleetbase
  const { data: places = [], isLoading: isLoadingPlaces } = useQuery({
    queryKey: ['fleetbase-places'],
    queryFn: () => getFleetbasePlacesFn(),
    enabled: isOpen,
  });

  const currentConfigObj = useMemo(
    () => orderConfigs.find((c) => c.id === selectedOrderConfig),
    [orderConfigs, selectedOrderConfig]
  );

  const selectedServiceType = currentConfigObj?.key || 'transport';

  // 4. Fetch Service Rates filtered by selected service type / order config
  const { data: serviceRates = [], isLoading: isLoadingRates } = useQuery({
    queryKey: ['fleetbase-service-rates', selectedServiceType, selectedOrderConfig],
    queryFn: () =>
      getFleetbaseServiceRatesFn({
        data: {
          serviceType: selectedServiceType,
          orderConfigId: selectedOrderConfig || undefined,
        },
      }),
    enabled: isOpen && Boolean(selectedOrderConfig),
  });

  const canFetchQuotes =
    isOpen &&
    Boolean(selectedPickupPlace) &&
    Boolean(selectedDropoffPlace) &&
    selectedDropoffPlace !== SNAPSHOT_FALLBACK_VALUE &&
    Boolean(selectedServiceType);

  // 5. Fetch live Service Quotes when pickup & dropoff places are selected
  const { data: serviceQuotes = [], isFetching: isFetchingQuotes } = useQuery({
    queryKey: [
      'fleetbase-service-quotes',
      selectedPickupPlace,
      selectedDropoffPlace,
      selectedServiceType,
    ],
    queryFn: () =>
      getFleetbaseServiceQuotesFn({
        data: {
          pickup: selectedPickupPlace,
          dropoff: selectedDropoffPlace,
          serviceType: selectedServiceType,
        },
      }),
    enabled: canFetchQuotes,
  });

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.business_name || '').toLowerCase().includes(q) ||
        (c.title || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const selectedCustomerObj = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const { customerPlaces, otherPlaces } = useMemo(
    () => partitionCustomerPlaces(selectedCustomerObj, places),
    [selectedCustomerObj, places]
  );

  const quotesByRateId = useMemo(() => {
    const map = new Map<string, FleetbaseServiceQuoteDTO>();
    for (const q of serviceQuotes) {
      if (q.service_rate) {
        map.set(q.service_rate, q);
      }
    }
    return map;
  }, [serviceQuotes]);

  const selectedServiceRateObj = useMemo(
    () => serviceRates.find((r) => r.id === selectedServiceRateId) || null,
    [serviceRates, selectedServiceRateId]
  );

  const selectedQuoteObj = useMemo(
    () => (selectedServiceRateId ? quotesByRateId.get(selectedServiceRateId) || null : null),
    [quotesByRateId, selectedServiceRateId]
  );

  const effectiveAmountMajor = selectedQuoteObj
    ? selectedQuoteObj.amount_major
    : selectedServiceRateObj
      ? selectedServiceRateObj.base_fee_major
      : null;

  const effectiveCurrency =
    selectedQuoteObj?.currency || selectedServiceRateObj?.currency || 'EGP';

  // Hydrate pre-selected Fleetbase preferences from shipment when modal opens
  React.useEffect(() => {
    if (!isOpen || !shipment) return;
    setSelectedCustomerId(shipment.fleetbaseCustomerId || '');
    setCustomerSearch('');
    setSelectedOrderConfig(shipment.fleetbaseOrderConfigId || 'order_config_aeyxgkfxma');
    setSelectedServiceRateId(shipment.fleetbaseServiceRateId || '');
    if (shipment.fleetbaseDropoffPlaceId) {
      setSelectedDropoffPlace(shipment.fleetbaseDropoffPlaceId);
      setHasEditedDropoff(true);
    } else {
      setSelectedDropoffPlace(SNAPSHOT_FALLBACK_VALUE);
      setHasEditedDropoff(false);
    }
  }, [isOpen, shipment]);

  // Default order config once loaded if unset
  React.useEffect(() => {
    if (orderConfigs.length > 0 && !selectedOrderConfig) {
      const defaultCfg =
        orderConfigs.find((c) => c.key === 'transport') || orderConfigs[0];
      setSelectedOrderConfig(defaultCfg.id);
    }
  }, [orderConfigs, selectedOrderConfig]);

  // Clear incompatible service rate when rates finish loading for a changed order config
  React.useEffect(() => {
    if (!isOpen || isLoadingRates) return;
    if (
      selectedServiceRateId &&
      serviceRates.length > 0 &&
      !serviceRates.some((r) => r.id === selectedServiceRateId)
    ) {
      setSelectedServiceRateId('');
    } else if (selectedServiceRateId && serviceRates.length === 0) {
      setSelectedServiceRateId('');
    }
  }, [isOpen, isLoadingRates, serviceRates, selectedServiceRateId]);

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

  const requiresServiceRate = !isLoadingRates && serviceRates.length > 0;
  const isMissingCustomer = !selectedCustomerId;
  const isMissingRequiredRate = requiresServiceRate && !selectedServiceRateId;

  // Mutation to approve & dispatch
  const dispatchMutation = useMutation({
    mutationFn: async () => {
      if (!shipment) throw new Error(t('components.fleetbaseDispatchModal.errors.noShipment'));
      if (!selectedCustomerId) {
        throw new Error(t('components.fleetbaseDispatchModal.errors.customerRequired'));
      }
      if (requiresServiceRate && !selectedServiceRateId) {
        throw new Error(t('components.fleetbaseDispatchModal.errors.serviceRateRequired'));
      }
      return await approveAndDispatchToFleetbaseFn({
        data: {
          data: {
            companyId,
            shipmentId: shipment.id,
            orderConfigId: selectedOrderConfig,
            fleetbaseCustomerId: selectedCustomerId,
            fleetbaseCustomerName: selectedCustomerObj?.name || undefined,
            serviceType: selectedServiceType,
            serviceRateId: selectedServiceRateId || undefined,
            serviceRateName: selectedServiceRateObj?.service_name || undefined,
            serviceQuoteId: selectedQuoteObj?.id || undefined,
            quotedAmountMajor:
              effectiveAmountMajor !== null && Number.isFinite(effectiveAmountMajor)
                ? effectiveAmountMajor
                : undefined,
            quotedCurrency: effectiveCurrency || undefined,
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

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 bg-muted/30 border-b shrink-0">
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

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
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

          {/* 1. Active Fleetbase Customer Selection (Required) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                {t('components.fleetbaseDispatchModal.customerLabel')}
              </Label>
              {selectedCustomerObj && (
                <Badge
                  variant="outline"
                  className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
                >
                  {t('components.fleetbaseDispatchModal.activeCustomerBadge')}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder={t('components.fleetbaseDispatchModal.customerSearchPlaceholder')}
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  disabled={isLoadingCustomers || dispatchMutation.isPending}
                  className="h-9 ps-8 text-xs"
                />
              </div>
              <Select
                value={selectedCustomerId}
                onValueChange={setSelectedCustomerId}
                disabled={isLoadingCustomers || dispatchMutation.isPending}
              >
                <SelectTrigger className="w-full text-xs">
                  <SelectValue
                    placeholder={
                      isLoadingCustomers
                        ? t('components.fleetbaseDispatchModal.loadingCustomers')
                        : t('components.fleetbaseDispatchModal.customerPlaceholder', {
                            count: filteredCustomers.length,
                          })
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {filteredCustomers.map((cust) => (
                    <SelectItem key={cust.id} value={cust.id} className="text-xs">
                      <span className="font-medium">{cust.name}</span>
                      {(cust.business_name || cust.phone || cust.email) && (
                        <span className="text-muted-foreground ms-1.5 text-[10px]" dir="ltr">
                          • {[cust.business_name, cust.phone || cust.email].filter(Boolean).join(' • ')}
                        </span>
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!isLoadingCustomers && customers.length === 0 && (
              <div className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{t('components.fleetbaseDispatchModal.noActiveCustomers')}</span>
              </div>
            )}

            {isMissingCustomer && customers.length > 0 && (
              <p className="text-[11px] text-amber-700">
                {t('components.fleetbaseDispatchModal.customerRequiredHint')}
              </p>
            )}
          </div>

          {/* 2. Fleetbase Order Configuration Selection */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Workflow className="w-3.5 h-3.5 text-blue-500" />
              {t('components.fleetbaseDispatchModal.orderTypeLabel')}
            </Label>
            <Select
              value={selectedOrderConfig}
              onValueChange={(val) => {
                setSelectedOrderConfig(val);
                setSelectedServiceRateId('');
              }}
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

          {/* 3. Service Rate & Live Quote Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-indigo-600" />
                {t('components.fleetbaseDispatchModal.serviceRateLabel', {
                  serviceType: selectedServiceType,
                })}
              </Label>
              {isFetchingQuotes && (
                <Badge variant="outline" className="text-[10px] gap-1 text-blue-700 border-blue-200 bg-blue-50">
                  <Sparkles className="w-3 h-3 animate-pulse" />
                  {t('components.fleetbaseDispatchModal.calculatingQuotes')}
                </Badge>
              )}
            </div>

            {isLoadingRates ? (
              <div className="p-2.5 rounded border text-xs text-muted-foreground bg-muted/20">
                {t('components.fleetbaseDispatchModal.loadingServiceRates')}
              </div>
            ) : serviceRates.length === 0 ? (
              <div className="p-2.5 rounded border border-dashed text-[11px] text-muted-foreground bg-muted/20">
                {t('components.fleetbaseDispatchModal.noServiceRatesAvailable', {
                  serviceType: selectedServiceType,
                })}
              </div>
            ) : (
              <>
                <Select
                  value={selectedServiceRateId}
                  onValueChange={setSelectedServiceRateId}
                  disabled={dispatchMutation.isPending}
                >
                  <SelectTrigger className="w-full text-xs">
                    <SelectValue
                      placeholder={t('components.fleetbaseDispatchModal.serviceRatePlaceholder', {
                        count: serviceRates.length,
                      })}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {serviceRates.map((rate) => {
                      const liveQuote = quotesByRateId.get(rate.id);
                      const priceLabel = liveQuote
                        ? `${liveQuote.amount_major.toFixed(2)} ${liveQuote.currency} (${t('components.fleetbaseDispatchModal.liveQuoteTag')})`
                        : `${rate.base_fee_major.toFixed(2)} ${rate.currency} (${t('components.fleetbaseDispatchModal.baseFeeTag')})`;
                      return (
                        <SelectItem key={rate.id} value={rate.id} className="text-xs">
                          <span className="font-medium">{rate.service_name}</span>
                          <span className="text-muted-foreground ms-1.5 font-mono text-[10px]" dir="ltr">
                            • {priceLabel}
                            {rate.rate_calculation_method ? ` • ${rate.rate_calculation_method}` : ''}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>

                {isMissingRequiredRate && (
                  <p className="text-[11px] text-amber-700">
                    {t('components.fleetbaseDispatchModal.serviceRateRequiredHint')}
                  </p>
                )}

                {selectedServiceRateObj && (
                  <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 text-[11px] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-950">
                        {selectedServiceRateObj.service_name}
                      </span>
                      <span className="font-mono font-bold text-emerald-800" dir="ltr">
                        {effectiveAmountMajor !== null
                          ? `${effectiveAmountMajor.toFixed(2)} ${effectiveCurrency}`
                          : `${selectedServiceRateObj.base_fee_major.toFixed(2)} ${selectedServiceRateObj.currency}`}
                      </span>
                    </div>

                    {selectedQuoteObj && selectedQuoteObj.items.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-emerald-200/70">
                        {selectedQuoteObj.items.map((item, idx) => (
                          <span
                            key={`${item.code || 'item'}-${idx}`}
                            className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-[10px] text-emerald-900 font-mono"
                            dir="ltr"
                          >
                            {item.details || item.code || 'Fee'}: {item.amount_major.toFixed(2)}{' '}
                            {item.currency}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-emerald-800">
                      <span>
                        {selectedServiceRateObj.duration_terms ||
                          (selectedServiceRateObj.estimated_days != null &&
                          selectedServiceRateObj.estimated_days > 0
                            ? t('components.fleetbaseDispatchModal.estimatedDays', {
                                days: selectedServiceRateObj.estimated_days,
                              })
                            : selectedServiceRateObj.rate_calculation_method || '')}
                      </span>
                      <span>
                        {t('components.fleetbaseDispatchModal.deliveryFeeSyncNote')}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* 4. Pickup Origin Place Selection */}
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

          {/* 5. Destination Dropoff Place Selection (Pre-Geocoded Fleetbase Places) */}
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
                {customerPlaces.length > 0 && (
                  <>
                    <div className="px-2 py-1 mt-1 text-[10px] font-semibold uppercase tracking-wider text-blue-700 bg-blue-50/70 rounded">
                      {t('components.fleetbaseDispatchModal.customerPlacesGroup')}
                    </div>
                    {customerPlaces.map((p) => {
                      const geo = extractGeoPoint(p.location);
                      return (
                        <SelectItem key={`cust-${p.id}`} value={p.id} className="text-xs">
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
                  </>
                )}
                {otherPlaces.length > 0 && (
                  <>
                    {customerPlaces.length > 0 && (
                      <div className="px-2 py-1 mt-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted/50 rounded">
                        {t('components.fleetbaseDispatchModal.allPlacesGroup')}
                      </div>
                    )}
                    {otherPlaces.map((p) => {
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
                  </>
                )}
              </SelectContent>
            </Select>
          </div>

          {/* 6. Dispatch Options */}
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

        <DialogFooter className="p-4 bg-muted/20 border-t flex items-center justify-between sm:justify-between shrink-0">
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
              isMissingCustomer ||
              isMissingRequiredRate ||
              dispatchMutation.isPending ||
              isLoadingConfigs ||
              isLoadingCustomers ||
              isLoadingRates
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
