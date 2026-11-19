/**
 * POS Delivery Options Selection Modal
 * Feature: 020-fulfillment-shipment-management
 * Task: T049
 * @module modules/pos/components/checkout/PosDeliveryOptionsModal
 */

import React, { useState } from 'react';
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
        setError('Contact name and phone are required for customer pickup.');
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
        setError('Recipient name, phone, city, and street address are required for delivery.');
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
        setError('Please select a saved address or enter a new delivery address.');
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
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-primary" />
            POS Fulfillment & Delivery Options
          </DialogTitle>
          <DialogDescription>
            Choose fulfillment handling: immediate take-away, store pickup, or delivery
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {error && (
            <div className="p-3 bg-destructive/10 text-destructive text-xs rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Delivery Method Selection Tiles */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Fulfillment Method</Label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDeliveryMethod('IMMEDIATE_SALE')}
                className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-colors ${
                  deliveryMethod === 'IMMEDIATE_SALE'
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : 'hover:bg-muted/50'
                }`}
              >
                <ShoppingBag className="w-4 h-4 text-primary mt-0.5" />
                <div>
                  <div className="font-semibold">Immediate Sale</div>
                  <div className="text-muted-foreground text-[11px]">Take-away / in-store</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryMethod('CUSTOMER_PICKUP')}
                className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-colors ${
                  deliveryMethod === 'CUSTOMER_PICKUP'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600'
                    : 'hover:bg-muted/50'
                }`}
              >
                <Store className="w-4 h-4 text-emerald-600 mt-0.5" />
                <div>
                  <div className="font-semibold">Customer Pickup</div>
                  <div className="text-muted-foreground text-[11px]">Pick up at store later</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryMethod('STORE_DELIVERY')}
                className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-colors ${
                  deliveryMethod === 'STORE_DELIVERY'
                    ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                    : 'hover:bg-muted/50'
                }`}
              >
                <Truck className="w-4 h-4 text-blue-600 mt-0.5" />
                <div>
                  <div className="font-semibold">Store Delivery</div>
                  <div className="text-muted-foreground text-[11px]">Local store delivery</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryMethod('COMPANY_DELIVERY')}
                className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-colors ${
                  deliveryMethod === 'COMPANY_DELIVERY'
                    ? 'border-amber-600 bg-amber-50/50 ring-1 ring-amber-600'
                    : 'hover:bg-muted/50'
                }`}
              >
                <Package className="w-4 h-4 text-amber-600 mt-0.5" />
                <div>
                  <div className="font-semibold">Company Fleet</div>
                  <div className="text-muted-foreground text-[11px]">Central fleet dispatch</div>
                </div>
              </button>
            </div>
          </div>

          {deliveryMethod !== 'IMMEDIATE_SALE' && (
            <div className="space-y-4 pt-2 border-t">
              <div className="space-y-1">
                <Label htmlFor="deliveryFee" className="text-xs font-medium">
                  Delivery / Handling Fee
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
                    <Label className="font-semibold">Customer Saved Addresses</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setUseInlineAddress(!useInlineAddress)}
                      className="h-6 text-[11px] text-primary"
                    >
                      {useInlineAddress ? 'Use Saved Address' : '+ New Address'}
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
                          {addr.isDefault && <Badge variant="secondary" className="text-[10px]">Default</Badge>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(useInlineAddress || deliveryMethod === 'CUSTOMER_PICKUP') && (
                <div className="space-y-2.5 p-3 bg-muted/40 rounded-lg text-xs">
                  <div className="font-medium text-foreground">
                    {deliveryMethod === 'CUSTOMER_PICKUP' ? 'Pickup Contact Details' : 'Destination Address Details'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Recipient Name *</Label>
                      <Input
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        className="h-8 text-xs"
                        placeholder="Full name"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Recipient Phone *</Label>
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
                          <Label className="text-[11px]">City *</Label>
                          <Input
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Street Address *</Label>
                          <Input
                            value={street}
                            onChange={(e) => setStreet(e.target.value)}
                            className="h-8 text-xs"
                            placeholder="Street / District"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Building / Landmark (Optional)</Label>
                        <Input
                          value={building}
                          onChange={(e) => setBuilding(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-1">
                    <Label className="text-[11px]">Instructions / Notes</Label>
                    <Input
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      className="h-8 text-xs"
                      placeholder="Special delivery or pickup instructions"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave}>
            Apply Delivery Method
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
