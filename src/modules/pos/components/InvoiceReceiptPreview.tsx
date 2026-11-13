import React, { useState } from 'react';
import { Printer, RotateCcw, CheckCircle2, QrCode, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { reprintPOSReceiptServerFn } from '../api/pos-checkout.api';

const Separator = () => <div className="my-2 border-t border-border" />;

export interface ReceiptPrintLogEntry {
  id: string;
  printType: string;
  copyCount: number;
  printerName?: string | null;
  printedByName?: string;
  printedAt: string;
  printStatus: string;
}

export interface InvoiceReceiptPreviewProps {
  invoiceId: string;
  receiptPayload: {
    receiptNumber: string;
    companyName: string;
    branchName: string;
    cashierName: string;
    terminalCode: string;
    receiptHeader?: string | null;
    receiptFooter?: string | null;
    date: string;
    lines: Array<{
      name: string;
      sku: string;
      qty: string;
      price: string;
      discount: string;
      tax: string;
      total: string;
      warehouseId?: string;
    }>;
    subtotal: string;
    tax: string;
    discount: string;
    total: string;
    payments: Array<{
      method: string;
      amount: string;
      reference?: string | null;
    }>;
    changeDue: string;
    qrCodeData: string;
  };
  printLogs?: ReceiptPrintLogEntry[];
  onReprinted?: () => void;
}

export function InvoiceReceiptPreview({
  invoiceId,
  receiptPayload,
  printLogs = [],
  onReprinted,
}: InvoiceReceiptPreviewProps) {
  const [reprinting, setReprinting] = useState(false);
  const [reprintMessage, setReprintMessage] = useState<string | null>(null);

  const handleBrowserPrint = () => {
    window.print();
  };

  const handleAuditReprint = async () => {
    setReprinting(true);
    setReprintMessage(null);
    try {
      const log = await reprintPOSReceiptServerFn({
        data: { invoiceId, copyCount: 1, printerName: 'THERMAL-POS' },
      });
      setReprintMessage(`Logged reprint #${log.printLogId} at ${new Date(log.printedAt).toLocaleTimeString()}`);
      onReprinted?.();
      window.print();
    } catch (err) {
      setReprintMessage(err instanceof Error ? err.message : 'Reprint failed');
    } finally {
      setReprinting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-2 max-w-md mx-auto w-full font-mono text-xs shadow-sm print:shadow-none print:border-0">
        <CardContent className="p-6 space-y-4">
          <div className="text-center space-y-1">
            <p className="text-base font-bold uppercase tracking-wide">{receiptPayload.companyName}</p>
            <p className="text-muted-foreground">{receiptPayload.branchName}</p>
            {receiptPayload.receiptHeader && (
              <p className="text-[11px] italic text-muted-foreground pt-1">
                {receiptPayload.receiptHeader}
              </p>
            )}
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-1 text-[11px]">
            <span>Receipt:</span>
            <span className="text-right font-semibold">{receiptPayload.receiptNumber}</span>
            <span>Terminal:</span>
            <span className="text-right">{receiptPayload.terminalCode}</span>
            <span>Cashier:</span>
            <span className="text-right">{receiptPayload.cashierName}</span>
            <span>Date:</span>
            <span className="text-right">{new Date(receiptPayload.date).toLocaleString()}</span>
          </div>

          <Separator />

          <div className="space-y-2">
            {receiptPayload.lines.map((l, idx) => (
              <div key={idx} className="space-y-0.5">
                <div className="flex justify-between font-medium">
                  <span className="truncate pr-2">{l.name}</span>
                  <span>${Number(l.total).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>
                    {Number(l.qty).toFixed(0)} x ${Number(l.price).toFixed(2)}
                  </span>
                  {Number(l.discount) > 0 && <span>Disc -${Number(l.discount).toFixed(2)}</span>}
                </div>
              </div>
            ))}
          </div>

          <Separator />

          <div className="space-y-1">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>${Number(receiptPayload.subtotal).toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Discount</span>
              <span>-${Number(receiptPayload.discount).toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Tax</span>
              <span>${Number(receiptPayload.tax).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold pt-1 border-t">
              <span>TOTAL</span>
              <span>${Number(receiptPayload.total).toFixed(2)}</span>
            </div>
          </div>

          <Separator />

          <div className="space-y-1">
            <p className="font-semibold uppercase text-[11px]">Tenders</p>
            {receiptPayload.payments.map((p, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {p.method}
                  {p.reference ? ` (${p.reference})` : ''}
                </span>
                <span>${Number(p.amount).toFixed(2)}</span>
              </div>
            ))}
            <div className="flex justify-between font-semibold pt-1">
              <span>Change Due</span>
              <span>${Number(receiptPayload.changeDue).toFixed(2)}</span>
            </div>
          </div>

          <div className="rounded border border-dashed p-3 text-center space-y-1 bg-muted/20">
            <QrCode className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="text-[10px] break-all text-muted-foreground">{receiptPayload.qrCodeData}</p>
          </div>

          {receiptPayload.receiptFooter && (
            <p className="text-center text-[11px] text-muted-foreground pt-1">
              {receiptPayload.receiptFooter}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4 print:hidden">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Receipt Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Button className="w-full" onClick={handleBrowserPrint}>
              <Printer className="h-4 w-4 mr-2" />
              Print Receipt
            </Button>
            <Button
              variant="outline"
              className="w-full"
              disabled={reprinting}
              onClick={handleAuditReprint}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              {reprinting ? 'Logging Reprint...' : 'Reprint (Audited Copy)'}
            </Button>
            {reprintMessage && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-600 pt-1">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{reprintMessage}</span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <History className="h-4 w-4" />
              Print Audit Log ({printLogs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {printLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No print logs recorded yet.</p>
            ) : (
              printLogs.map((log) => (
                <div key={log.id} className="rounded border p-2 text-xs space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{log.printType}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {log.printStatus}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    By {log.printedByName || 'Cashier'} · {new Date(log.printedAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
