import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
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
  GoogleLocationMap,
  isValidLatLng,
  matchCountryByIso2,
  matchRegionByName,
  normalizeCoordinate,
  type MapLatLng,
  type MapLocationResult,
} from '@/components/maps';
import {
  getRegionTreeServerFn,
  listCountriesServerFn,
} from '@/modules/geography/api/geography.server';
import {
  CustomerAddressInputSchema,
  type CustomerAddressInput,
} from '../schemas/customer.schema';
import type { CustomerAddressDto } from '../types/customer.types';

interface AddressFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialAddress?: CustomerAddressDto | null;
  onSave: (input: CustomerAddressInput) => Promise<void>;
  isSubmitting?: boolean;
}

interface CountryOption {
  id: number;
  iso2: string;
  name: string;
}

interface RegionTreeRawNode {
  id: string | number;
  name: string;
  children?: RegionTreeRawNode[];
}

function buildDefaultValues(
  initialAddress: CustomerAddressDto | null | undefined,
  fallbackCountryId: number,
): CustomerAddressInput {
  return {
    addressTypeCode:
      (initialAddress?.addressTypeCode as CustomerAddressInput['addressTypeCode']) ||
      'SHIPPING',
    label: initialAddress?.label ?? '',
    countryId: initialAddress?.countryId ?? fallbackCountryId,
    regionId: initialAddress?.regionId ?? null,
    cityName: initialAddress?.cityName ?? '',
    district: initialAddress?.district ?? '',
    street: initialAddress?.street ?? '',
    buildingNumber: initialAddress?.buildingNumber ?? '',
    floorNumber: initialAddress?.floorNumber ?? '',
    apartmentNumber: initialAddress?.apartmentNumber ?? '',
    postalCode: initialAddress?.postalCode ?? '',
    landmark: initialAddress?.landmark ?? '',
    latitude: initialAddress?.latitude ?? null,
    longitude: initialAddress?.longitude ?? null,
    recipientName: initialAddress?.recipientName ?? '',
    recipientPhone: initialAddress?.recipientPhone ?? '',
    deliveryInstructions: initialAddress?.deliveryInstructions ?? '',
    isDefaultBilling: initialAddress?.isDefaultBilling ?? false,
    isDefaultShipping: initialAddress?.isDefaultShipping ?? false,
  };
}

export function AddressFormDialog({
  open,
  onOpenChange,
  initialAddress,
  onSave,
  isSubmitting,
}: AddressFormDialogProps) {
  const { t } = useTranslation();
  const [autoFillFromMap, setAutoFillFromMap] = useState(true);
  const [lastMapResult, setLastMapResult] = useState<MapLocationResult | null>(null);

  const wasOpenRef = useRef(false);
  const prevAddressIdRef = useRef<string | null>(null);
  const pendingRegionNameRef = useRef<string | null>(null);

  const { data: countriesData = [] } = useQuery({
    queryKey: ['geography-countries'],
    enabled: open,
    queryFn: () => listCountriesServerFn({ data: true }),
  });

  const countries = useMemo<CountryOption[]>(
    () =>
      (countriesData as Array<{ id: number; iso2: string; name: string }>).map(
        (c) => ({
          id: Number(c.id),
          iso2: String(c.iso2),
          name: String(c.name),
        }),
      ),
    [countriesData],
  );

  const form = useForm<CustomerAddressInput>({
    resolver: zodResolver(CustomerAddressInputSchema),
    defaultValues: buildDefaultValues(initialAddress, countries[0]?.id ?? 1),
  });

  // Reset only when the dialog opens or switches to a different address record
  useEffect(() => {
    const currentAddressId = initialAddress?.id ?? null;
    const justOpened = open && !wasOpenRef.current;
    const switchedRecord = open && currentAddressId !== prevAddressIdRef.current;

    if (justOpened || switchedRecord) {
      form.reset(buildDefaultValues(initialAddress, countries[0]?.id ?? 1));
      setLastMapResult(null);
      pendingRegionNameRef.current = null;
    }

    wasOpenRef.current = open;
    prevAddressIdRef.current = currentAddressId;
  }, [open, initialAddress, countries, form]);

  // Apply first available country if creating a new address before countries loaded
  useEffect(() => {
    if (!open || initialAddress || countries.length === 0) return;
    const currentCountryId = form.getValues('countryId');
    const exists = countries.some((c) => c.id === currentCountryId);
    if (!exists) {
      form.setValue('countryId', countries[0].id);
    }
  }, [open, initialAddress, countries, form]);

  const selectedCountryId = form.watch('countryId');
  const watchedLat = form.watch('latitude');
  const watchedLng = form.watch('longitude');

  const selectedCountry = useMemo(
    () => countries.find((c) => c.id === Number(selectedCountryId)),
    [countries, selectedCountryId],
  );

  const mapCoordinates = useMemo<MapLatLng | null>(() => {
    const lat = typeof watchedLat === 'number' ? watchedLat : Number(watchedLat);
    const lng = typeof watchedLng === 'number' ? watchedLng : Number(watchedLng);
    if (
      watchedLat !== null &&
      watchedLat !== undefined &&
      watchedLng !== null &&
      watchedLng !== undefined &&
      isValidLatLng(lat, lng)
    ) {
      return { lat, lng };
    }
    return null;
  }, [watchedLat, watchedLng]);

  const { data: regions = [] } = useQuery({
    queryKey: ['geography-regions', selectedCountryId],
    enabled: open && Boolean(selectedCountryId),
    queryFn: () => getRegionTreeServerFn({ data: selectedCountryId }),
  });

  const flatRegions: Array<{ id: string; name: string }> = useMemo(() => {
    const out: Array<{ id: string; name: string }> = [];
    const walk = (nodes: RegionTreeRawNode[], prefix = '') => {
      for (const n of nodes) {
        const displayName = prefix ? `${prefix} / ${n.name}` : n.name;
        out.push({ id: String(n.id), name: displayName });
        if (Array.isArray(n.children) && n.children.length > 0) {
          walk(n.children, displayName);
        }
      }
    };
    walk(regions as RegionTreeRawNode[]);
    return out;
  }, [regions]);

  // Resolve deferred region selection after a country switch loads its region tree
  useEffect(() => {
    if (!pendingRegionNameRef.current || flatRegions.length === 0) return;
    const matchedRegion = matchRegionByName(flatRegions, pendingRegionNameRef.current);
    pendingRegionNameRef.current = null;
    if (matchedRegion) {
      form.setValue('regionId', matchedRegion.id, { shouldDirty: true });
    }
  }, [flatRegions, form]);

  const applyLocationToForm = useCallback(
    (result: MapLocationResult) => {
      const addr = result.address;
      const currentCountryId = Number(form.getValues('countryId'));
      const matchedCountry = matchCountryByIso2(countries, addr.countryCode);

      if (matchedCountry && matchedCountry.id !== currentCountryId) {
        form.setValue('countryId', matchedCountry.id, { shouldDirty: true });
        form.setValue('regionId', null, { shouldDirty: true });
        pendingRegionNameRef.current = addr.regionName ?? null;
      } else if (addr.regionName) {
        const matchedRegion = matchRegionByName(flatRegions, addr.regionName);
        if (matchedRegion) {
          form.setValue('regionId', matchedRegion.id, { shouldDirty: true });
        }
      }

      if (addr.cityName) {
        form.setValue('cityName', addr.cityName, { shouldDirty: true });
      }
      if (addr.district) {
        form.setValue('district', addr.district, { shouldDirty: true });
      }
      if (addr.street) {
        form.setValue('street', addr.street, { shouldDirty: true });
      }
      if (addr.buildingNumber) {
        form.setValue('buildingNumber', addr.buildingNumber, { shouldDirty: true });
      }
      if (addr.postalCode) {
        form.setValue('postalCode', addr.postalCode, { shouldDirty: true });
      }
      if (addr.landmark) {
        form.setValue('landmark', addr.landmark, { shouldDirty: true });
      }
    },
    [countries, flatRegions, form],
  );

  const handleMapCoordsChange = useCallback(
    (coords: MapLatLng) => {
      form.setValue('latitude', normalizeCoordinate(coords.lat), {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue('longitude', normalizeCoordinate(coords.lng), {
        shouldDirty: true,
        shouldValidate: true,
      });
    },
    [form],
  );

  const handleLocationSelect = useCallback(
    (result: MapLocationResult) => {
      form.setValue('latitude', normalizeCoordinate(result.coordinates.lat), {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue('longitude', normalizeCoordinate(result.coordinates.lng), {
        shouldDirty: true,
        shouldValidate: true,
      });
      setLastMapResult(result);

      if (autoFillFromMap && result.source !== 'manual') {
        applyLocationToForm(result);
      }
    },
    [autoFillFromMap, applyLocationToForm, form],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[1060px] max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {initialAddress ? 'Edit Customer Address' : 'Add Customer Address'}
          </DialogTitle>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(async (vals) => {
            await onSave(vals);
            onOpenChange(false);
          })}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Map Picker Column */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                    <span>{t('maps.autoFillFromMap')}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">
                    {t('maps.autoFillHint')}
                  </p>
                </div>
                <Switch
                  checked={autoFillFromMap}
                  onCheckedChange={setAutoFillFromMap}
                />
              </div>

              <GoogleLocationMap
                mode="picker"
                value={mapCoordinates}
                onChange={handleMapCoordsChange}
                onLocationSelect={handleLocationSelect}
                countryCode={selectedCountry?.iso2}
                countryName={selectedCountry?.name}
                allowWorldwideToggle
                reverseGeocodeOnPick
                showToolbar
                showCoordinatesBar
                showOpenExternal
                height="380px"
              />

              {!autoFillFromMap && lastMapResult?.formattedAddress && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs">
                  <span className="truncate text-muted-foreground">
                    {lastMapResult.formattedAddress}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 shrink-0 text-xs"
                    onClick={() => applyLocationToForm(lastMapResult)}
                  >
                    {t('maps.applyToForm')}
                  </Button>
                </div>
              )}
            </div>

            {/* Structured Address Fields Column */}
            <div className="lg:col-span-7 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Address Type</Label>
                  <Select
                    value={form.watch('addressTypeCode')}
                    onValueChange={(v) =>
                      form.setValue(
                        'addressTypeCode',
                        v as CustomerAddressInput['addressTypeCode'],
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['BILLING', 'SHIPPING', 'HOME', 'WORK', 'BRANCH', 'OTHER'].map(
                        (code) => (
                          <SelectItem key={code} value={code}>
                            {code}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Label</Label>
                  <Input
                    {...form.register('label')}
                    placeholder="HQ, Warehouse, Home..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Country</Label>
                  <Select
                    value={String(selectedCountryId)}
                    onValueChange={(v) => {
                      form.setValue('countryId', Number(v));
                      form.setValue('regionId', null);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {countries.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Region / Governorate</Label>
                  <Select
                    value={form.watch('regionId') || 'NONE'}
                    onValueChange={(v) =>
                      form.setValue('regionId', v === 'NONE' ? null : v)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Optional region" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">None</SelectItem>
                      {flatRegions.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>City</Label>
                  <Input {...form.register('cityName')} placeholder="City" />
                </div>
                <div className="space-y-1">
                  <Label>District</Label>
                  <Input {...form.register('district')} placeholder="District" />
                </div>
                <div className="space-y-1">
                  <Label>Postal Code</Label>
                  <Input {...form.register('postalCode')} placeholder="Postal code" />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div className="space-y-1 col-span-2">
                  <Label>Street</Label>
                  <Input {...form.register('street')} placeholder="Street address" />
                </div>
                <div className="space-y-1">
                  <Label>Building</Label>
                  <Input {...form.register('buildingNumber')} placeholder="Bldg #" />
                </div>
                <div className="space-y-1">
                  <Label>Apt / Floor</Label>
                  <Input {...form.register('apartmentNumber')} placeholder="Floor/Apt" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Landmark</Label>
                  <Input {...form.register('landmark')} placeholder="Near landmark" />
                </div>
                <div className="space-y-1">
                  <Label>Latitude</Label>
                  <Input
                    type="number"
                    step="any"
                    {...form.register('latitude', {
                      setValueAs: (v) =>
                        v === '' || v === null || Number.isNaN(Number(v))
                          ? null
                          : Number(v),
                    })}
                    placeholder="30.0444"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Longitude</Label>
                  <Input
                    type="number"
                    step="any"
                    {...form.register('longitude', {
                      setValueAs: (v) =>
                        v === '' || v === null || Number.isNaN(Number(v))
                          ? null
                          : Number(v),
                    })}
                    placeholder="31.2357"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Recipient Name</Label>
                  <Input
                    {...form.register('recipientName')}
                    placeholder="Contact on delivery"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Recipient Phone</Label>
                  <Input {...form.register('recipientPhone')} placeholder="+20..." />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Delivery Instructions</Label>
                <Textarea {...form.register('deliveryInstructions')} rows={2} />
              </div>

              <div className="flex flex-wrap gap-6 pt-1 text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" {...form.register('isDefaultBilling')} />
                  <span>Set as Default Billing</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" {...form.register('isDefaultShipping')} />
                  <span>Set as Default Shipping</span>
                </label>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Address'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
