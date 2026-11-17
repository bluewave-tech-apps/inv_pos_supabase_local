import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  RotateCcw,
  ArrowLeftRight,
  CheckCircle2,
  ShieldAlert,
  KeyRound,
  PackagePlus,
  Printer,
} from 'lucide-react';
import { RefundReceiptTemplate } from '@/modules/refunds/components/blocks/RefundReceiptTemplate';
import type { RefundRequestDTO } from '@/modules/refunds/types/refund.types';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { lookupPOSProductsServerFn } from '../api/pos-checkout.api';
import {
  approvePosReturnServerFn,
  executePosReturnServerFn,
  listPosReturnsServerFn,
  lookupInvoiceForReturnServerFn,
} from '../api/pos-returns.api';

type ReturnCondition =
  | 'GOOD'
  | 'DAMAGED'
  | 'DEFECTIVE'
  | 'QUARANTINE'
  | 'EXPIRED'
  | 'MISSING_PARTS';

type ReturnDisposition =
  | 'RESTOCK_SELLABLE'
  | 'RESTOCK_DAMAGED'
  | 'MOVE_TO_QUARANTINE'
  | 'RETURN_TO_SUPPLIER'
  | 'WRITE_OFF_PENDING'
  | 'SCRAP_AFTER_APPROVAL';

type RefundMethod =
  | 'CASH'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'MOBILE_WALLET'
  | 'STORE_CREDIT'
  | 'GIFT_CARD'
  | 'OTHER';

interface LineSelectionState {
  selected: boolean;
  quantityReturned: string;
  condition: ReturnCondition;
  disposition: ReturnDisposition;
  reasonNotes: string;
}

export interface PosReturnExchangeWorkbenchProps {
  terminalId: string;
  posSessionId: string;
  registerSessionId?: string | null;
  defaultWarehouseId: string;
  returnWindowDays?: number;
  maxCashierRefundAmount?: number;
  maxRefundWithoutApproval?: number;
}

const DEFAULT_DISPOSITION_BY_CONDITION: Record<ReturnCondition, ReturnDisposition> = {
  GOOD: 'RESTOCK_SELLABLE',
  DAMAGED: 'RESTOCK_DAMAGED',
  DEFECTIVE: 'MOVE_TO_QUARANTINE',
  QUARANTINE: 'MOVE_TO_QUARANTINE',
  EXPIRED: 'WRITE_OFF_PENDING',
  MISSING_PARTS: 'RESTOCK_DAMAGED',
};

export function PosReturnExchangeWorkbench({
  terminalId,
  posSessionId,
  registerSessionId,
  defaultWarehouseId,
  returnWindowDays = 30,
  maxCashierRefundAmount = 1000,
  maxRefundWithoutApproval = 500,
}: PosReturnExchangeWorkbenchProps) {
  const queryClient = useQueryClient();
  const { hasAnyPermission } = useAuthorization();
  const canCashRefund = hasAnyPermission(['pos.refund.cash', 'refunds.payment.process_cash']);
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [lineStates, setLineStates] = useState<Record<string, LineSelectionState>>({});
  const [refundMethod, setRefundMethod] = useState<RefundMethod>('CASH');
  const [giftCardNumber, setGiftCardNumber] = useState('');
  const [returnReason, setReturnReason] = useState('Customer POS return');

  // Exchange mode state
  const [isExchangeMode, setIsExchangeMode] = useState(false);
  const [exSearch, setExSearch] = useState('');
  const [exchangeCart, setExchangeCart] = useState<
    Array<{
      inventoryItemId: string;
      name: string;
      unitOfMeasureId: string;
      quantity: string;
      unitPrice: string;
    }>
  >([]);

  // Inline Supervisor PIN Override
  const [usePinOverride, setUsePinOverride] = useState(false);
  const [supervisorEmpId, setSupervisorEmpId] = useState('');
  const [supervisorPin, setSupervisorPin] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);
  const [lastRefundReceipt, setLastRefundReceipt] = useState<RefundRequestDTO | null>(null);
  const [receiptVariant, setReceiptVariant] = useState<'thermal' | 'a4'>('thermal');
  const [receiptLocale, setReceiptLocale] = useState<'en' | 'ar'>('en');

  const lookupMutation = useMutation({
    mutationFn: (q: string) => lookupInvoiceForReturnServerFn({ data: { query: q } }),
    onSuccess: (inv) => {
      setStatusError(null);
      const next: Record<string, LineSelectionState> = {};
      for (const l of inv.lines) {
        next[l.salesInvoiceLineId] = {
          selected: Number(l.remainingQuantity) > 0,
          quantityReturned: Number(l.remainingQuantity) > 0 ? '1' : '0',
          condition: 'GOOD',
          disposition: 'RESTOCK_SELLABLE',
          reasonNotes: '',
        };
      }
      setLineStates(next);
    },
    onError: (err) => {
      setStatusError(err instanceof Error ? err.message : 'Invoice lookup failed.');
    },
  });

  const { data: recentReturns = [] } = useQuery({
    queryKey: ['pos-recent-returns'],
    queryFn: () => listPosReturnsServerFn({ data: { limit: 25 } }),
  });

  const { data: exProducts = [] } = useQuery({
    queryKey: ['pos-exchange-products', defaultWarehouseId, exSearch],
    enabled: Boolean(isExchangeMode && defaultWarehouseId && exSearch.trim().length > 0),
    queryFn: () =>
      lookupPOSProductsServerFn({
        data: { warehouseId: defaultWarehouseId, search: exSearch.trim(), limit: 10 },
      }),
  });

  const invoice = lookupMutation.data ?? null;

  const estimatedReturnCredit = useMemo(() => {
    if (!invoice) return 0;
    let total = 0;
    for (const l of invoice.lines) {
      const st = lineStates[l.salesInvoiceLineId];
      if (!st?.selected) continue;
      const req = Number(st.quantityReturned || 0);
      const sold = Number(l.soldQuantity || 0);
      if (sold > 0 && req > 0) {
        total += (Number(l.lineTotal) * req) / sold;
      }
    }
    return total;
  }, [invoice, lineStates]);

  const exchangeTotal = useMemo(
    () =>
      exchangeCart.reduce(
        (sum, it) => sum + Number(it.quantity || 0) * Number(it.unitPrice || 0),
        0
      ),
    [exchangeCart]
  );

  const submitReturnMutation = useMutation({
    mutationFn: (submitOnlyForApproval: boolean) => {
      if (!invoice) throw new Error('Look up an invoice first.');
      if (!terminalId || !posSessionId) {
        throw new Error('Active POS terminal and OPEN operating session required.');
      }
      const chosenLines = invoice.lines
        .filter((l) => lineStates[l.salesInvoiceLineId]?.selected)
        .map((l) => {
          const st = lineStates[l.salesInvoiceLineId];
          return {
            salesInvoiceLineId: l.salesInvoiceLineId,
            quantityReturned: st.quantityReturned,
            condition: st.condition,
            disposition: st.disposition,
            destinationWarehouseId: defaultWarehouseId || l.warehouseId,
            reasonNotes: st.reasonNotes || returnReason,
          };
        });

      if (chosenLines.length === 0) {
        throw new Error('Select at least one invoice line to return.');
      }

      return executePosReturnServerFn({
        data: {
          posTerminalId: terminalId,
          posSessionId,
          registerSessionId: registerSessionId ?? null,
          originalSalesInvoiceId: invoice.id,
          lines: chosenLines,
          refundMethod,
          giftCardNumber: refundMethod === 'GIFT_CARD' ? giftCardNumber.trim() : null,
          idempotencyKey: `POS-RET-${invoice.id}-${Date.now()}`,
          returnReason: returnReason.trim() || 'Customer POS return',
          supervisorEmployeeId:
            usePinOverride && supervisorEmpId.trim() ? supervisorEmpId.trim() : null,
          supervisorPin: usePinOverride && supervisorPin.trim() ? supervisorPin.trim() : null,
          overrideReason: overrideReason.trim() || null,
          exchangeItems:
            isExchangeMode && exchangeCart.length > 0
              ? exchangeCart.map((ex) => ({
                  inventoryItemId: ex.inventoryItemId,
                  warehouseId: defaultWarehouseId,
                  unitOfMeasureId: ex.unitOfMeasureId,
                  quantity: ex.quantity,
                  unitPrice: ex.unitPrice,
                }))
              : undefined,
          submitOnlyForApproval,
        },
      });
    },
    onSuccess: (res) => {
      setStatusError(null);
      const unifiedRefund = (res as { refundRequest?: RefundRequestDTO | null }).refundRequest ?? null;
      if (unifiedRefund) {
        setLastRefundReceipt(unifiedRefund);
      }
      setStatusSuccess(
        res.status === 'SUBMITTED'
          ? `Return ${res.returnNumber}${unifiedRefund ? ` (${unifiedRefund.refundNumber})` : ''} submitted for approval (#${res.approvalId}).`
          : `Return ${res.returnNumber}${unifiedRefund ? ` (${unifiedRefund.refundNumber})` : ''} posted ($${res.totalRefundAmount}).`
      );
      queryClient.invalidateQueries({ queryKey: ['pos-recent-returns'] });
      if (invoice) lookupMutation.mutate(invoice.invoiceNumber);
    },
    onError: (err) => {
      setStatusSuccess(null);
      setStatusError(err instanceof Error ? err.message : 'Return failed.');
    },
  });

  const approveReturnMutation = useMutation({
    mutationFn: (salesReturnId: string) =>
      approvePosReturnServerFn({
        data: {
          salesReturnId,
          refundMethod,
          posTerminalId: terminalId,
          posSessionId,
          registerSessionId: registerSessionId ?? undefined,
        },
      }),
    onSuccess: (posted) => {
      setStatusError(null);
      setStatusSuccess(`Approved & posted return ${posted.returnNumber}.`);
      queryClient.invalidateQueries({ queryKey: ['pos-recent-returns'] });
    },
    onError: (err) => {
      setStatusError(err instanceof Error ? err.message : 'Failed to approve return.');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
        <Badge variant="outline" className="text-[10px]">
          Return Window: {returnWindowDays} days
        </Badge>
        <Badge variant="outline" className="text-[10px]">
          Max Cashier Refund: ${maxCashierRefundAmount}
        </Badge>
        <Badge variant="outline" className="text-[10px]">
          Unapproved Cap: ${maxRefundWithoutApproval}
        </Badge>
      </div>
      {statusError && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}
      {statusSuccess && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusSuccess}</span>
            </div>
            {lastRefundReceipt && (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setReceiptVariant((v) => (v === 'thermal' ? 'a4' : 'thermal'))}
                >
                  <Printer className="me-1 h-3 w-3" />
                  {receiptVariant === 'thermal' ? '80mm' : 'A4'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setReceiptLocale((l) => (l === 'en' ? 'ar' : 'en'))}
                >
                  {receiptLocale === 'en' ? 'العربية' : 'EN'}
                </Button>
              </div>
            )}
          </div>
          {lastRefundReceipt && (
            <RefundReceiptTemplate
              refund={lastRefundReceipt}
              variant={receiptVariant}
              locale={receiptLocale}
            />
          )}
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">1. Find Original POS Invoice</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Input
            placeholder="Enter Invoice Number or ID (e.g. INV-2026...)"
            className="max-w-md"
            value={invoiceQuery}
            onChange={(e) => setInvoiceQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && invoiceQuery.trim()) {
                lookupMutation.mutate(invoiceQuery.trim());
              }
            }}
          />
          <Button
            disabled={!invoiceQuery.trim() || lookupMutation.isPending}
            onClick={() => lookupMutation.mutate(invoiceQuery.trim())}
          >
            <Search className="mr-1.5 h-4 w-4" />
            {lookupMutation.isPending ? 'Searching...' : 'Find Invoice'}
          </Button>
          {invoice && (
            <div className="ml-auto flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline">{invoice.invoiceNumber}</Badge>
              <span>Customer: {invoice.customerName}</span>
              <span className="font-mono font-semibold">Total: ${invoice.grandTotal}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {invoice && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  2. Inspect Return Quantities & Disposition
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sel</TableHead>
                      <TableHead>Item</TableHead>
                      <TableHead>Returnable</TableHead>
                      <TableHead>Return Qty</TableHead>
                      <TableHead>Condition</TableHead>
                      <TableHead>Disposition</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoice.lines.map((line) => {
                      const st = lineStates[line.salesInvoiceLineId] ?? {
                        selected: false,
                        quantityReturned: '0',
                        condition: 'GOOD' as ReturnCondition,
                        disposition: 'RESTOCK_SELLABLE' as ReturnDisposition,
                        reasonNotes: '',
                      };
                      const remaining = Number(line.remainingQuantity);
                      return (
                        <TableRow key={line.salesInvoiceLineId}>
                          <TableCell>
                            <input
                              type="checkbox"
                              checked={st.selected}
                              disabled={remaining <= 0}
                              onChange={(e) =>
                                setLineStates((prev) => ({
                                  ...prev,
                                  [line.salesInvoiceLineId]: {
                                    ...st,
                                    selected: e.target.checked,
                                  },
                                }))
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <p className="text-xs font-medium">{line.itemName}</p>
                            <p className="text-[11px] text-muted-foreground font-mono">
                              {line.sku} · ${line.unitPrice}
                            </p>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {remaining.toFixed(2)} / {Number(line.soldQuantity).toFixed(2)}
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="0.01"
                              max={remaining}
                              step="1"
                              className="h-8 w-20 text-xs"
                              value={st.quantityReturned}
                              disabled={!st.selected}
                              onChange={(e) =>
                                setLineStates((prev) => ({
                                  ...prev,
                                  [line.salesInvoiceLineId]: {
                                    ...st,
                                    quantityReturned: e.target.value,
                                  },
                                }))
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <Select
                              value={st.condition}
                              onValueChange={(val) => {
                                const cond = val as ReturnCondition;
                                setLineStates((prev) => ({
                                  ...prev,
                                  [line.salesInvoiceLineId]: {
                                    ...st,
                                    condition: cond,
                                    disposition: DEFAULT_DISPOSITION_BY_CONDITION[cond],
                                  },
                                }));
                              }}
                            >
                              <SelectTrigger disabled={!st.selected} className="h-8 w-32 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="GOOD">GOOD</SelectItem>
                                <SelectItem value="DAMAGED">DAMAGED</SelectItem>
                                <SelectItem value="DEFECTIVE">DEFECTIVE</SelectItem>
                                <SelectItem value="QUARANTINE">QUARANTINE</SelectItem>
                                <SelectItem value="EXPIRED">EXPIRED</SelectItem>
                                <SelectItem value="MISSING_PARTS">MISSING_PARTS</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={st.disposition}
                              onValueChange={(val) =>
                                setLineStates((prev) => ({
                                  ...prev,
                                  [line.salesInvoiceLineId]: {
                                    ...st,
                                    disposition: val as ReturnDisposition,
                                  },
                                }))
                              }
                            >
                              <SelectTrigger disabled={!st.selected} className="h-8 w-40 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="RESTOCK_SELLABLE">RESTOCK_SELLABLE</SelectItem>
                                <SelectItem value="RESTOCK_DAMAGED">RESTOCK_DAMAGED</SelectItem>
                                <SelectItem value="MOVE_TO_QUARANTINE">MOVE_TO_QUARANTINE</SelectItem>
                                <SelectItem value="WRITE_OFF_PENDING">WRITE_OFF_PENDING</SelectItem>
                                <SelectItem value="RETURN_TO_SUPPLIER">RETURN_TO_SUPPLIER</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <PermissionGate anyOf={['pos.exchange.create', 'refunds.exchange.process']}>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ArrowLeftRight className="h-4 w-4 text-primary" />
                  Product Exchange (Optional)
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Label htmlFor="toggle-exchange" className="text-xs">
                    Enable Exchange
                  </Label>
                  <Switch
                    id="toggle-exchange"
                    checked={isExchangeMode}
                    onCheckedChange={setIsExchangeMode}
                  />
                </div>
              </CardHeader>
              {isExchangeMode && (
                <CardContent className="space-y-3">
                  <Input
                    placeholder="Search replacement product by SKU or name..."
                    value={exSearch}
                    onChange={(e) => setExSearch(e.target.value)}
                  />
                  {exProducts.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {exProducts.map((p) => (
                        <Button
                          key={p.inventoryItemId}
                          type="button"
                          variant="outline"
                          className="h-auto justify-between py-2 text-left text-xs"
                          onClick={() =>
                            setExchangeCart((prev) => [
                              ...prev,
                              {
                                inventoryItemId: p.inventoryItemId,
                                name: p.name,
                                unitOfMeasureId: p.unitOfMeasureId,
                                quantity: '1',
                                unitPrice: p.unitPrice,
                              },
                            ])
                          }
                        >
                          <span className="truncate font-medium">{p.name}</span>
                          <span className="ml-2 flex items-center gap-1 font-mono">
                            <PackagePlus className="h-3.5 w-3.5" /> ${p.unitPrice}
                          </span>
                        </Button>
                      ))}
                    </div>
                  )}
                  {exchangeCart.length > 0 && (
                    <div className="space-y-1.5 rounded-md border p-3">
                      {exchangeCart.map((ex, idx) => (
                        <div
                          key={`${ex.inventoryItemId}-${idx}`}
                          className="flex items-center justify-between text-xs"
                        >
                          <span>{ex.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono">
                              {ex.quantity} × ${ex.unitPrice}
                            </span>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-destructive"
                              onClick={() =>
                                setExchangeCart((prev) => prev.filter((_, i) => i !== idx))
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              )}
            </Card>
            </PermissionGate>
          </div>

          <div className="space-y-4 lg:col-span-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">3. Settlement & Authorization</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1 rounded-md bg-muted/50 p-3 text-xs">
                  <div className="flex justify-between">
                    <span>Estimated Return Credit</span>
                    <span className="font-mono font-semibold">
                      ${estimatedReturnCredit.toFixed(2)}
                    </span>
                  </div>
                  {isExchangeMode && (
                    <>
                      <div className="flex justify-between">
                        <span>Replacement Total</span>
                        <span className="font-mono font-semibold">
                          ${exchangeTotal.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t pt-1 font-semibold">
                        <span>Net Difference</span>
                        <span className="font-mono">
                          {(exchangeTotal - estimatedReturnCredit).toFixed(2)}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Refund Method</Label>
                  <Select
                    value={refundMethod}
                    onValueChange={(v) => setRefundMethod(v as RefundMethod)}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {canCashRefund && (
                        <SelectItem value="CASH">CASH (Register Drawer)</SelectItem>
                      )}
                      <SelectItem value="STORE_CREDIT">STORE_CREDIT</SelectItem>
                      <SelectItem value="CARD">CARD</SelectItem>
                      <SelectItem value="BANK_TRANSFER">BANK_TRANSFER</SelectItem>
                      <SelectItem value="MOBILE_WALLET">MOBILE_WALLET</SelectItem>
                      <SelectItem value="GIFT_CARD">GIFT_CARD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {refundMethod === 'GIFT_CARD' && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Gift Card Number</Label>
                    <Input
                      className="h-9 text-xs"
                      placeholder="GC-..."
                      value={giftCardNumber}
                      onChange={(e) => setGiftCardNumber(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">Return Reason</Label>
                  <Input
                    className="h-9 text-xs"
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                  />
                </div>

                <div className="space-y-2 rounded-md border p-3">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="toggle-pin-ovr"
                      className="flex items-center gap-1.5 text-xs font-medium"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                      Supervisor PIN Override
                    </Label>
                    <Switch
                      id="toggle-pin-ovr"
                      checked={usePinOverride}
                      onCheckedChange={setUsePinOverride}
                    />
                  </div>
                  {usePinOverride && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Input
                        placeholder="Supervisor Emp ID"
                        className="h-8 text-xs"
                        value={supervisorEmpId}
                        onChange={(e) => setSupervisorEmpId(e.target.value)}
                      />
                      <Input
                        type="password"
                        inputMode="numeric"
                        placeholder="PIN"
                        className="h-8 text-xs"
                        value={supervisorPin}
                        onChange={(e) => setSupervisorPin(e.target.value)}
                      />
                      <Input
                        placeholder="Override reason..."
                        className="col-span-2 h-8 text-xs"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    disabled={submitReturnMutation.isPending}
                    onClick={() => submitReturnMutation.mutate(false)}
                  >
                    <RotateCcw className="mr-1.5 h-4 w-4" />
                    {isExchangeMode ? 'Complete Exchange' : 'Process & Post Return'}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={submitReturnMutation.isPending}
                    onClick={() => submitReturnMutation.mutate(true)}
                  >
                    Submit for Manager Approval
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Recent POS Returns ({recentReturns.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Return #</TableHead>
                <TableHead>Invoice #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentReturns.map((ret) => (
                <TableRow key={ret.id}>
                  <TableCell className="font-mono text-xs">{ret.returnNumber}</TableCell>
                  <TableCell className="font-mono text-xs">{ret.originalInvoiceNumber}</TableCell>
                  <TableCell className="text-xs">{ret.customerName}</TableCell>
                  <TableCell className="font-mono text-xs">${ret.totalRefundAmount}</TableCell>
                  <TableCell>
                    <Badge variant={ret.status === 'POSTED' ? 'default' : 'secondary'}>
                      {ret.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {ret.status !== 'POSTED' && (
                      <PermissionGate
                        anyOf={[
                          'pos.return.approve',
                          'pos.return.override',
                          'refunds.approval.approve',
                        ]}
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={approveReturnMutation.isPending}
                          onClick={() => approveReturnMutation.mutate(ret.id)}
                        >
                          Approve & Post
                        </Button>
                      </PermissionGate>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
