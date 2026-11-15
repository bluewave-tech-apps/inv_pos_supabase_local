/**
 * Picking & Packing Verification View Component
 * Feature: 016-sales-management (T038)
 */

import React, { useState } from 'react';
import { PackageCheck, ScanBarcode, Truck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface PickingPackingViewProps {
  fulfillment: any;
  isBusy?: boolean;
  onSavePicking: (lines: Array<{ fulfillmentLineId: string; pickedQuantity: string }>) => Promise<void>;
  onVerifyPacking: (lines: Array<{ fulfillmentLineId: string; packedQuantity: string }>) => Promise<void>;
  onOpenDispatch: () => void;
}

export function PickingPackingView({
  fulfillment,
  isBusy,
  onSavePicking,
  onVerifyPacking,
  onOpenDispatch,
}: PickingPackingViewProps) {
  const [quantities, setQuantities] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const l of fulfillment.lines || []) {
      init[l.id] =
        fulfillment.status === 'PENDING'
          ? l.requestedQuantity
          : fulfillment.status === 'PICKING'
            ? l.pickedQuantity
            : l.packedQuantity;
    }
    return init;
  });

  const canPick = fulfillment.status === 'PENDING' || fulfillment.status === 'PICKING';
  const canPack = fulfillment.status === 'PICKING' || fulfillment.status === 'PACKED';
  const canDispatch = fulfillment.status === 'PACKED';

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">
            Warehouse Fulfillment Lines ({fulfillment.warehouseName})
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            Invariant enforced: Dispatched &le; Packed &le; Picked &le; Requested
          </p>
        </div>
        <Badge variant="outline">{fulfillment.status}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item / SKU</TableHead>
              <TableHead className="text-right">Requested</TableHead>
              <TableHead className="text-right">Picked</TableHead>
              <TableHead className="text-right">Packed</TableHead>
              <TableHead className="text-right">Dispatched</TableHead>
              <TableHead className="text-right w-40">Verify Qty</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(fulfillment.lines || []).map((line: any) => (
              <TableRow key={line.id}>
                <TableCell>
                  <div className="font-medium">{line.itemName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{line.itemSku}</div>
                </TableCell>
                <TableCell className="text-right font-mono">{line.requestedQuantity}</TableCell>
                <TableCell className="text-right font-mono">{line.pickedQuantity}</TableCell>
                <TableCell className="text-right font-mono">{line.packedQuantity}</TableCell>
                <TableCell className="text-right font-mono">{line.dispatchedQuantity}</TableCell>
                <TableCell className="text-right">
                  <Input
                    type="number"
                    step="0.0001"
                    min="0"
                    disabled={!canPick && !canPack}
                    value={quantities[line.id] ?? line.requestedQuantity}
                    onChange={(e) =>
                      setQuantities((prev) => ({ ...prev, [line.id]: e.target.value }))
                    }
                    className="h-8 text-right font-mono"
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="flex flex-wrap justify-end gap-2">
          {canPick && (
            <Button
              variant="outline"
              disabled={isBusy}
              onClick={() =>
                onSavePicking(
                  (fulfillment.lines || []).map((l: any) => ({
                    fulfillmentLineId: l.id,
                    pickedQuantity: quantities[l.id] ?? l.requestedQuantity,
                  }))
                )
              }
            >
              <ScanBarcode className="w-4 h-4 mr-2" />
              Confirm Picking
            </Button>
          )}
          {canPack && (
            <Button
              variant="secondary"
              disabled={isBusy}
              onClick={() =>
                onVerifyPacking(
                  (fulfillment.lines || []).map((l: any) => ({
                    fulfillmentLineId: l.id,
                    packedQuantity: quantities[l.id] ?? l.pickedQuantity,
                  }))
                )
              }
            >
              <PackageCheck className="w-4 h-4 mr-2" />
              Verify Packing
            </Button>
          )}
          {canDispatch && (
            <Button disabled={isBusy} onClick={onOpenDispatch}>
              <Truck className="w-4 h-4 mr-2" />
              Dispatch Goods Issue
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
