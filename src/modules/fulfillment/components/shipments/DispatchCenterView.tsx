/**
 * Dispatch Center View Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T042
 * @module modules/fulfillment/components/shipments/DispatchCenterView
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { translateFulfillmentEnum } from '../../utils/fulfillment-i18n';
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
  const { t } = useTranslation('fulfillment');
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
      toast.error(t('components.dispatchCenter.errors.trackingAndRecipientRequired'));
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
      toast.error(err.message || t('components.dispatchCenter.errors.dispatchFailed'));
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
                  {t('components.dispatchCenter.queueTitle')}
                </CardTitle>
                <CardDescription>
                  {t('components.dispatchCenter.queueDesc')}
                </CardDescription>
              </div>
              <div className="relative w-56">
                <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t('components.dispatchCenter.filterPlaceholder')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="ps-8 h-9 text-xs"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="p-8 text-center text-muted-foreground">
                {t('components.dispatchCenter.loadingQueue')}
              </div>
            ) : readyShipments.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                {t('components.dispatchCenter.emptyQueue')}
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
                          <span className="font-mono font-semibold text-sm" dir="ltr">
                            {shipment.shipmentNumber}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {translateFulfillmentEnum(t, 'shipmentTypes', shipment.shipmentType)}
                          </Badge>
                          {shipment.goodsIssueTransactionId ? (
                            <Badge className="bg-emerald-600 text-white text-[10px]">
                              {t('components.dispatchCenter.giPosted')}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600 text-[10px] border-amber-300">
                              {t('components.dispatchCenter.giPending')}
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground font-mono" dir="ltr">
                          {t('components.dispatchCenter.refPrefix', {
                            ref: shipment.fulfillmentNumber,
                          })}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 text-xs text-muted-foreground">
                        <div>
                          <span className="font-medium text-foreground">
                            {t('components.dispatchCenter.recipientLabel')}
                          </span>{' '}
                          {shipment.recipientName}
                        </div>
                        <div className="text-end">
                          <span className="font-medium text-foreground">
                            {t('components.dispatchCenter.destinationLabel')}
                          </span>{' '}
                          {shipment.city}, {shipment.street}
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
              {t('components.dispatchCenter.handoverTitle')}
            </CardTitle>
            <CardDescription>
              {selectedShipment
                ? t('components.dispatchCenter.handoverSelectedDesc', {
                    shipmentNumber: selectedShipment.shipmentNumber,
                  })
                : t('components.dispatchCenter.handoverEmptyDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedShipment ? (
              <div className="space-y-4">
                <div className="p-3 bg-muted/50 rounded-md text-xs space-y-1">
                  <div>
                    <strong>{t('components.dispatchCenter.destinationLabel')}</strong>{' '}
                    {selectedShipment.recipientName}
                  </div>
                  <div>
                    <strong>{t('components.dispatchCenter.addressLabel')}</strong>{' '}
                    {selectedShipment.city}, {selectedShipment.street}
                  </div>
                  <div>
                    <strong>{t('components.dispatchCenter.goodsIssueLabel')}</strong>{' '}
                    {selectedShipment.goodsIssueTransactionId ? (
                      <span className="text-emerald-600 font-semibold">
                        {t('components.dispatchCenter.giReady')}
                      </span>
                    ) : (
                      <span className="text-amber-600 font-semibold">
                        {t('components.dispatchCenter.giAutoPost')}
                      </span>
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
                    {t('components.dispatchCenter.dispatchFleetbaseBtn')}
                  </Button>
                  <div className="relative my-3">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-[10px] uppercase">
                      <span className="bg-card px-2 text-muted-foreground">
                        {t('components.dispatchCenter.manualDivider')}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">
                    {t('components.dispatchCenter.carrierLabel')}
                  </label>
                  <select
                    className="w-full h-9 px-3 border rounded-md text-sm bg-background"
                    value={carrierCode}
                    onChange={(e) => setCarrierCode(e.target.value)}
                  >
                    <option value="DHL">{t('components.dispatchCenter.carriers.dhl')}</option>
                    <option value="ARAMEX">{t('components.dispatchCenter.carriers.aramex')}</option>
                    <option value="SMSA">{t('components.dispatchCenter.carriers.smsa')}</option>
                    <option value="FLEETBASE">{t('components.dispatchCenter.carriers.fleetbase')}</option>
                    <option value="INTERNAL">{t('components.dispatchCenter.carriers.internal')}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">
                    {t('components.dispatchCenter.trackingLabel')}
                  </label>
                  <Input
                    placeholder={t('components.dispatchCenter.trackingPlaceholder')}
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    className="h-9 font-mono text-sm"
                    dir="ltr"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">
                    {t('components.dispatchCenter.driverNameLabel')}
                  </label>
                  <Input
                    placeholder={t('components.dispatchCenter.driverNamePlaceholder')}
                    value={handoverRecipientName}
                    onChange={(e) => setHandoverRecipientName(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">
                    {t('components.dispatchCenter.notesLabel')}
                  </label>
                  <Input
                    placeholder={t('components.dispatchCenter.notesPlaceholder')}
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
                  <PackageCheck className="w-4 h-4 me-2" />
                  {isSubmitting
                    ? t('components.dispatchCenter.submitting')
                    : t('components.dispatchCenter.confirmBtn')}
                </Button>
              </div>
            ) : (
              <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed text-xs">
                {t('components.dispatchCenter.selectPrompt')}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
