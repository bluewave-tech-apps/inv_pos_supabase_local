/**
 * Granular Stock Dimensions Detail Modal
 * Feature: 007-stock-balance-engine (US9 / T063)
 */

import React, { useState } from 'react';
import {
  Layers,
  MapPin,
  Calendar,
  Hash,
  ArrowRightLeft,
  X,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { StockBalanceDTO } from '../../types/stock-balance.types';

interface LocationBreakdownItem {
  locationId: string;
  locationCode: string;
  locationName?: string | null;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
}

interface BatchBreakdownItem {
  batchId: string;
  batchNumber: string;
  expiryDate?: string | null;
  stockStatus: string;
  quantityOnHand: string;
}

interface SerialItem {
  id: string;
  serialNumber: string;
  status: string;
  locationCode?: string | null;
}

interface StockDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  balance: StockBalanceDTO | null;
  locations?: LocationBreakdownItem[];
  batches?: BatchBreakdownItem[];
  serials?: SerialItem[];
  onRelocate?: (balance: StockBalanceDTO) => void;
}

export function StockDetailModal({
  isOpen,
  onClose,
  balance,
  locations = [],
  batches = [],
  serials = [],
  onRelocate,
}: StockDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'locations' | 'batches' | 'serials'>('locations');

  if (!balance) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            <DialogTitle>Stock Dimensions & Traceability</DialogTitle>
          </div>
          <DialogDescription>
            Multi-dimensional physical inventory tracking by bin location, lot batch, and serial number.
          </DialogDescription>
        </DialogHeader>

        {/* Item & Warehouse Header Summary */}
        <div className="rounded-lg border bg-muted/40 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-lg font-bold">{balance.itemName}</div>
              <div className="text-xs text-muted-foreground font-mono">
                {balance.inventoryCode} • SKU: {balance.sku}
              </div>
            </div>
            <div className="text-right">
              <span className="text-sm font-semibold">{balance.warehouseName}</span>
              <span className="text-xs text-muted-foreground block font-mono">
                Code: {balance.warehouseCode}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="bg-card border rounded p-2 text-center">
              <span className="text-xs text-muted-foreground block">On Hand</span>
              <span className="text-base font-bold font-mono">
                {parseFloat(balance.quantityOnHand).toFixed(4)}
              </span>
            </div>
            <div className="bg-card border rounded p-2 text-center">
              <span className="text-xs text-muted-foreground block">Reserved</span>
              <span className="text-base font-bold font-mono text-amber-600">
                {parseFloat(balance.quantityReserved).toFixed(4)}
              </span>
            </div>
            <div className="bg-card border rounded p-2 text-center">
              <span className="text-xs text-muted-foreground block">Sellable Available</span>
              <span className="text-base font-bold font-mono text-emerald-600">
                {parseFloat(balance.quantityAvailable).toFixed(4)}
              </span>
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex border-b gap-4 text-sm font-medium">
          <button
            type="button"
            className={`pb-2 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'locations'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('locations')}
          >
            <MapPin className="w-4 h-4" />
            Bin Locations ({locations.length || (balance.locationCode ? 1 : 0)})
          </button>

          <button
            type="button"
            className={`pb-2 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'batches'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('batches')}
          >
            <Calendar className="w-4 h-4" />
            Batches & Lots ({batches.length || (balance.batchNumber ? 1 : 0)})
          </button>

          <button
            type="button"
            className={`pb-2 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'serials'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('serials')}
          >
            <Hash className="w-4 h-4" />
            Serial Numbers ({serials.length})
          </button>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto min-h-[220px]">
          {activeTab === 'locations' && (
            <div className="border rounded-md overflow-hidden bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="text-xs">
                    <TableHead>Location / Bin</TableHead>
                    <TableHead className="text-right">On Hand</TableHead>
                    <TableHead className="text-right">Reserved</TableHead>
                    <TableHead className="text-right">Available</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {locations.length > 0 ? (
                    locations.map((loc) => (
                      <TableRow key={loc.locationId} className="text-xs">
                        <TableCell>
                          <div className="font-semibold font-mono">{loc.locationCode}</div>
                          {loc.locationName && (
                            <div className="text-muted-foreground text-[11px]">{loc.locationName}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {parseFloat(loc.quantityOnHand).toFixed(4)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-amber-600">
                          {parseFloat(loc.quantityReserved).toFixed(4)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-emerald-600 font-bold">
                          {parseFloat(loc.quantityAvailable).toFixed(4)}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : balance.locationCode ? (
                    <TableRow className="text-xs">
                      <TableCell className="font-semibold font-mono">{balance.locationCode}</TableCell>
                      <TableCell className="text-right font-mono font-medium">
                        {parseFloat(balance.quantityOnHand).toFixed(4)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-amber-600">
                        {parseFloat(balance.quantityReserved).toFixed(4)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-emerald-600 font-bold">
                        {parseFloat(balance.quantityAvailable).toFixed(4)}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-muted-foreground text-xs">
                        Stock is held in general warehouse area (no specific bin assigned).
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {activeTab === 'batches' && (
            <div className="border rounded-md overflow-hidden bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="text-xs">
                    <TableHead>Batch / Lot #</TableHead>
                    <TableHead>Expiry Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">On Hand</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {batches.length > 0 ? (
                    batches.map((b) => (
                      <TableRow key={b.batchId} className="text-xs">
                        <TableCell className="font-mono font-medium">{b.batchNumber}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {b.expiryDate ? new Date(b.expiryDate).toLocaleDateString() : '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {b.stockStatus}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold">
                          {parseFloat(b.quantityOnHand).toFixed(4)}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : balance.batchNumber ? (
                    <TableRow className="text-xs">
                      <TableCell className="font-mono font-medium">{balance.batchNumber}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {balance.expiryDate ? new Date(balance.expiryDate).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {balance.stockStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold">
                        {parseFloat(balance.quantityOnHand).toFixed(4)}
                      </TableCell>
                    </TableRow>
                  ) : (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-muted-foreground text-xs">
                        No batch or lot numbers tracked for this stock record.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {activeTab === 'serials' && (
            <div className="border rounded-md overflow-hidden bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="text-xs">
                    <TableHead>Serial Number</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Bin Location</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {serials.length > 0 ? (
                    serials.map((s) => (
                      <TableRow key={s.id} className="text-xs">
                        <TableCell className="font-mono font-medium">{s.serialNumber}</TableCell>
                        <TableCell>
                          <Badge
                            className={
                              s.status === 'IN_STOCK'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : s.status === 'RESERVED'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : 'bg-muted text-muted-foreground'
                            }
                          >
                            {s.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-muted-foreground">
                          {s.locationCode || '—'}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-6 text-muted-foreground text-xs">
                        No individual serial numbers tracked for this item.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2 flex justify-between sm:justify-between items-center">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>

          {onRelocate && (
            <Button
              variant="default"
              size="sm"
              onClick={() => {
                onRelocate(balance);
                onClose();
              }}
            >
              <ArrowRightLeft className="w-3.5 h-3.5 mr-1.5" />
              Relocate Bin Location
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

