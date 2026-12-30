/**
 * Picking & Packing Verification View Component
 * Feature: 016-sales-management (T038)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { formatLocaleNumber } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';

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
  const { t, i18n } = useTranslation('sales');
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
            {t('fulfillment.picking.title', { warehouseName: fulfillment.warehouseName })}
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('fulfillment.picking.invariantHint')}
          </p>
        </div>
        <Badge variant="outline">
          {translateSalesEnum(t, 'fulfillmentStatus', fulfillment.status)}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('fulfillment.picking.colItemSku')}</TableHead>
              <TableHead className="text-end">{t('fulfillment.picking.colRequested')}</TableHead>
              <TableHead className="text-end">{t('fulfillment.picking.colPicked')}</TableHead>
              <TableHead className="text-end">{t('fulfillment.picking.colPacked')}</TableHead>
              <TableHead className="text-end">{t('fulfillment.picking.colDispatched')}</TableHead>
              <TableHead className="text-end w-40">{t('fulfillment.picking.colVerifyQty')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(fulfillment.lines || []).map((line: any) => (
              <TableRow key={line.id}>
                <TableCell>
                  <div className="font-medium">{line.itemName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{line.itemSku}</div>
                </TableCell>
                <TableCell className="text-end font-mono">
                  {formatLocaleNumber(line.requestedQuantity, i18n.language)}
                </TableCell>
                <TableCell className="text-end font-mono">
                  {formatLocaleNumber(line.pickedQuantity, i18n.language)}
                </TableCell>
                <TableCell className="text-end font-mono">
                  {formatLocaleNumber(line.packedQuantity, i18n.language)}
                </TableCell>
                <TableCell className="text-end font-mono">
                  {formatLocaleNumber(line.dispatchedQuantity, i18n.language)}
                </TableCell>
                <TableCell className="text-end">
                  <Input
                    type="number"
                    step="0.0001"
                    min="0"
                    disabled={!canPick && !canPack}
                    value={quantities[line.id] ?? line.requestedQuantity}
                    onChange={(e) =>
                      setQuantities((prev) => ({ ...prev, [line.id]: e.target.value }))
                    }
                    className="h-8 text-end font-mono"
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
              <ScanBarcode className="w-4 h-4 me-2" />
              {t('fulfillment.picking.confirmPicking')}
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
              <PackageCheck className="w-4 h-4 me-2" />
              {t('fulfillment.picking.verifyPacking')}
            </Button>
          )}
          {canDispatch && (
            <Button disabled={isBusy} onClick={onOpenDispatch}>
              <Truck className="w-4 h-4 me-2" />
              {t('fulfillment.picking.dispatchGoodsIssue')}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
