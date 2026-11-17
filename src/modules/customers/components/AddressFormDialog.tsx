import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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

export function AddressFormDialog({
  open,
  onOpenChange,
  initialAddress,
  onSave,
  isSubmitting,
}: AddressFormDialogProps) {
  const { data: countries = [] } = useQuery({
    queryKey: ['geography-countries'],
    enabled: open,
    queryFn: () => listCountriesServerFn({ data: true }),
  });

  const form = useForm<CustomerAddressInput>({
    resolver: zodResolver(CustomerAddressInputSchema),
    defaultValues: {
      addressTypeCode: (initialAddress?.addressTypeCode as any) || 'SHIPPING',
      label: initialAddress?.label ?? '',
      countryId: initialAddress?.countryId ?? countries[0]?.id ?? 1,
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
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        addressTypeCode: (initialAddress?.addressTypeCode as any) || 'SHIPPING',
        label: initialAddress?.label ?? '',
        countryId: initialAddress?.countryId ?? countries[0]?.id ?? 1,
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
      });
    }
  }, [open, initialAddress, countries, form]);

  const selectedCountryId = form.watch('countryId');

  const { data: regions = [] } = useQuery({
    queryKey: ['geography-regions', selectedCountryId],
    enabled: open && Boolean(selectedCountryId),
    queryFn: () => getRegionTreeServerFn({ data: selectedCountryId }),
  });

  const flatRegions: Array<{ id: string; name: string }> = React.useMemo(() => {
    const out: Array<{ id: string; name: string }> = [];
    const walk = (nodes: any[], prefix = '') => {
      for (const n of nodes) {
        out.push({ id: String(n.id), name: prefix ? `${prefix} / ${n.name}` : n.name });
        if (Array.isArray(n.children) && n.children.length > 0) {
          walk(n.children, prefix ? `${prefix} / ${n.name}` : n.name);
        }
      }
    };
    walk(regions as any[]);
    return out;
  }, [regions]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[660px] max-h-[85vh] overflow-y-auto">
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
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Address Type</Label>
              <Select
                value={form.watch('addressTypeCode')}
                onValueChange={(v) => form.setValue('addressTypeCode', v as any)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['BILLING', 'SHIPPING', 'HOME', 'WORK', 'BRANCH', 'OTHER'].map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Label</Label>
              <Input {...form.register('label')} placeholder="HQ, Warehouse, Home..." />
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
                  {(countries as any[]).map((c) => (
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
                onValueChange={(v) => form.setValue('regionId', v === 'NONE' ? null : v)}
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
                {...form.register('latitude', { setValueAs: (v) => (v === '' ? null : Number(v)) })}
                placeholder="30.0444"
              />
            </div>
            <div className="space-y-1">
              <Label>Longitude</Label>
              <Input
                type="number"
                step="any"
                {...form.register('longitude', { setValueAs: (v) => (v === '' ? null : Number(v)) })}
                placeholder="31.2357"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Recipient Name</Label>
              <Input {...form.register('recipientName')} placeholder="Contact on delivery" />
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

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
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
