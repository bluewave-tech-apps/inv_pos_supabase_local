/**
 * Warehouse Routing Breakdown Drawer / Detail Dialog
 * Feature: 007-stock-balance-engine (US2 / T020)
 */

import React from 'react';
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
import { Warehouse, ArrowUpRight, ShieldCheck } from 'lucide-react';
import type { ItemStoreAvailability } from '../../types/stock-balance.types';

interface WarehouseRoutingBreakdownProps {
  item: ItemStoreAvailability | null;
  isOpen: boolean;
  onClose: () => void;
  storeName?: string;
}

export function WarehouseRoutingBreakdown({
  item,
  isOpen,
  onClose,
  storeName,
}: WarehouseRoutingBreakdownProps) {
  if (!item) return null;

  const totalAvailableNum = parseFloat(item.totalStoreAvailable) || 1;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-primary" />
            <DialogTitle>Warehouse Routing Breakdown</DialogTitle>
          </div>
          <DialogDescription>
            Multi-warehouse sellable inventory allocation priorities for{' '}
            <span className="font-mono font-semibold text-foreground">{item.inventoryCode}</span>
            {storeName && <> at <span className="font-semibold text-foreground">{storeName}</span></>}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Item High-Level Metric Tiles */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 bg-muted/40 rounded-lg border">
              <span className="text-[11px] text-muted-foreground uppercase font-medium">
                Total Available
              </span>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                {parseFloat(item.totalStoreAvailable).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </p>
            </div>

            <div className="p-3 bg-muted/40 rounded-lg border">
              <span className="text-[11px] text-muted-foreground uppercase font-medium">
                Physical On-Hand
              </span>
              <p className="text-xl font-bold text-foreground">
                {parseFloat(item.totalStoreOnHand).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </p>
            </div>

            <div className="p-3 bg-muted/40 rounded-lg border">
              <span className="text-[11px] text-muted-foreground uppercase font-medium">
                Reserved Quantity
              </span>
              <p className="text-xl font-bold text-muted-foreground">
                {parseFloat(item.totalStoreReserved).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </p>
            </div>
          </div>

          {/* Breakdown Table */}
          <div className="border rounded-md overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-20">Priority</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">On-Hand</TableHead>
                  <TableHead className="text-right">Reserved</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead className="text-right w-24">Share</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {item.warehouseBreakdown?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-6 text-muted-foreground text-xs">
                      No active warehouse balances contributing stock.
                    </TableCell>
                  </TableRow>
                ) : (
                  item.warehouseBreakdown?.map((wh) => {
                    const whAvail = parseFloat(wh.quantityAvailable);
                    const sharePercent = totalAvailableNum > 0
                      ? ((whAvail / totalAvailableNum) * 100).toFixed(1)
                      : '0.0';

                    return (
                      <TableRow key={wh.warehouseId} className="hover:bg-muted/30">
                        <TableCell>
                          <Badge variant="outline" className="text-xs font-mono">
                            #{wh.priority}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs">
                            <span className="font-medium text-foreground">{wh.warehouseName}</span>
                            <span className="text-muted-foreground ml-1.5 font-mono">
                              ({wh.warehouseCode})
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {parseFloat(wh.quantityOnHand).toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground">
                          {parseFloat(wh.quantityReserved).toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {whAvail.toFixed(2)}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground">
                          {sharePercent}%
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

