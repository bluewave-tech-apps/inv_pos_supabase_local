/**
 * Supplier Address Add / Edit Dialog
 * Feature: 009-supplier-management (US2: T029)
 * @module modules/suppliers/components/profile/AddressDialog
 */

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertCircle, MapPin } from 'lucide-react';
import type { SupplierAddressDTO, AddressType } from '../../types/supplier.types';

interface AddressDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    type: AddressType;
    addressLine1: string;
    addressLine2?: string | null;
    city: string;
    stateRegion?: string | null;
    postalCode?: string | null;
    countryId: number;
    isDefault: boolean;
  }) => Promise<void>;
  address?: SupplierAddressDTO | null;
  isLoading?: boolean;
}

export const AddressDialog: React.FC<AddressDialogProps> = ({
  isOpen,
  onClose,
  onSave,
  address,
  isLoading = false,
}) => {
  const [type, setType] = useState<AddressType>('DELIVERY');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [countryId, setCountryId] = useState(1);
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (address) {
      setType(address.type);
      setAddressLine1(address.addressLine1);
      setAddressLine2(address.addressLine2 || '');
      setCity(address.city);
      setStateRegion(address.stateRegion || '');
      setPostalCode(address.postalCode || '');
      setCountryId(address.countryId);
      setIsDefault(address.isDefault);
    } else {
      setType('DELIVERY');
      setAddressLine1('');
      setAddressLine2('');
      setCity('');
      setStateRegion('');
      setPostalCode('');
      setCountryId(1);
      setIsDefault(false);
    }
    setError(null);
  }, [address, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressLine1.trim() || !city.trim()) {
      setError('Address Line 1 and City are required.');
      return;
    }

    try {
      await onSave({
        id: address?.id,
        type,
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim() || null,
        city: city.trim(),
        stateRegion: stateRegion.trim() || null,
        postalCode: postalCode.trim() || null,
        countryId,
        isDefault,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save address');
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            <DialogTitle>{address ? 'Edit Location Address' : 'Add New Location Address'}</DialogTitle>
          </div>
        </DialogHeader>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-md bg-rose-50 text-rose-700 text-xs border border-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Address Category Type <span className="text-destructive">*</span>
            </label>
            <select
              className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
              value={type}
              onChange={(e) => setType(e.target.value as AddressType)}
            >
              <option value="HEAD_OFFICE">Head Office / Corporate HQ</option>
              <option value="BILLING">Billing & Accounts</option>
              <option value="DELIVERY">Warehouse Dispatch & Delivery Dock</option>
              <option value="RETURN">RMA & Returns Processing Center</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Street Address Line 1 <span className="text-destructive">*</span>
            </label>
            <Input
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              placeholder="e.g. 128 El Nile Corniche, Floor 4"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Address Line 2 (Building, Suite, Landmark)
            </label>
            <Input
              value={addressLine2}
              onChange={(e) => setAddressLine2(e.target.value)}
              placeholder="e.g. Building B, Office 402"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                City / Municipality <span className="text-destructive">*</span>
              </label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Cairo"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                State / Governorate
              </label>
              <Input
                value={stateRegion}
                onChange={(e) => setStateRegion(e.target.value)}
                placeholder="e.g. Cairo"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Postal / ZIP Code
              </label>
              <Input
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="e.g. 11511"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 p-2 rounded-md bg-muted/40 border">
            <input
              type="checkbox"
              id="isDefaultAddress"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
            />
            <label htmlFor="isDefaultAddress" className="text-xs font-medium text-foreground cursor-pointer">
              Set as Default Address for this category ({type})
            </label>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || !addressLine1.trim() || !city.trim()}>
              {isLoading ? 'Saving...' : 'Save Address'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

