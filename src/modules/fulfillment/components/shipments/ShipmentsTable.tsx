/**
 * Shipments List Table Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T042
 * @module modules/fulfillment/components/shipments/ShipmentsTable
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { translateFulfillmentEnum } from '../../utils/fulfillment-i18n';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Search,
  Truck,
  Package,
  Store,
  CheckCircle,
  Clock,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Send,
  RefreshCw,
  Navigation,
  XCircle,
  RotateCcw,
  UserCheck,
  Tag,
} from 'lucide-react';
import type { ShipmentType, ShipmentStatus } from '../../types/fulfillment.types';
import {
  buildFleetbaseTrackingUrl,
  getFleetbaseConsoleUrl,
} from '../../utils/fleetbase-urls';

export interface ShipmentRow {
  id: string;
  shipmentNumber: string;
  fulfillmentId: string;
  fulfillmentNumber: string;
  shipmentType: ShipmentType;
  status: ShipmentStatus;
  carrierCode?: string | null;
  trackingNumber?: string | null;
  fleetbaseOrderId?: string | null;
  deliveredAt?: string | null;
  recipientName: string;
  city: string;
  street: string;
  deliveryFee: number | string;
  goodsIssueTransactionId?: string | null;
  pickupVerificationCode?: string | null;
  fleetbaseCustomerId?: string | null;
  fleetbaseCustomerName?: string | null;
  fleetbaseOrderConfigId?: string | null;
  fleetbaseServiceType?: string | null;
  fleetbaseServiceRateId?: string | null;
  fleetbaseServiceRateName?: string | null;
  fleetbaseDropoffPlaceId?: string | null;
  createdAt: string;
}

interface ShipmentsTableProps {
  shipments: ShipmentRow[];
  isLoading?: boolean;
  syncingShipmentId?: string | null;
  onPostGoodsIssue?: (shipmentId: string) => void;
  onCourierHandover?: (shipment: ShipmentRow) => void;
  onCustomerPickupVerify?: (shipment: ShipmentRow) => void;
  onFleetbaseDispatch?: (shipment: ShipmentRow) => void;
  onSyncFleetbaseShipment?: (shipment: ShipmentRow) => void;
  onViewDetails?: (shipmentId: string) => void;
}

export const ShipmentsTable: React.FC<ShipmentsTableProps> = ({
  shipments,
  isLoading = false,
  syncingShipmentId = null,
  onPostGoodsIssue,
  onCourierHandover,
  onCustomerPickupVerify,
  onFleetbaseDispatch,
  onSyncFleetbaseShipment,
  onViewDetails,
}) => {
  const { t } = useTranslation('fulfillment');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const fleetbaseConsoleUrl = getFleetbaseConsoleUrl(
    import.meta.env.VITE_FLEETBASE_CONSOLE_URL
  );

  const filtered = shipments.filter((s) => {
    const matchesSearch =
      s.shipmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.fulfillmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.recipientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.trackingNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (s.fleetbaseOrderId?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (s.fleetbaseCustomerName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (s.fleetbaseServiceRateName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);

    const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: ShipmentStatus) => {
    const label = translateFulfillmentEnum(t, 'statuses', status);
    switch (status) {
      case 'DRAFT':
        return <Badge variant="outline" className="text-muted-foreground"><Clock className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'READY_FOR_DISPATCH':
        return <Badge className="bg-blue-600 text-white"><Package className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'PENDING_PROVIDER':
        return <Badge className="bg-slate-600 text-white"><Clock className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'DISPATCHED':
        return <Badge className="bg-blue-600 text-white"><Truck className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'IN_TRANSIT':
        return <Badge className="bg-amber-600 text-white"><Navigation className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'DELIVERED':
        return <Badge className="bg-emerald-600 text-white"><CheckCircle className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'DELIVERY_FAILED':
        return <Badge variant="destructive"><AlertCircle className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'AWAITING_REVIEW':
        return <Badge className="bg-purple-600 text-white"><ShieldCheck className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'RETURNED':
        return <Badge variant="outline" className="border-amber-500 text-amber-700"><RotateCcw className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'CANCELLED':
        return <Badge variant="secondary" className="text-muted-foreground"><XCircle className="w-3 h-3 me-1" /> {label}</Badge>;
      default:
        return <Badge variant="secondary">{label}</Badge>;
    }
  };

  const getTypeIcon = (type: ShipmentType) => {
    switch (type) {
      case 'CUSTOMER_PICKUP':
        return <Store className="w-4 h-4 text-emerald-600" />;
      case 'COURIER_DELIVERY':
        return <Truck className="w-4 h-4 text-blue-600" />;
      case 'COMPANY_DELIVERY':
        return <Truck className="w-4 h-4 text-amber-600" />;
      default:
        return <Package className="w-4 h-4 text-muted-foreground" />;
    }
  };

  return (
    <Card className="w-full shadow-sm">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <Truck className="w-5 h-5 text-primary" />
              {t('components.shipmentsTable.title')}
            </CardTitle>
            <CardDescription>
              {t('components.shipmentsTable.description')}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('components.shipmentsTable.searchPlaceholder')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="ps-8"
              />
            </div>
            <select
              className="h-9 px-3 border rounded-md text-sm bg-background"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">{t('common.allStatuses')}</option>
              <option value="DRAFT">{t('statuses.DRAFT')}</option>
              <option value="READY_FOR_DISPATCH">{t('statuses.READY_FOR_DISPATCH')}</option>
              <option value="PENDING_PROVIDER">{t('statuses.PENDING_PROVIDER')}</option>
              <option value="DISPATCHED">{t('statuses.DISPATCHED')}</option>
              <option value="IN_TRANSIT">{t('statuses.IN_TRANSIT')}</option>
              <option value="DELIVERED">{t('statuses.DELIVERED')}</option>
              <option value="AWAITING_REVIEW">{t('statuses.AWAITING_REVIEW')}</option>
              <option value="DELIVERY_FAILED">{t('statuses.DELIVERY_FAILED')}</option>
              <option value="CANCELLED">{t('statuses.CANCELLED')}</option>
            </select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">
            {t('components.shipmentsTable.loading')}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed">
            {t('components.shipmentsTable.empty')}
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('components.shipmentsTable.columns.shipmentNo')}</TableHead>
                  <TableHead>{t('components.shipmentsTable.columns.type')}</TableHead>
                  <TableHead>{t('components.shipmentsTable.columns.fulfillmentRef')}</TableHead>
                  <TableHead>{t('components.shipmentsTable.columns.destination')}</TableHead>
                  <TableHead>{t('components.shipmentsTable.columns.goodsIssue')}</TableHead>
                  <TableHead>{t('components.shipmentsTable.columns.status')}</TableHead>
                  <TableHead>{t('components.shipmentsTable.columns.carrierTracking')}</TableHead>
                  <TableHead className="text-end">{t('components.shipmentsTable.columns.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((shipment) => (
                  <TableRow key={shipment.id} className="hover:bg-muted/50">
                    <TableCell className="font-mono font-medium" dir="ltr">
                      {shipment.shipmentNumber}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 text-xs">
                        {getTypeIcon(shipment.shipmentType)}
                        <span>{translateFulfillmentEnum(t, 'shipmentTypes', shipment.shipmentType)}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs" dir="ltr">
                      {shipment.fulfillmentNumber}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{shipment.recipientName}</div>
                      <div className="text-xs text-muted-foreground">{shipment.city}, {shipment.street}</div>
                    </TableCell>
                    <TableCell>
                      {shipment.goodsIssueTransactionId ? (
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                          <CheckCircle className="w-3 h-3 me-1" /> {t('components.shipmentsTable.giPosted')}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                          {t('components.shipmentsTable.giPending')}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{getStatusBadge(shipment.status)}</TableCell>
                    <TableCell className="text-xs">
                      {shipment.carrierCode || shipment.fleetbaseCustomerName || shipment.fleetbaseServiceRateName ? (
                        <div className="space-y-1">
                          {shipment.carrierCode && (
                            <span className="font-semibold block" dir="ltr">{shipment.carrierCode}</span>
                          )}
                          {shipment.trackingNumber && (() => {
                            const isFleetbase =
                              shipment.carrierCode === 'FLEETBASE' || Boolean(shipment.fleetbaseOrderId);
                            const trackingUrl = isFleetbase
                              ? buildFleetbaseTrackingUrl(shipment.trackingNumber, fleetbaseConsoleUrl)
                              : null;

                            return trackingUrl ? (
                              <a
                                href={trackingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={t('components.shipmentsTable.openTrackingTitle', {
                                  code: shipment.trackingNumber,
                                })}
                                className="flex items-center gap-1 font-mono text-blue-600 hover:text-blue-700 hover:underline w-fit"
                                dir="ltr"
                              >
                                <span>{shipment.trackingNumber}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="block font-mono text-muted-foreground" dir="ltr">
                                {shipment.trackingNumber}
                              </span>
                            );
                          })()}
                          {shipment.fleetbaseOrderId && (
                            <span className="block font-mono text-[10px] text-muted-foreground" dir="ltr">
                              {shipment.fleetbaseOrderId}
                            </span>
                          )}
                          {(shipment.fleetbaseCustomerName || shipment.fleetbaseServiceRateName) && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {shipment.fleetbaseCustomerName && (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 h-5 bg-emerald-50 text-emerald-700 border-emerald-200 gap-1"
                                  title={t('components.shipmentsTable.fleetbaseCustomerTooltip')}
                                >
                                  <UserCheck className="w-2.5 h-2.5 shrink-0" />
                                  {shipment.fleetbaseCustomerName}
                                </Badge>
                              )}
                              {shipment.fleetbaseServiceRateName && (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 h-5 bg-indigo-50 text-indigo-700 border-indigo-200 gap-1"
                                  title={t('components.shipmentsTable.fleetbaseRateTooltip')}
                                >
                                  <Tag className="w-2.5 h-2.5 shrink-0" />
                                  {shipment.fleetbaseServiceRateName}
                                </Badge>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground italic">{t('common.unassigned')}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex items-center justify-end gap-1">
                        {!shipment.goodsIssueTransactionId && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onPostGoodsIssue?.(shipment.id)}
                            className="text-xs h-8"
                          >
                            {t('components.shipmentsTable.postGiBtn')}
                          </Button>
                        )}
                        {shipment.shipmentType === 'CUSTOMER_PICKUP' && shipment.status !== 'DELIVERED' && (
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => onCustomerPickupVerify?.(shipment)}
                            className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700"
                          >
                            <Store className="w-3.5 h-3.5 me-1" />{' '}
                            {t('components.shipmentsTable.verifyPickupBtn')}
                          </Button>
                        )}
                        {shipment.shipmentType !== 'CUSTOMER_PICKUP' &&
                          (shipment.status === 'READY_FOR_DISPATCH' ||
                            shipment.status === 'DRAFT') && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => onFleetbaseDispatch?.(shipment)}
                              className="text-xs h-8 text-blue-600 border-blue-200 hover:bg-blue-50"
                            >
                              <Truck className="w-3.5 h-3.5 me-1" />{' '}
                              {t('components.shipmentsTable.fleetbaseBtn')}
                            </Button>
                          )}
                        {shipment.shipmentType !== 'CUSTOMER_PICKUP' &&
                          shipment.status === 'READY_FOR_DISPATCH' && (
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => onCourierHandover?.(shipment)}
                              className="text-xs h-8"
                            >
                              <Send className="w-3.5 h-3.5 me-1" />{' '}
                              {t('components.shipmentsTable.dispatchBtn')}
                            </Button>
                          )}
                        {(shipment.carrierCode === 'FLEETBASE' || Boolean(shipment.fleetbaseOrderId)) &&
                          (shipment.status !== 'DELIVERED' || !shipment.trackingNumber) &&
                          onSyncFleetbaseShipment && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => onSyncFleetbaseShipment(shipment)}
                              disabled={syncingShipmentId === shipment.id}
                              title={t('components.shipmentsTable.syncTooltip')}
                              className="text-xs h-8 px-2"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 me-1 ${
                                  syncingShipmentId === shipment.id ? 'animate-spin' : ''
                                }`}
                              />
                              {t('components.shipmentsTable.syncBtn')}
                            </Button>
                          )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onViewDetails?.(shipment.id)}
                          title={t('components.shipmentsTable.openLiveTrackingTooltip')}
                          className="h-8 w-8 p-0"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
