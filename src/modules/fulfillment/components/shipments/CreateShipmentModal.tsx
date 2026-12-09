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
import { MapPin, Search, Truck, X } from 'lucide-react';
import { toast } from 'sonner';
import { createShipmentFn } from '../../api/shipment-management.server';
import { getFleetbasePlacesFn } from '../../api/fleetbase-integration.server';
import { extractGeoPoint } from '../../utils/fleetbase-status';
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

  const { data: fleetbasePlaces = [], isLoading: isLoadingPlaces } = useQuery({
    queryKey: ['fleetbase-places'],
    queryFn: () => getFleetbasePlacesFn(),
    enabled: isOpen,
  });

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
  }, [isOpen, fulfillmentId, defaultAddress]);

  const handleSelectFleetbasePlace = (placeId: string) => {
    if (!placeId) return;
    const place = fleetbasePlaces.find((p) => p.id === placeId);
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
                    {filteredPlaces.map((place) => {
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
