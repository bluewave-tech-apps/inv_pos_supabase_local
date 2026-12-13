/**
 * Create Shipment Dialog Component
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/shipments/CreateShipmentModal
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MapPin, Search, Truck, UserCheck, Workflow, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { createShipmentFn } from '../../api/shipment-management.server';
import {
  getFleetbasePlacesFn,
  getFleetbaseCustomersFn,
  getFleetbaseOrderConfigsFn,
  getFleetbaseServiceRatesFn,
} from '../../api/fleetbase-integration.server';
import {
  extractGeoPoint,
  partitionCustomerPlaces,
} from '../../utils/fleetbase-status';
import type { ShipmentType } from '../../types/fulfillment.types';

export interface DefaultShippingAddressInput {
  recipientName?: string;
  recipientPhone?: string;
  country?: string;
  region?: string | null;
  city?: string;
  district?: string | null;
  street?: string;
  building?: string | null;
  floor?: string | null;
  apartment?: string | null;
  postalCode?: string | null;
}

export interface CreatedShipmentSummary {
  id: string;
  shipmentNumber: string;
  status: string;
  shipmentType: string;
  pickupVerificationCode: string | null;
}

interface CreateShipmentModalProps {
  isOpen: boolean;
  fulfillmentId: string;
  fulfillmentNumber: string;
  companyId?: string;
  defaultAddress?: DefaultShippingAddressInput | null;
  onClose: () => void;
  onCreated?: (shipment: CreatedShipmentSummary) => void;
}

const NO_SELECTION_VALUE = '__none__';

export const CreateShipmentModal: React.FC<CreateShipmentModalProps> = ({
  isOpen,
  fulfillmentId,
  fulfillmentNumber,
  companyId = '1',
  defaultAddress,
  onClose,
  onCreated,
}) => {
  const { t } = useTranslation('fulfillment');
  const queryClient = useQueryClient();

  const [shipmentType, setShipmentType] = useState<ShipmentType>('COMPANY_DELIVERY');
  const [carrierCode, setCarrierCode] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [notes, setNotes] = useState('');

  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [street, setStreet] = useState('');
  const [building, setBuilding] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [fleetbaseDropoffPlaceId, setFleetbaseDropoffPlaceId] = useState<string>('');
  const [placeSearch, setPlaceSearch] = useState('');
  const [fleetbaseCustomerId, setFleetbaseCustomerId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [fleetbaseOrderConfigId, setFleetbaseOrderConfigId] = useState<string>('');
  const [fleetbaseServiceRateId, setFleetbaseServiceRateId] = useState<string>('');

  const { data: fleetbasePlaces = [], isLoading: isLoadingPlaces } = useQuery({
    queryKey: ['fleetbase-places'],
    queryFn: () => getFleetbasePlacesFn(),
    enabled: isOpen,
  });

  const { data: fleetbaseCustomers = [], isLoading: isLoadingCustomers } = useQuery({
    queryKey: ['fleetbase-customers'],
    queryFn: () => getFleetbaseCustomersFn(),
    enabled: isOpen && shipmentType !== 'CUSTOMER_PICKUP',
  });

  const { data: orderConfigs = [], isLoading: isLoadingConfigs } = useQuery({
    queryKey: ['fleetbase-order-configs'],
    queryFn: () => getFleetbaseOrderConfigsFn(),
    enabled: isOpen && shipmentType !== 'CUSTOMER_PICKUP',
  });

  const selectedOrderConfigObj = useMemo(
    () => orderConfigs.find((c) => c.id === fleetbaseOrderConfigId) || null,
    [orderConfigs, fleetbaseOrderConfigId]
  );

  const selectedServiceType = selectedOrderConfigObj?.key || undefined;

  const { data: serviceRates = [], isLoading: isLoadingRates } = useQuery({
    queryKey: ['fleetbase-service-rates', selectedServiceType || '', fleetbaseOrderConfigId || ''],
    queryFn: () =>
      getFleetbaseServiceRatesFn({
        data: {
          serviceType: selectedServiceType,
          orderConfigId: fleetbaseOrderConfigId || undefined,
        },
      }),
    enabled: isOpen && shipmentType !== 'CUSTOMER_PICKUP' && Boolean(fleetbaseOrderConfigId),
  });

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return fleetbaseCustomers;
    return fleetbaseCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.business_name || '').toLowerCase().includes(q) ||
        (c.title || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
    );
  }, [fleetbaseCustomers, customerSearch]);

  const selectedCustomerObj = useMemo(
    () => fleetbaseCustomers.find((c) => c.id === fleetbaseCustomerId) || null,
    [fleetbaseCustomers, fleetbaseCustomerId]
  );

  const selectedServiceRateObj = useMemo(
    () => serviceRates.find((r) => r.id === fleetbaseServiceRateId) || null,
    [serviceRates, fleetbaseServiceRateId]
  );

  const filteredPlaces = useMemo(() => {
    const q = placeSearch.trim().toLowerCase();
    if (!q) return fleetbasePlaces;
    return fleetbasePlaces.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q) ||
        (p.city || '').toLowerCase().includes(q) ||
        (p.street1 || '').toLowerCase().includes(q)
    );
  }, [fleetbasePlaces, placeSearch]);

  const { customerPlaces, otherPlaces } = useMemo(() => {
    const q = placeSearch.trim().toLowerCase();
    const { customerPlaces: rawCustPlaces, otherPlaces: rawOther } = partitionCustomerPlaces(
      selectedCustomerObj,
      filteredPlaces
    );
    const matchedCustPlaces = !q
      ? rawCustPlaces
      : rawCustPlaces.filter(
          (p) =>
            (p.name || '').toLowerCase().includes(q) ||
            (p.address || '').toLowerCase().includes(q) ||
            (p.city || '').toLowerCase().includes(q) ||
            (p.street1 || '').toLowerCase().includes(q)
        );
    return { customerPlaces: matchedCustPlaces, otherPlaces: rawOther };
  }, [selectedCustomerObj, filteredPlaces, placeSearch]);

  useEffect(() => {
    if (!isOpen) return;
    setShipmentType('COMPANY_DELIVERY');
    setCarrierCode('');
    setDeliveryFee('0');
    setNotes('');
    setRecipientName(defaultAddress?.recipientName || '');
    setRecipientPhone(defaultAddress?.recipientPhone || '');
    setCountry(defaultAddress?.country || 'EG');
    setCity(defaultAddress?.city || '');
    setDistrict(defaultAddress?.district || '');
    setStreet(defaultAddress?.street || '');
    setBuilding(defaultAddress?.building || '');
    setPostalCode(defaultAddress?.postalCode || '');
    setDeliveryInstructions('');
    setLatitude(null);
    setLongitude(null);
    setFleetbaseDropoffPlaceId('');
    setPlaceSearch('');
    setFleetbaseCustomerId('');
    setCustomerSearch('');
    setFleetbaseOrderConfigId('');
    setFleetbaseServiceRateId('');
  }, [isOpen, fulfillmentId, defaultAddress]);

  const handleSelectOrderConfig = (configId: string) => {
    if (!configId || configId === NO_SELECTION_VALUE) {
      setFleetbaseOrderConfigId('');
      setFleetbaseServiceRateId('');
      return;
    }
    setFleetbaseOrderConfigId(configId);
    setFleetbaseServiceRateId('');
  };

  const handleSelectServiceRate = (rateId: string) => {
    if (!rateId || rateId === NO_SELECTION_VALUE) {
      setFleetbaseServiceRateId('');
      return;
    }
    setFleetbaseServiceRateId(rateId);
    const rate = serviceRates.find((r) => r.id === rateId);
    if (rate && Number.isFinite(rate.base_fee_major)) {
      setDeliveryFee(rate.base_fee_major.toFixed(2));
    }
  };

  const handleSelectFleetbasePlace = (placeId: string) => {
    if (!placeId) return;
    const place =
      customerPlaces.find((p) => p.id === placeId) ||
      fleetbasePlaces.find((p) => p.id === placeId);
    if (!place) return;

    const geo = extractGeoPoint(place.location);
    setFleetbaseDropoffPlaceId(place.id);
    setLatitude(geo?.latitude ?? null);
    setLongitude(geo?.longitude ?? null);
    setCountry(place.country || 'EG');
    setCity(place.city || place.province || 'Suez');
    setDistrict(place.district || place.province || place.neighborhood || '');
    setStreet(place.street1 || place.address || place.name || '');
    setBuilding(place.building || '');
    setPostalCode(place.postal_code || '');
    if (!recipientPhone.trim() && place.phone) {
      setRecipientPhone(place.phone);
    }
  };

  const handleClearFleetbasePlace = () => {
    setFleetbaseDropoffPlaceId('');
    setLatitude(null);
    setLongitude(null);
  };

  const createShipmentMutation = useMutation({
    mutationFn: async () => {
      return await createShipmentFn({
        data: {
          data: {
            companyId,
            fulfillmentId,
            shipmentType,
            carrierCode: carrierCode.trim() || undefined,
            deliveryFee: Math.max(0, Number(deliveryFee) || 0),
            fleetbaseDropoffPlaceId: fleetbaseDropoffPlaceId || undefined,
            fleetbaseCustomerId: fleetbaseCustomerId || undefined,
            fleetbaseCustomerName: selectedCustomerObj?.name || undefined,
            fleetbaseOrderConfigId: fleetbaseOrderConfigId || undefined,
            fleetbaseServiceType: selectedServiceType || undefined,
            fleetbaseServiceRateId: fleetbaseServiceRateId || undefined,
            fleetbaseServiceRateName: selectedServiceRateObj?.service_name || undefined,
            fleetbaseServiceRateFeeMajor: selectedServiceRateObj
              ? selectedServiceRateObj.base_fee_major
              : undefined,
            fleetbaseServiceRateCurrency: selectedServiceRateObj?.currency || undefined,
            notes: notes.trim() || undefined,
            addressSnapshot: {
              recipientName: recipientName.trim(),
              recipientPhone: recipientPhone.trim(),
              country: country.trim(),
              region: defaultAddress?.region ?? null,
              city: city.trim(),
              district: district.trim() || null,
              street: street.trim(),
              building: building.trim() || null,
              floor: defaultAddress?.floor ?? null,
              apartment: defaultAddress?.apartment ?? null,
              postalCode: postalCode.trim() || null,
              latitude,
              longitude,
              deliveryInstructions: deliveryInstructions.trim() || null,
            },
          },
        },
      });
    },
    onSuccess: (created) => {
      if (created.pickupVerificationCode) {
        toast.success(
          t('components.createShipmentModal.toasts.createdWithCode', {
            shipmentNumber: created.shipmentNumber,
            code: created.pickupVerificationCode,
          })
        );
      } else {
        toast.success(
          t('components.createShipmentModal.toasts.created', {
            shipmentNumber: created.shipmentNumber,
          })
        );
      }
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['shipments-dispatch'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
      onCreated?.(created);
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error
          ? err.message
          : t('components.createShipmentModal.toasts.createError')
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientName.trim()) {
      toast.error(t('components.createShipmentModal.validation.recipientRequired'));
      return;
    }
    if (recipientPhone.trim().length < 6) {
      toast.error(t('components.createShipmentModal.validation.phoneMinLength'));
      return;
    }
    if (country.trim().length < 2) {
      toast.error(t('components.createShipmentModal.validation.countryMinLength'));
      return;
    }
    if (!city.trim()) {
      toast.error(t('components.createShipmentModal.validation.cityRequired'));
      return;
    }
    if (!street.trim()) {
      toast.error(t('components.createShipmentModal.validation.streetRequired'));
      return;
    }
    createShipmentMutation.mutate();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-primary" />
            {t('components.createShipmentModal.title', { fulfillmentNumber })}
          </DialogTitle>
          <DialogDescription>
            {t('components.createShipmentModal.description')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="shipment-type" className="text-xs">
                {t('components.createShipmentModal.shipmentType')}
              </Label>
              <Select
                value={shipmentType}
                onValueChange={(v) => setShipmentType(v as ShipmentType)}
              >
                <SelectTrigger id="shipment-type" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COMPANY_DELIVERY">{t('shipmentTypes.COMPANY_DELIVERY')}</SelectItem>
                  <SelectItem value="COURIER_DELIVERY">{t('shipmentTypes.COURIER_DELIVERY')}</SelectItem>
                  <SelectItem value="CUSTOMER_PICKUP">{t('shipmentTypes.CUSTOMER_PICKUP')}</SelectItem>
                  <SelectItem value="INTERNAL_TRANSFER_DELIVERY">{t('shipmentTypes.INTERNAL_TRANSFER_DELIVERY')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="carrier-code" className="text-xs">
                {t('components.createShipmentModal.carrierCode')}
              </Label>
              <Input
                id="carrier-code"
                className="h-9 text-xs"
                placeholder={t('components.createShipmentModal.carrierPlaceholder')}
                value={carrierCode}
                onChange={(e) => setCarrierCode(e.target.value)}
                dir="ltr"
              />
            </div>

            <div>
              <Label htmlFor="delivery-fee" className="text-xs">
                {t('components.createShipmentModal.deliveryFee')}
              </Label>
              <Input
                id="delivery-fee"
                type="number"
                step="0.01"
                min="0"
                className="h-9 text-xs font-mono"
                value={deliveryFee}
                onChange={(e) => setDeliveryFee(e.target.value)}
              />
            </div>
          </div>

          {shipmentType !== 'CUSTOMER_PICKUP' && (
            <div className="rounded-lg border bg-blue-50/30 border-blue-200/70 p-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                  {t('components.createShipmentModal.fleetbaseCustomerSectionTitle')}
                </Label>
                {selectedCustomerObj && (
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200"
                    >
                      {t('components.createShipmentModal.activeBadge')} • {selectedCustomerObj.name}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                      onClick={() => setFleetbaseCustomerId('')}
                      title={t('components.createShipmentModal.clearCustomerTooltip')}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Search className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder={t('components.createShipmentModal.customerSearchPlaceholder')}
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="h-9 ps-8 text-xs"
                  />
                </div>
                <Select
                  value={fleetbaseCustomerId || NO_SELECTION_VALUE}
                  onValueChange={(val) =>
                    setFleetbaseCustomerId(val === NO_SELECTION_VALUE ? '' : val)
                  }
                  disabled={isLoadingCustomers}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue
                      placeholder={
                        isLoadingCustomers
                          ? t('components.createShipmentModal.loadingCustomers')
                          : t('components.createShipmentModal.chooseCustomer', {
                              count: filteredCustomers.length,
                            })
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_SELECTION_VALUE} className="text-xs text-muted-foreground">
                      {t('components.createShipmentModal.noCustomerSelected')}
                    </SelectItem>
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium flex items-center gap-1 text-muted-foreground">
                    <Workflow className="h-3 w-3 text-blue-600" />
                    {t('components.createShipmentModal.serviceTypeLabel')}
                  </Label>
                  <Select
                    value={fleetbaseOrderConfigId || NO_SELECTION_VALUE}
                    onValueChange={handleSelectOrderConfig}
                    disabled={isLoadingConfigs}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue
                        placeholder={
                          isLoadingConfigs
                            ? t('components.createShipmentModal.loadingOrderConfigs')
                            : t('components.createShipmentModal.serviceTypePlaceholder')
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_SELECTION_VALUE} className="text-xs text-muted-foreground">
                        {t('components.createShipmentModal.noOrderConfigSelected')}
                      </SelectItem>
                      {orderConfigs.map((cfg) => (
                        <SelectItem key={cfg.id} value={cfg.id} className="text-xs">
                          <span className="font-medium">{cfg.name}</span>
                          <span className="text-muted-foreground ms-1.5 font-mono text-[10px]" dir="ltr">
                            ({cfg.key})
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] font-medium flex items-center gap-1 text-muted-foreground">
                    <Tag className="h-3 w-3 text-emerald-600" />
                    {t('components.createShipmentModal.serviceRateLabel')}
                  </Label>
                  <Select
                    value={fleetbaseServiceRateId || NO_SELECTION_VALUE}
                    onValueChange={handleSelectServiceRate}
                    disabled={!fleetbaseOrderConfigId || isLoadingRates}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue
                        placeholder={
                          !fleetbaseOrderConfigId
                            ? t('components.createShipmentModal.selectServiceTypeFirst')
                            : isLoadingRates
                              ? t('components.createShipmentModal.loadingServiceRates')
                              : serviceRates.length === 0
                                ? t('components.createShipmentModal.noServiceRatesForType')
                                : t('components.createShipmentModal.chooseServiceRate', {
                                    count: serviceRates.length,
                                  })
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_SELECTION_VALUE} className="text-xs text-muted-foreground">
                        {t('components.createShipmentModal.noServiceRateSelected')}
                      </SelectItem>
                      {serviceRates.map((rate) => (
                        <SelectItem key={rate.id} value={rate.id} className="text-xs">
                          <span className="font-medium">{rate.service_name}</span>
                          <span className="text-muted-foreground ms-1.5 font-mono text-[10px]" dir="ltr">
                            • {rate.base_fee_major.toFixed(2)} {rate.currency}
                            {rate.rate_calculation_method ? ` (${rate.rate_calculation_method})` : ''}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {selectedServiceRateObj && (
                <div className="text-[11px] rounded bg-white/80 border border-blue-100 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                  <span>
                    <strong className="text-foreground">{selectedServiceRateObj.service_name}</strong>
                    {selectedServiceRateObj.duration_terms
                      ? ` • ${selectedServiceRateObj.duration_terms}`
                      : ''}
                    {selectedServiceRateObj.estimated_days != null && selectedServiceRateObj.estimated_days > 0
                      ? ` • ${t('components.createShipmentModal.estimatedDays', {
                          days: selectedServiceRateObj.estimated_days,
                        })}`
                      : ''}
                  </span>
                  <span className="font-mono font-semibold text-emerald-700" dir="ltr">
                    {selectedServiceRateObj.base_fee_major.toFixed(2)} {selectedServiceRateObj.currency}
                  </span>
                </div>
              )}
            </div>
          )}

          {shipmentType !== 'CUSTOMER_PICKUP' && (
            <div className="rounded-lg border bg-muted/25 p-3 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-blue-600" />
                  {t('components.createShipmentModal.fleetbasePlaceTitle')}
                </Label>
                {fleetbaseDropoffPlaceId && (
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 font-mono"
                      dir="ltr"
                    >
                      {t('components.createShipmentModal.linkedBadge', {
                        id: fleetbaseDropoffPlaceId,
                      })}
                      {latitude != null && longitude != null
                        ? ` • ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
                        : ''}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                      onClick={handleClearFleetbasePlace}
                      title={t('components.createShipmentModal.clearPlaceTooltip')}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Search className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder={t('components.createShipmentModal.placeSearchPlaceholder')}
                    value={placeSearch}
                    onChange={(e) => setPlaceSearch(e.target.value)}
                    className="h-9 ps-8 text-xs"
                  />
                </div>
                <Select
                  value={fleetbaseDropoffPlaceId}
                  onValueChange={handleSelectFleetbasePlace}
                  disabled={isLoadingPlaces}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue
                      placeholder={
                        isLoadingPlaces
                          ? t('components.createShipmentModal.loadingPlaces')
                          : t('components.createShipmentModal.choosePlaces', {
                              count: filteredPlaces.length,
                            })
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {customerPlaces.length > 0 && (
                      <>
                        <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-blue-700 bg-blue-50/70 rounded">
                          {t('components.createShipmentModal.customerPlacesGroup')}
                        </div>
                        {customerPlaces.map((place) => {
                          const geo = extractGeoPoint(place.location);
                          return (
                            <SelectItem key={`cust-${place.id}`} value={place.id} className="text-xs">
                              <span className="font-medium">
                                {place.name || place.address || place.id}
                              </span>
                              <span className="text-muted-foreground ms-1.5 text-[10px]" dir="ltr">
                                • {place.city || place.province || 'EG'}
                                {geo
                                  ? ` (${geo.latitude.toFixed(4)}, ${geo.longitude.toFixed(4)})`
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
                            {t('components.createShipmentModal.allPlacesGroup')}
                          </div>
                        )}
                        {otherPlaces.map((place) => {
                          const geo = extractGeoPoint(place.location);
                          return (
                            <SelectItem key={place.id} value={place.id} className="text-xs">
                              <span className="font-medium">
                                {place.name || place.address || place.id}
                              </span>
                              <span className="text-muted-foreground ms-1.5 text-[10px]" dir="ltr">
                                • {place.city || place.province || 'EG'}
                                {geo
                                  ? ` (${geo.latitude.toFixed(4)}, ${geo.longitude.toFixed(4)})`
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
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <Label htmlFor="recipient-name" className="text-xs">
                {t('components.createShipmentModal.recipientName')}
              </Label>
              <Input
                id="recipient-name"
                className="h-9 text-xs"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="recipient-phone" className="text-xs">
                {t('components.createShipmentModal.recipientPhone')}
              </Label>
              <Input
                id="recipient-phone"
                className="h-9 text-xs font-mono"
                dir="ltr"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ship-country" className="text-xs">
                {t('components.createShipmentModal.country')}
              </Label>
              <Input
                id="ship-country"
                className="h-9 text-xs"
                placeholder={t('components.createShipmentModal.countryPlaceholder')}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ship-city" className="text-xs">
                {t('components.createShipmentModal.city')}
              </Label>
              <Input
                id="ship-city"
                className="h-9 text-xs"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ship-district" className="text-xs">
                {t('components.createShipmentModal.district')}
              </Label>
              <Input
                id="ship-district"
                className="h-9 text-xs"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="ship-street" className="text-xs">
                {t('components.createShipmentModal.street')}
              </Label>
              <Input
                id="ship-street"
                className="h-9 text-xs"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ship-building" className="text-xs">
                {t('components.createShipmentModal.building')}
              </Label>
              <Input
                id="ship-building"
                className="h-9 text-xs"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="ship-postal" className="text-xs">
                {t('components.createShipmentModal.postalCode')}
              </Label>
              <Input
                id="ship-postal"
                className="h-9 text-xs font-mono"
                dir="ltr"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="ship-instructions" className="text-xs">
              {t('components.createShipmentModal.deliveryInstructions')}
            </Label>
            <Input
              id="ship-instructions"
              className="h-9 text-xs"
              placeholder={t('components.createShipmentModal.instructionsPlaceholder')}
              value={deliveryInstructions}
              onChange={(e) => setDeliveryInstructions(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="ship-notes" className="text-xs">
              {t('components.createShipmentModal.internalNotes')}
            </Label>
            <Textarea
              id="ship-notes"
              rows={2}
              className="text-xs"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={createShipmentMutation.isPending}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={createShipmentMutation.isPending}>
              {createShipmentMutation.isPending
                ? t('components.createShipmentModal.submitting')
                : t('components.createShipmentModal.submitBtn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
