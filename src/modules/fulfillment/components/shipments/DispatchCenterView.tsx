/**
 * Dispatch Center View Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T042
 * @module modules/fulfillment/components/shipments/DispatchCenterView
 */

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Truck,
  Send,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  PackageCheck,
  Search,
  Filter,
} from 'lucide-react';
import type { ShipmentRow } from './ShipmentsTable';

interface DispatchCenterViewProps {
  shipments: ShipmentRow[];
  isLoading?: boolean;
  onDispatchShipment?: (params: {
    shipmentId: string;
    carrierCode: string;
    trackingNumber: string;
    handoverRecipientName: string;
    notes?: string;
  }) => Promise<void>;
  onPostGoodsIssue?: (shipmentId: string) => Promise<void>;
  onFleetbaseDispatch?: (shipment: ShipmentRow) => void;
}

export const DispatchCenterView: React.FC<DispatchCenterViewProps> = ({
  shipments,
  isLoading = false,
  onDispatchShipment,
  onPostGoodsIssue,
  onFleetbaseDispatch,
}) => {
  const [selectedShipment, setSelectedShipment] = useState<ShipmentRow | null>(null);
  const [carrierCode, setCarrierCode] = useState('DHL');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [handoverRecipientName, setHandoverRecipientName] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [search, setSearch] = useState('');

  const readyShipments = shipments.filter(
    (s) =>
      s.shipmentType !== 'CUSTOMER_PICKUP' &&
      (s.status === 'READY_FOR_DISPATCH' || s.status === 'DRAFT') &&
      (s.shipmentNumber.toLowerCase().includes(search.toLowerCase()) ||
        s.recipientName.toLowerCase().includes(search.toLowerCase()) ||
        s.city.toLowerCase().includes(search.toLowerCase()))
  );

  const handleDispatch = async () => {
    if (!selectedShipment) return;
    if (!trackingNumber.trim() || !handoverRecipientName.trim()) {
      alert('Tracking number and recipient name are required for dispatch.');
      return;
    }

    try {
      setIsSubmitting(true);
      // If Goods Issue not posted yet, post it first
      if (!selectedShipment.goodsIssueTransactionId && onPostGoodsIssue) {
        await onPostGoodsIssue(selectedShipment.id);
      }

      if (onDispatchShipment) {
        await onDispatchShipment({
          shipmentId: selectedShipment.id,
          carrierCode,
          trackingNumber,
          handoverRecipientName,
          notes,
        });
      }

      setSelectedShipment(null);
      setTrackingNumber('');
      setHandoverRecipientName('');
      setNotes('');
    } catch (err: any) {
      alert(err.message || 'Dispatch failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Ready for Dispatch List */}
      <div className="lg:col-span-2 space-y-4">
        <Card className="shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Truck className="w-5 h-5 text-primary" />
                  Dispatch Queue
                </CardTitle>
                <CardDescription>
                  Parcels ready for 3PL carrier handover or internal fleet dispatch
                </CardDescription>
              </div>
              <div className="relative w-56">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Filter queue..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 h-9 text-xs"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="p-8 text-center text-muted-foreground">Loading queue...</div>
            ) : readyShipments.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                All orders dispatched! No shipments currently waiting in the dispatch queue.
              </div>
            ) : (
              <div className="space-y-3">
                {readyShipments.map((shipment) => {
                  const isSelected = selectedShipment?.id === shipment.id;
                  return (
                    <div
                      key={shipment.id}
                      onClick={() => setSelectedShipment(shipment)}
                      className={`p-4 rounded-lg border cursor-pointer transition-all ${
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'hover:border-muted-foreground/30 bg-card'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-sm">
                            {shipment.shipmentNumber}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {shipment.shipmentType.replace(/_/g, ' ')}
                          </Badge>
                          {shipment.goodsIssueTransactionId ? (
                            <Badge className="bg-emerald-600 text-white text-[10px]">GI Posted</Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600 text-[10px] border-amber-300">
                              GI Pending
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground font-mono">
                          Ref: {shipment.fulfillmentNumber}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 text-xs text-muted-foreground">
                        <div>
                          <span className="font-medium text-foreground">Recipient:</span> {shipment.recipientName}
                        </div>
                        <div className="text-right">
                          <span className="font-medium text-foreground">Destination:</span> {shipment.city}, {shipment.street}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dispatch Handover Form Panel */}
      <div className="space-y-4">
        <Card className="shadow-sm border-primary/20">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Send className="w-5 h-5 text-primary" />
              Handover Execution
            </CardTitle>
            <CardDescription>
              {selectedShipment
                ? `Recording handover for #${selectedShipment.shipmentNumber}`
                : 'Select a shipment from the queue to dispatch'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedShipment ? (
              <div className="space-y-4">
                <div className="p-3 bg-muted/50 rounded-md text-xs space-y-1">
                  <div><strong>Destination:</strong> {selectedShipment.recipientName}</div>
                  <div><strong>Address:</strong> {selectedShipment.city}, {selectedShipment.street}</div>
                  <div>
                    <strong>Goods Issue:</strong>{' '}
                    {selectedShipment.goodsIssueTransactionId ? (
                      <span className="text-emerald-600 font-semibold">Ready (Posted)</span>
                    ) : (
                      <span className="text-amber-600 font-semibold">Will post automatically on dispatch</span>
                    )}
                  </div>
                </div>

                <div className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => selectedShipment && onFleetbaseDispatch?.(selectedShipment)}
                    className="w-full text-xs font-semibold text-blue-700 bg-blue-50/70 border-blue-200 hover:bg-blue-100/80 gap-2 h-9"
                  >
                    <Truck className="w-4 h-4 text-blue-600" />
                    Dispatch to Fleetbase App
                  </Button>
                  <div className="relative my-3">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-[10px] uppercase">
                      <span className="bg-card px-2 text-muted-foreground">Or Manual Courier Handover</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">Carrier / Logistics Provider</label>
                  <select
                    className="w-full h-9 px-3 border rounded-md text-sm bg-background"
                    value={carrierCode}
                    onChange={(e) => setCarrierCode(e.target.value)}
                  >
                    <option value="DHL">DHL Express</option>
                    <option value="ARAMEX">Aramex</option>
                    <option value="SMSA">SMSA Express</option>
                    <option value="FLEETBASE">Fleetbase Local Fleet</option>
                    <option value="INTERNAL">Internal Driver</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">Tracking / Consignment Number *</label>
                  <Input
                    placeholder="e.g. TRK-9812739182"
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    className="h-9 font-mono text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">Driver / Agent Name *</label>
                  <Input
                    placeholder="Driver or courier agent full name"
                    value={handoverRecipientName}
                    onChange={(e) => setHandoverRecipientName(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">Handover Notes (Optional)</label>
                  <Input
                    placeholder="Vehicle plate, manifest #, etc."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>

                <Button
                  onClick={handleDispatch}
                  disabled={isSubmitting || !trackingNumber.trim() || !handoverRecipientName.trim()}
                  className="w-full mt-2"
                >
                  <PackageCheck className="w-4 h-4 mr-2" />
                  {isSubmitting ? 'Processing Handover...' : 'Confirm Dispatch & Handover'}
                </Button>
              </div>
            ) : (
              <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed text-xs">
                Click a parcel in the left list to begin the dispatch handover workflow.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
