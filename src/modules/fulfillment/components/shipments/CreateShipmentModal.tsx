/**
 * Create Shipment Dialog Component
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/shipments/CreateShipmentModal
 */

import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Truck } from 'lucide-react';
import { toast } from 'sonner';
import { createShipmentFn } from '../../api/shipment-management.server';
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
  }, [isOpen, fulfillmentId, defaultAddress]);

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
              deliveryInstructions: deliveryInstructions.trim() || null,
            },
          },
        },
      });
    },
    onSuccess: (created) => {
      const codeSuffix = created.pickupVerificationCode
        ? ` (Pickup Code: ${created.pickupVerificationCode})`
        : '';
      toast.success(`Shipment ${created.shipmentNumber} created${codeSuffix}`);
      queryClient.invalidateQueries({ queryKey: ['shipments'] });
      queryClient.invalidateQueries({ queryKey: ['shipments-dispatch'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillment-detail'] });
      queryClient.invalidateQueries({ queryKey: ['fulfillments-packing'] });
      queryClient.invalidateQueries({ queryKey: ['all-fulfillments'] });
      onCreated?.(created);
      onClose();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create shipment');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientName.trim()) {
      toast.error('Recipient name is required');
      return;
    }
    if (recipientPhone.trim().length < 6) {
      toast.error('Recipient phone must be at least 6 characters');
      return;
    }
    if (country.trim().length < 2) {
      toast.error('Country is required (at least 2 characters)');
      return;
    }
    if (!city.trim()) {
      toast.error('City is required');
      return;
    }
    if (!street.trim()) {
      toast.error('Street is required');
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
            Create Shipment for {fulfillmentNumber}
          </DialogTitle>
          <DialogDescription>
            Capture delivery method and immutable recipient address snapshot before Goods Issue and dispatch.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="shipment-type" className="text-xs">Shipment Type</Label>
              <Select
                value={shipmentType}
                onValueChange={(v) => setShipmentType(v as ShipmentType)}
              >
                <SelectTrigger id="shipment-type" className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COMPANY_DELIVERY">Company Delivery</SelectItem>
                  <SelectItem value="COURIER_DELIVERY">Courier Delivery</SelectItem>
                  <SelectItem value="CUSTOMER_PICKUP">Customer Pickup</SelectItem>
                  <SelectItem value="INTERNAL_TRANSFER_DELIVERY">Internal Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="carrier-code" className="text-xs">Carrier Code (Optional)</Label>
              <Input
                id="carrier-code"
                className="h-9 text-xs"
                placeholder="e.g. DHL, ARAMEX"
                value={carrierCode}
                onChange={(e) => setCarrierCode(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="delivery-fee" className="text-xs">Delivery Fee</Label>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <Label htmlFor="recipient-name" className="text-xs">Recipient Name *</Label>
              <Input
                id="recipient-name"
                className="h-9 text-xs"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="recipient-phone" className="text-xs">Recipient Phone *</Label>
              <Input
                id="recipient-phone"
                className="h-9 text-xs font-mono"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ship-country" className="text-xs">Country *</Label>
              <Input
                id="ship-country"
                className="h-9 text-xs"
                placeholder="EG"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ship-city" className="text-xs">City *</Label>
              <Input
                id="ship-city"
                className="h-9 text-xs"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ship-district" className="text-xs">District</Label>
              <Input
                id="ship-district"
                className="h-9 text-xs"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="ship-street" className="text-xs">Street *</Label>
              <Input
                id="ship-street"
                className="h-9 text-xs"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="ship-building" className="text-xs">Building</Label>
              <Input
                id="ship-building"
                className="h-9 text-xs"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="ship-postal" className="text-xs">Postal Code</Label>
              <Input
                id="ship-postal"
                className="h-9 text-xs font-mono"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="ship-instructions" className="text-xs">Delivery Instructions</Label>
            <Input
              id="ship-instructions"
              className="h-9 text-xs"
              placeholder="Optional drop-off notes"
              value={deliveryInstructions}
              onChange={(e) => setDeliveryInstructions(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="ship-notes" className="text-xs">Internal Shipment Notes</Label>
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
              Cancel
            </Button>
            <Button type="submit" disabled={createShipmentMutation.isPending}>
              {createShipmentMutation.isPending ? 'Creating Shipment...' : 'Create Shipment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
