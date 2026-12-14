/**
 * Supplier Address Add / Edit Dialog
 * Feature: 009-supplier-management (US2: T029)
 * @module modules/suppliers/components/profile/AddressDialog
 */

import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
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
import { listCountriesServerFn } from '../../api/supplier-addresses.api';
import type {
  SupplierAddressDTO,
  AddressType,
  CountryOptionDTO,
} from '../../types/supplier.types';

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
  const { t } = useTranslation('suppliers');
  const [type, setType] = useState<AddressType>('DELIVERY');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [countryId, setCountryId] = useState<number>(0);
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: countries = [], isLoading: isLoadingCountries } = useQuery<CountryOptionDTO[]>({
    queryKey: ['supplier-countries-list'],
    queryFn: () => listCountriesServerFn(),
    enabled: isOpen,
    staleTime: 5 * 60_000,
  });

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
      setCountryId(countries[0]?.id ?? 0);
      setIsDefault(false);
    }
    setError(null);
  }, [address, isOpen, countries]);

  useEffect(() => {
    if (!address && isOpen && countryId === 0 && countries.length > 0) {
      setCountryId(countries[0].id);
    }
  }, [address, isOpen, countryId, countries]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressLine1.trim() || !city.trim() || !countryId || countryId <= 0) {
      setError(t('addresses.requiredError'));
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
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message ? err.message : t('addresses.saveFailedError')
      );
    }
  };

  const resolvedTypeLabel = t(`enums.addressType.${type}`, { defaultValue: type });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isLoading && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-primary" />
            <DialogTitle>
              {address ? t('addresses.editTitle') : t('addresses.createTitle')}
            </DialogTitle>
          </div>
        </DialogHeader>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-md bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-xs border border-rose-200 dark:border-rose-900">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('addresses.typeLabel')} <span className="text-destructive">*</span>
              </label>
              <select
                className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                value={type}
                onChange={(e) => setType(e.target.value as AddressType)}
              >
                <option value="HEAD_OFFICE">{t('enums.addressType.HEAD_OFFICE')}</option>
                <option value="BILLING">{t('enums.addressType.BILLING')}</option>
                <option value="DELIVERY">{t('enums.addressType.DELIVERY')}</option>
                <option value="RETURN">{t('enums.addressType.RETURN')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('addresses.countryLabel')} <span className="text-destructive">*</span>
              </label>
              <select
                className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                value={countryId || ''}
                onChange={(e) => setCountryId(parseInt(e.target.value, 10) || 0)}
                disabled={isLoadingCountries}
                required
              >
                <option value="" disabled>
                  {isLoadingCountries
                    ? t('addresses.loadingCountries')
                    : t('addresses.countryPlaceholder')}
                </option>
                {countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.iso2})
                  </option>
                ))}
                {address?.countryId &&
                  !countries.some((c) => c.id === address.countryId) && (
                    <option value={address.countryId}>
                      {address.countryName || `#${address.countryId}`}
                    </option>
                  )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('addresses.line1Label')} <span className="text-destructive">*</span>
            </label>
            <Input
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              placeholder={t('addresses.line1Placeholder')}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('addresses.line2Label')}
            </label>
            <Input
              value={addressLine2}
              onChange={(e) => setAddressLine2(e.target.value)}
              placeholder={t('addresses.line2Placeholder')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('addresses.cityLabel')} <span className="text-destructive">*</span>
              </label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t('addresses.cityPlaceholder')}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('addresses.stateLabel')}
              </label>
              <Input
                value={stateRegion}
                onChange={(e) => setStateRegion(e.target.value)}
                placeholder={t('addresses.statePlaceholder')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                {t('addresses.postalLabel')}
              </label>
              <Input
                dir="ltr"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder={t('addresses.postalPlaceholder')}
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
              {t('addresses.setDefaultCheckbox', { type: resolvedTypeLabel })}
            </label>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !addressLine1.trim() || !city.trim() || countryId <= 0}
            >
              {isLoading ? t('common.saving') : t('addresses.saveAddress')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

