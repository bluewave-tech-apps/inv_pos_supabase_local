/**
 * Goods Receiving Lines Table Component
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/receiving/GoodsReceivingLinesTable
 */

import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ShieldAlert, ShieldCheck, Box, Barcode, AlertTriangle, PackagePlus, Link2 } from 'lucide-react';
import type { ReceivingLineState } from '../../stores/purchase-receive.store';

interface GoodsReceivingLinesTableProps {
  lines: ReceivingLineState[];
  onQuantityChange?: (index: number, quantity: string) => void;
  onPriceChange?: (index: number, price: string) => void;
  onOpenTrackingModal?: (index: number) => void;
  onOpenInspectionModal?: (index: number) => void;
  onOpenAssociateInventoryModal?: (index: number) => void;
  isReadOnly?: boolean;
}

export const GoodsReceivingLinesTable: React.FC<GoodsReceivingLinesTableProps> = ({
  lines,
  onQuantityChange,
  onPriceChange,
  onOpenTrackingModal,
  onOpenInspectionModal,
  onOpenAssociateInventoryModal,
  isReadOnly = false,
}) => {
  return (
    <div className="rounded-md border bg-card shadow-sm">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-12 text-center">#</TableHead>
              <TableHead className="min-w-[200px]">Product / Item</TableHead>
              <TableHead className="text-right">Ordered (Base)</TableHead>
              <TableHead className="text-right">Remaining (Base)</TableHead>
              <TableHead className="w-40 text-center">Receiving UOM</TableHead>
              <TableHead className="w-32 text-right">Received Qty</TableHead>
              <TableHead className="text-right">Received (Base)</TableHead>
              <TableHead className="w-36 text-right">Delivery Price</TableHead>
              <TableHead className="text-center">Inspection & Status</TableHead>
              <TableHead className="w-24 text-center">Tracking</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-32 text-center text-muted-foreground">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Box className="h-8 w-8 text-muted-foreground/60" />
                    <p>No PO lines loaded for receiving.</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              lines.map((line, index) => {
                const isOverRemaining =
                  Number(line.receivedBaseQuantity) > Number(line.remainingBaseQuantity);
                const hasTracking = line.trackingItems && line.trackingItems.length > 0;

                return (
                  <TableRow
                    key={line.purchaseOrderLineId || index}
                    className="hover:bg-muted/30 transition-colors"
                  >
                    <TableCell className="text-center font-medium text-muted-foreground">
                      {line.lineNumber}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-foreground">{line.productName}</span>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="font-mono">SKU: {line.sku}</span>
                          {line.inventoryItemId ? (
                            <Badge
                              variant="outline"
                              className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px] py-0 px-1.5 font-mono gap-1"
                            >
                              <Link2 className="h-2.5 w-2.5" />
                              {line.inventoryCode || `INV #${line.inventoryItemId}`}
                            </Badge>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className="bg-amber-500/10 text-amber-600 border-amber-500/40 text-[10px] py-0 px-1.5 gap-1"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Missing Inventory Item
                              </Badge>
                              {!isReadOnly && onOpenAssociateInventoryModal && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-5 px-1.5 text-[10px] border-amber-500/50 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 gap-1"
                                  onClick={() => onOpenAssociateInventoryModal(index)}
                                >
                                  <PackagePlus className="h-2.5 w-2.5" />
                                  Link / Add Item
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {Number(line.orderedBaseQuantity).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 4,
                      })}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm font-medium text-blue-600">
                      {Number(line.remainingBaseQuantity).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 4,
                      })}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center">
                        <span className="text-sm font-medium">{line.receivingUomName}</span>
                        <span className="text-[11px] text-muted-foreground">
                          (×{Number(line.conversionFactorSnapshot).toFixed(2)})
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {isReadOnly ? (
                        <span className="font-mono text-sm font-medium">
                          {line.receivedQuantity}
                        </span>
                      ) : (
                        <div className="flex flex-col items-end gap-1">
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            value={line.receivedQuantity}
                            onChange={(e) => onQuantityChange?.(index, e.target.value)}
                            className={`h-8 w-28 text-right font-mono text-sm ${
                              isOverRemaining ? 'border-red-500 focus-visible:ring-red-500' : ''
                            }`}
                          />
                          {isOverRemaining && (
                            <span className="flex items-center gap-1 text-[10px] text-red-500 font-medium">
                              <AlertTriangle className="h-3 w-3" /> Exceeds balance
                            </span>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm font-bold">
                      {Number(line.receivedBaseQuantity).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 4,
                      })}
                    </TableCell>
                    <TableCell className="text-right">
                      {isReadOnly ? (
                        <span className="font-mono text-sm">
                          {Number(line.actualSupplierPriceBase).toFixed(2)}
                        </span>
                      ) : (
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.actualSupplierPriceBase}
                          onChange={(e) => onPriceChange?.(index, e.target.value)}
                          className="h-8 w-28 text-right font-mono text-sm ml-auto"
                        />
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center gap-1">
                        {line.isInspectionRequired ? (
                          <Badge
                            variant="outline"
                            className="bg-amber-500/10 text-amber-600 border-amber-300 gap-1 text-xs"
                          >
                            <ShieldAlert className="h-3 w-3" /> Inspection Req.
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-emerald-500/10 text-emerald-600 border-emerald-300 gap-1 text-xs"
                          >
                            <ShieldCheck className="h-3 w-3" /> Accepted
                          </Badge>
                        )}
                        {onOpenInspectionModal && !isReadOnly && line.isInspectionRequired && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 text-xs text-blue-600 hover:text-blue-700 p-0"
                            onClick={() => onOpenInspectionModal(index)}
                          >
                            Classify QA
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      {onOpenTrackingModal ? (
                        <Button
                          variant={hasTracking ? 'secondary' : 'outline'}
                          size="sm"
                          disabled={!line.inventoryItemId}
                          title={
                            !line.inventoryItemId
                              ? 'Associate an Inventory Item first to enter batch/serial tracking'
                              : 'Add or edit batch/serial numbers'
                          }
                          className="h-8 px-2 text-xs gap-1"
                          onClick={() => onOpenTrackingModal(index)}
                        >
                          <Barcode className="h-3.5 w-3.5" />
                          {hasTracking ? `${line.trackingItems.length}` : 'Add'}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

