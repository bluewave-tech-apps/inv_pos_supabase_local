/**
 * POS Delivery Options Selection Modal
 * Feature: 020-fulfillment-shipment-management
 * Task: T049
 * @module modules/pos/components/checkout/PosDeliveryOptionsModal
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  ShoppingBag,
  Store,
  Truck,
  Package,
  MapPin,
  Clock,
  PlusCircle,
  AlertCircle,
} from 'lucide-react';
import type { POSDeliveryMethod, POSDeliveryDetails } from '../../schemas/pos-delivery.schema';

interface CustomerAddressOption {
  id: string;
  street: string;
  city: string;
  country: string;
  isDefault?: boolean;
}

interface PosDeliveryOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (details: POSDeliveryDetails) => void;
  customerAddresses?: CustomerAddressOption[];
  customerName?: string;
  customerPhone?: string;
  currentDetails?: POSDeliveryDetails;
}

export const PosDeliveryOptionsModal: React.FC<PosDeliveryOptionsModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  customerAddresses = [],
  customerName = '',
  customerPhone = '',
  currentDetails,
}) => {
  const { t } = useTranslation('pos');
  const [deliveryMethod, setDeliveryMethod] = useState<POSDeliveryMethod>(
    currentDetails?.deliveryMethod || 'IMMEDIATE_SALE'
  );
  const [deliveryFee, setDeliveryFee] = useState<number>(currentDetails?.deliveryFee || 0);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    currentDetails?.destinationAddressId ||
      customerAddresses.find((a) => a.isDefault)?.id ||
      customerAddresses[0]?.id ||
      ''
  );
  const [useInlineAddress, setUseInlineAddress] = useState(
    customerAddresses.length === 0 || !!currentDetails?.inlineAddress
  );

  // Inline address fields
  const [recipientName, setRecipientName] = useState(
    currentDetails?.inlineAddress?.recipientName || customerName || ''
  );
  const [recipientPhone, setRecipientPhone] = useState(
    currentDetails?.inlineAddress?.recipientPhone || customerPhone || ''
  );
  const [city, setCity] = useState(currentDetails?.inlineAddress?.city || 'Riyadh');
  const [street, setStreet] = useState(currentDetails?.inlineAddress?.street || '');
  const [building, setBuilding] = useState(currentDetails?.inlineAddress?.building || '');
  const [deliveryInstructions, setDeliveryInstructions] = useState(
    currentDetails?.deliveryInstructions || ''
  );
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSave = () => {
    setError(null);

    if (deliveryMethod === 'IMMEDIATE_SALE') {
      onConfirm({
        deliveryMethod: 'IMMEDIATE_SALE',
        deliveryFee: 0,
      });
      onClose();
      return;
    }

    if (deliveryMethod === 'CUSTOMER_PICKUP') {
      if (!recipientName.trim() || !recipientPhone.trim()) {
        setError(t('checkout.deliveryOptions.errors.pickupContactRequired'));
        return;
      }
      onConfirm({
        deliveryMethod: 'CUSTOMER_PICKUP',
        deliveryFee: Number(deliveryFee) || 0,
        recipientName: recipientName.trim(),
        recipientPhone: recipientPhone.trim(),
        deliveryInstructions: deliveryInstructions.trim() || undefined,
      });
      onClose();
      return;
    }

    // Delivery methods: Store Delivery, Company Delivery, External Courier, Prepare Later
    if (useInlineAddress) {
      if (!recipientName.trim() || !recipientPhone.trim() || !street.trim() || !city.trim()) {
        setError(t('checkout.deliveryOptions.errors.addressFieldsRequired'));
        return;
      }
      onConfirm({
        deliveryMethod,
        deliveryFee: Number(deliveryFee) || 0,
        inlineAddress: {
          recipientName: recipientName.trim(),
          recipientPhone: recipientPhone.trim(),
          country: 'SA',
          city: city.trim(),
          street: street.trim(),
          building: building.trim() || undefined,
          deliveryInstructions: deliveryInstructions.trim() || undefined,
        },
      });
    } else {
      if (!selectedAddressId) {
        setError(t('checkout.deliveryOptions.errors.selectAddressRequired'));
        return;
      }
      onConfirm({
        deliveryMethod,
        deliveryFee: Number(deliveryFee) || 0,
        destinationAddressId: selectedAddressId,
        recipientName: customerName || recipientName,
        recipientPhone: customerPhone || recipientPhone,
        deliveryInstructions: deliveryInstructions.trim() || undefined,
      });
    }

    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-primary-text" aria-hidden="true" />
            {t('checkout.deliveryOptions.title')}
          </DialogTitle>
          <DialogDescription>
            {t('checkout.deliveryOptions.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {error && (
            <div role="alert" className="p-3 bg-[var(--status-rose-bg)] border border-[var(--status-rose-border)] text-[var(--status-rose-text)] text-xs rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Delivery Method Selection Tiles */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">
              {t('checkout.deliveryOptions.fulfillmentMethodLabel')}
            </Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                aria-pressed={deliveryMethod === 'IMMEDIATE_SALE'}
                onClick={() => setDeliveryMethod('IMMEDIATE_SALE')}
                className={`p-3 rounded-lg border text-start flex items-start gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                  deliveryMethod === 'IMMEDIATE_SALE'
                    ? 'border-primary bg-accent ring-1 ring-primary'
                    : 'border-border hover:bg-muted/50'
                }`}
              >
                <ShoppingBag className="w-4 h-4 text-primary-text mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-semibold">{t('checkout.deliveryOptions.immediateSaleTitle')}</div>
                  <div className="text-muted-foreground text-[11px]">
                    {t('checkout.deliveryOptions.immediateSaleDesc')}
                  </div>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={deliveryMethod === 'CUSTOMER_PICKUP'}
                onClick={() => setDeliveryMethod('CUSTOMER_PICKUP')}
                className={`p-3 rounded-lg border text-start flex items-start gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                  deliveryMethod === 'CUSTOMER_PICKUP'
                    ? 'border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] ring-1 ring-[var(--status-emerald-border)]'
                    : 'border-border hover:bg-muted/50'
                }`}
              >
                <Store className="w-4 h-4 text-[var(--status-emerald-text)] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-semibold">{t('checkout.deliveryOptions.customerPickupTitle')}</div>
                  <div className="text-muted-foreground text-[11px]">
                    {t('checkout.deliveryOptions.customerPickupDesc')}
                  </div>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={deliveryMethod === 'STORE_DELIVERY'}
                onClick={() => setDeliveryMethod('STORE_DELIVERY')}
                className={`p-3 rounded-lg border text-start flex items-start gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                  deliveryMethod === 'STORE_DELIVERY'
                    ? 'border-[var(--status-blue-border)] bg-[var(--status-blue-bg)] ring-1 ring-[var(--status-blue-border)]'
                    : 'border-border hover:bg-muted/50'
                }`}
              >
                <Truck className="w-4 h-4 text-[var(--status-blue-text)] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-semibold">{t('checkout.deliveryOptions.storeDeliveryTitle')}</div>
                  <div className="text-muted-foreground text-[11px]">
                    {t('checkout.deliveryOptions.storeDeliveryDesc')}
                  </div>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={deliveryMethod === 'COMPANY_DELIVERY'}
                onClick={() => setDeliveryMethod('COMPANY_DELIVERY')}
                className={`p-3 rounded-lg border text-start flex items-start gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                  deliveryMethod === 'COMPANY_DELIVERY'
                    ? 'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] ring-1 ring-[var(--status-amber-border)]'
                    : 'border-border hover:bg-muted/50'
                }`}
              >
                <Package className="w-4 h-4 text-[var(--status-amber-text)] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-semibold">{t('checkout.deliveryOptions.companyFleetTitle')}</div>
                  <div className="text-muted-foreground text-[11px]">
                    {t('checkout.deliveryOptions.companyFleetDesc')}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {deliveryMethod !== 'IMMEDIATE_SALE' && (
            <div className="space-y-4 pt-2 border-t">
              <div className="space-y-1">
                <Label htmlFor="deliveryFee" className="text-xs font-medium">
                  {t('checkout.deliveryOptions.deliveryFeeLabel')}
                </Label>
                <Input
                  id="deliveryFee"
                  type="number"
                  min="0"
                  step="0.01"
                  value={deliveryFee}
                  onChange={(e) => setDeliveryFee(parseFloat(e.target.value) || 0)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              {deliveryMethod !== 'CUSTOMER_PICKUP' && customerAddresses.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <Label className="font-semibold">
                      {t('checkout.deliveryOptions.savedAddressesLabel')}
                    </Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setUseInlineAddress(!useInlineAddress)}
                      className="h-6 text-[11px] text-primary"
                    >
                      {useInlineAddress
                        ? t('checkout.deliveryOptions.useSavedAddress')
                        : t('checkout.deliveryOptions.newAddressButton')}
                    </Button>
                  </div>

                  {!useInlineAddress && (
                    <div className="space-y-2">
                      {customerAddresses.map((addr) => (
                        <div
                          key={addr.id}
                          onClick={() => setSelectedAddressId(addr.id)}
                          className={`p-2.5 rounded border text-xs cursor-pointer flex items-center justify-between ${
                            selectedAddressId === addr.id
                              ? 'border-primary bg-primary/5'
                              : 'hover:bg-muted/40'
                          }`}
                        >
                          <div>
                            <div className="font-medium">{addr.street}</div>
                            <div className="text-muted-foreground text-[11px]">
                              {addr.city}, {addr.country}
                            </div>
                          </div>
                          {addr.isDefault && (
                            <Badge variant="secondary" className="text-[10px]">
                              {t('checkout.deliveryOptions.defaultBadge')}
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(useInlineAddress || deliveryMethod === 'CUSTOMER_PICKUP') && (
                <div className="space-y-2.5 p-3 bg-muted/40 rounded-lg text-xs">
                  <div className="font-medium text-foreground">
                    {deliveryMethod === 'CUSTOMER_PICKUP'
                      ? t('checkout.deliveryOptions.pickupContactHeading')
                      : t('checkout.deliveryOptions.destinationAddressHeading')}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        {t('checkout.deliveryOptions.recipientNameLabel')}
                      </Label>
                      <Input
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        className="h-8 text-xs"
                        placeholder={t('checkout.deliveryOptions.recipientNamePlaceholder')}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        {t('checkout.deliveryOptions.recipientPhoneLabel')}
                      </Label>
                      <Input
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(e.target.value)}
                        className="h-8 text-xs"
                        placeholder="+966..."
                      />
                    </div>
                  </div>

                  {deliveryMethod !== 'CUSTOMER_PICKUP' && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            {t('checkout.deliveryOptions.cityLabel')}
                          </Label>
                          <Input
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            {t('checkout.deliveryOptions.streetAddressLabel')}
                          </Label>
                          <Input
                            value={street}
                            onChange={(e) => setStreet(e.target.value)}
                            className="h-8 text-xs"
                            placeholder={t('checkout.deliveryOptions.streetPlaceholder')}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">
                          {t('checkout.deliveryOptions.buildingLabel')}
                        </Label>
                        <Input
                          value={building}
                          onChange={(e) => setBuilding(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-1">
                    <Label className="text-[11px]">
                      {t('checkout.deliveryOptions.instructionsLabel')}
                    </Label>
                    <Input
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      className="h-8 text-xs"
                      placeholder={t('checkout.deliveryOptions.instructionsPlaceholder')}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" size="sm" onClick={onClose}>
            {t('checkout.deliveryOptions.cancel')}
          </Button>
          <Button size="sm" onClick={handleSave}>
            {t('checkout.deliveryOptions.applyButton')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
