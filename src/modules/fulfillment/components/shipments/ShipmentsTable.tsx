/**
 * Shipments List Table Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T042
 * @module modules/fulfillment/components/shipments/ShipmentsTable
 */

import React, { useState } from 'react';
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
      (s.fleetbaseOrderId?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);

    const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: ShipmentStatus) => {
    switch (status) {
      case 'DRAFT':
        return <Badge variant="outline" className="text-muted-foreground"><Clock className="w-3 h-3 mr-1" /> Draft</Badge>;
      case 'READY_FOR_DISPATCH':
        return <Badge className="bg-blue-600 text-white"><Package className="w-3 h-3 mr-1" /> Ready for Dispatch</Badge>;
      case 'PENDING_PROVIDER':
        return <Badge className="bg-slate-600 text-white"><Clock className="w-3 h-3 mr-1" /> Pending Provider</Badge>;
      case 'DISPATCHED':
        return <Badge className="bg-blue-600 text-white"><Truck className="w-3 h-3 mr-1" /> Dispatched</Badge>;
      case 'IN_TRANSIT':
        return <Badge className="bg-amber-600 text-white"><Navigation className="w-3 h-3 mr-1" /> In Transit</Badge>;
      case 'DELIVERED':
        return <Badge className="bg-emerald-600 text-white"><CheckCircle className="w-3 h-3 mr-1" /> Delivered</Badge>;
      case 'DELIVERY_FAILED':
        return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" /> Failed</Badge>;
      case 'AWAITING_REVIEW':
        return <Badge className="bg-purple-600 text-white"><ShieldCheck className="w-3 h-3 mr-1" /> Awaiting Review</Badge>;
      case 'RETURNED':
        return <Badge variant="outline" className="border-amber-500 text-amber-700"><RotateCcw className="w-3 h-3 mr-1" /> Returned</Badge>;
      case 'CANCELLED':
        return <Badge variant="secondary" className="text-muted-foreground"><XCircle className="w-3 h-3 mr-1" /> Cancelled</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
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
              Shipment Management
            </CardTitle>
            <CardDescription>
              Track shipments, immutable destination snapshots, Goods Issue, and last-mile dispatch
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search shipments, orders, tracking..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
            <select
              className="h-9 px-3 border rounded-md text-sm bg-background"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="READY_FOR_DISPATCH">Ready for Dispatch</option>
              <option value="PENDING_PROVIDER">Pending Provider</option>
              <option value="DISPATCHED">Dispatched</option>
              <option value="IN_TRANSIT">In Transit</option>
              <option value="DELIVERED">Delivered</option>
              <option value="AWAITING_REVIEW">Awaiting Review</option>
              <option value="DELIVERY_FAILED">Delivery Failed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading shipments...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed">
            No shipments found matching criteria.
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Shipment #</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Fulfillment Ref</TableHead>
                  <TableHead>Destination</TableHead>
                  <TableHead>Goods Issue</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Carrier / Tracking</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((shipment) => (
                  <TableRow key={shipment.id} className="hover:bg-muted/50">
                    <TableCell className="font-mono font-medium">
                      {shipment.shipmentNumber}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 text-xs">
                        {getTypeIcon(shipment.shipmentType)}
                        <span>{shipment.shipmentType.replace(/_/g, ' ')}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {shipment.fulfillmentNumber}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{shipment.recipientName}</div>
                      <div className="text-xs text-muted-foreground">{shipment.city}, {shipment.street}</div>
                    </TableCell>
                    <TableCell>
                      {shipment.goodsIssueTransactionId ? (
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                          <CheckCircle className="w-3 h-3 mr-1" /> Posted
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                          Pending
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{getStatusBadge(shipment.status)}</TableCell>
                    <TableCell className="text-xs">
                      {shipment.carrierCode ? (
                        <div className="space-y-0.5">
                          <span className="font-semibold">{shipment.carrierCode}</span>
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
                                title={`Open Fleetbase tracking page for ${shipment.trackingNumber}`}
                                className="flex items-center gap-1 font-mono text-blue-600 hover:text-blue-700 hover:underline w-fit"
                              >
                                <span>{shipment.trackingNumber}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="block font-mono text-muted-foreground">
                                {shipment.trackingNumber}
                              </span>
                            );
                          })()}
                          {shipment.fleetbaseOrderId && (
                            <span className="block font-mono text-[10px] text-muted-foreground">
                              {shipment.fleetbaseOrderId}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground italic">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {!shipment.goodsIssueTransactionId && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onPostGoodsIssue?.(shipment.id)}
                            className="text-xs h-8"
                          >
                            Post GI
                          </Button>
                        )}
                        {shipment.shipmentType === 'CUSTOMER_PICKUP' && shipment.status !== 'DELIVERED' && (
                          <Button
                            size="sm"
                            variant="default"
                            onClick={() => onCustomerPickupVerify?.(shipment)}
                            className="text-xs h-8 bg-emerald-600 hover:bg-emerald-700"
                          >
                            <Store className="w-3.5 h-3.5 mr-1" /> Verify Pickup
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
                              <Truck className="w-3.5 h-3.5 mr-1" /> Fleetbase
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
                              <Send className="w-3.5 h-3.5 mr-1" /> Dispatch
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
                              title="Sync status & tracking code from Fleetbase"
                              className="text-xs h-8 px-2"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 mr-1 ${
                                  syncingShipmentId === shipment.id ? 'animate-spin' : ''
                                }`}
                              />
                              Sync
                            </Button>
                          )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onViewDetails?.(shipment.id)}
                          title="Open in Live Fleet Tracking"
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
