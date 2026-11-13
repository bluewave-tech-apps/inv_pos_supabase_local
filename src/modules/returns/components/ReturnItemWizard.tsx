/**
 * Invoice Search, Condition Selector & Return Item Wizard
 * Feature: 010-transactions-management (US4: T038)
 */

import React, { useState } from 'react';
import { RotateCcw, ShieldCheck, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import type { ReturnCondition, ReturnDisposition } from '../schemas/returns.schema';

interface ReturnItemWizardProps {
  invoice: {
    id: string;
    invoiceNumber: string;
    branchId: string;
    warehouseId: string;
    customerName: string;
    lines: Array<{
      id: string;
      inventoryItemId: string;
      itemName: string;
      itemSku: string;
      warehouseId: string;
      quantity: string;
      returnedQuantity: string;
      returnableQuantity: string;
      unitPrice: string;
      isGiftLine?: boolean;
    }>;
  };
  isSubmitting: boolean;
  onSubmitReturn: (payload: {
    salesInvoiceId: string;
    branchId: string;
    refundMode: 'STORE_CREDIT' | 'CASH_REFUND' | 'BANK_REFUND' | 'REPLACE_EXCHANGE';
    lines: Array<{
      salesInvoiceLineId: string;
      inventoryItemId: string;
      quantity: string;
      condition: ReturnCondition;
      disposition: ReturnDisposition;
      destinationWarehouseId: string;
      reasonNotes?: string;
    }>;
  }) => Promise<void>;
}

export function ReturnItemWizard({
  invoice,
  isSubmitting,
  onSubmitReturn,
}: ReturnItemWizardProps) {
  const [refundMode, setRefundMode] = useState<
    'STORE_CREDIT' | 'CASH_REFUND' | 'BANK_REFUND' | 'REPLACE_EXCHANGE'
  >('STORE_CREDIT');

  const [selectedLines, setSelectedLines] = useState<
    Record<
      string,
      {
        returnQty: string;
        condition: ReturnCondition;
        disposition: ReturnDisposition;
        reasonNotes: string;
      }
    >
  >({});

  const updateLineState = (
    lineId: string,
    patch: Partial<{
      returnQty: string;
      condition: ReturnCondition;
      disposition: ReturnDisposition;
      reasonNotes: string;
    }>
  ) => {
    setSelectedLines((prev) => {
      const cur = prev[lineId] || {
        returnQty: '0',
        condition: 'GOOD' as ReturnCondition,
        disposition: 'RESTOCK_SELLABLE' as ReturnDisposition,
        reasonNotes: '',
      };
      const next = { ...cur, ...patch };
      if (next.condition !== 'GOOD' && next.disposition === 'RESTOCK_SELLABLE') {
        next.disposition =
          next.condition === 'QUARANTINE' || next.condition === 'EXPIRED'
            ? 'MOVE_TO_QUARANTINE'
            : 'RESTOCK_DAMAGED';
      }
      return { ...prev, [lineId]: next };
    });
  };

  const activeReturnLines = invoice.lines
    .map((line) => {
      const st = selectedLines[line.id];
      const qty = Number(st?.returnQty || '0');
      if (qty <= 0) return null;
      return {
        salesInvoiceLineId: line.id,
        inventoryItemId: line.inventoryItemId,
        quantity: st.returnQty,
        condition: st.condition,
        disposition: st.disposition,
        destinationWarehouseId: line.warehouseId || invoice.warehouseId,
        reasonNotes: st.reasonNotes || undefined,
      };
    })
    .filter(Boolean) as Array<{
    salesInvoiceLineId: string;
    inventoryItemId: string;
    quantity: string;
    condition: ReturnCondition;
    disposition: ReturnDisposition;
    destinationWarehouseId: string;
    reasonNotes?: string;
  }>;

  return (
    <Card>
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-primary" />
            Return Merchandise Inspection — Invoice {invoice.invoiceNumber}
          </CardTitle>
          <Badge variant="outline">Customer: {invoice.customerName}</Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        <div className="space-y-3">
          {invoice.lines.map((line) => {
            const st = selectedLines[line.id] || {
              returnQty: '0',
              condition: 'GOOD' as ReturnCondition,
              disposition: 'RESTOCK_SELLABLE' as ReturnDisposition,
              reasonNotes: '',
            };
            const maxReturnable = Number(line.returnableQuantity);

            return (
              <div
                key={line.id}
                className="p-3 rounded-lg border bg-muted/20 grid grid-cols-12 gap-3 items-end"
              >
                <div className="col-span-3">
                  <div className="font-medium text-xs flex items-center gap-1.5">
                    <span>{line.itemName}</span>
                    {line.isGiftLine && (
                      <Badge variant="secondary" className="text-[9px] py-0 px-1">
                        FREE GIFT
                      </Badge>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground">
                    {line.itemSku} • Sold: {Number(line.quantity).toFixed(0)} | Returnable:{' '}
                    <strong>{maxReturnable.toFixed(0)}</strong>
                  </div>
                </div>

                <div className="col-span-2">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Return Qty (max {maxReturnable.toFixed(0)})
                  </label>
                  <Input
                    type="number"
                    min="0"
                    max={maxReturnable}
                    step="1"
                    disabled={maxReturnable <= 0}
                    value={st.returnQty}
                    onChange={(e) =>
                      updateLineState(line.id, { returnQty: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                </div>

                <div className="col-span-2">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Condition *
                  </label>
                  <select
                    value={st.condition}
                    onChange={(e) =>
                      updateLineState(line.id, {
                        condition: e.target.value as ReturnCondition,
                      })
                    }
                    className="w-full h-8 rounded border bg-background px-2 text-xs"
                  >
                    <option value="GOOD">Good / Unopened</option>
                    <option value="DAMAGED">Damaged</option>
                    <option value="DEFECTIVE">Defective</option>
                    <option value="QUARANTINE">Quarantine</option>
                    <option value="EXPIRED">Expired</option>
                    <option value="MISSING_PARTS">Missing Parts</option>
                  </select>
                </div>

                <div className="col-span-3">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Warehouse Disposition *
                  </label>
                  <select
                    value={st.disposition}
                    onChange={(e) =>
                      updateLineState(line.id, {
                        disposition: e.target.value as ReturnDisposition,
                      })
                    }
                    className="w-full h-8 rounded border bg-background px-2 text-xs"
                  >
                    {st.condition === 'GOOD' && (
                      <option value="RESTOCK_SELLABLE">Restock Sellable (AVAILABLE)</option>
                    )}
                    <option value="RESTOCK_DAMAGED">Route to Damaged Stock (DAMAGED)</option>
                    <option value="MOVE_TO_QUARANTINE">Move to Quarantine (QUARANTINED)</option>
                    <option value="RETURN_TO_SUPPLIER">Block for Supplier Return (BLOCKED)</option>
                    <option value="WRITE_OFF_PENDING">Write-Off Pending</option>
                    <option value="SCRAP_AFTER_APPROVAL">Scrap After Approval</option>
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="text-[11px] text-muted-foreground block mb-1">
                    Reason / Notes
                  </label>
                  <Input
                    placeholder="Inspection notes..."
                    value={st.reasonNotes}
                    onChange={(e) =>
                      updateLineState(line.id, { reasonNotes: e.target.value })
                    }
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-4 border-t">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium">Settlement Mode:</label>
            <select
              value={refundMode}
              onChange={(e) => setRefundMode(e.target.value as any)}
              className="h-9 rounded-md border bg-background px-3 text-xs"
            >
              <option value="STORE_CREDIT">Issue Customer Store Credit Note</option>
              <option value="CASH_REFUND">Cash Refund</option>
              <option value="BANK_REFUND">Bank Transfer Refund</option>
              <option value="REPLACE_EXCHANGE">Apply to Product Exchange</option>
            </select>
          </div>

          <Button
            disabled={isSubmitting || activeReturnLines.length === 0}
            onClick={() =>
              onSubmitReturn({
                salesInvoiceId: invoice.id,
                branchId: invoice.branchId,
                refundMode,
                lines: activeReturnLines,
              })
            }
          >
            <ShieldCheck className="w-4 h-4 mr-1.5" />
            {isSubmitting ? 'Posting Return...' : 'Inspect & Post Sales Return'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

