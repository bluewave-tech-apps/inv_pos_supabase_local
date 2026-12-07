import React from 'react';
import { Button } from '@/components/ui/button';
import { Printer, X } from 'lucide-react';

interface InvoicePrintViewProps {
  invoice: any;
  onClose?: () => void;
}

export const InvoicePrintView: React.FC<InvoicePrintViewProps> = ({ invoice, onClose }) => {
  return (
    <div className="bg-white text-slate-900 border rounded-lg p-8 shadow-sm max-w-4xl mx-auto space-y-6 print:border-0 print:shadow-none print:p-0">
      <div className="flex items-center justify-between print:hidden border-b pb-4">
        <span className="text-sm font-medium text-slate-600">Print-Ready Commercial Invoice</span>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4 mr-1.5" />
            Print / Save PDF
          </Button>
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="w-4 h-4 mr-1" />
              Close Preview
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-between gap-4 border-b pb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">SALES INVOICE</h2>
          <p className="text-sm font-mono text-slate-600 mt-1">{invoice.invoiceNumber}</p>
          {invoice.salesOrderNumber && (
            <p className="text-xs text-muted-foreground mt-0.5">
              Sales Order: <span className="font-mono">{invoice.salesOrderNumber}</span>
            </p>
          )}
        </div>
        <div className="text-sm sm:text-right space-y-0.5">
          <div>
            <span className="text-muted-foreground">Status: </span>
            <span className="font-semibold">{invoice.status}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Invoice Date: </span>
            <span>{new Date(invoice.invoiceDate).toLocaleDateString()}</span>
          </div>
          {invoice.dueDate && (
            <div>
              <span className="text-muted-foreground">Due Date: </span>
              <span>{new Date(invoice.dueDate).toLocaleDateString()}</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 text-sm">
        <div>
          <div className="text-xs uppercase font-semibold text-muted-foreground mb-1">Bill To</div>
          <div className="font-semibold text-base">{invoice.customerName}</div>
        </div>
        <div className="text-right">
          <div className="text-xs uppercase font-semibold text-muted-foreground mb-1">Issuing Branch</div>
          <div className="font-medium">{invoice.branchName}</div>
          <div className="text-xs text-muted-foreground">{invoice.warehouseName}</div>
        </div>
      </div>

      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-y bg-slate-50 text-left text-xs uppercase text-slate-600">
            <th className="py-2.5 px-2">SKU / Description</th>
            <th className="py-2.5 px-2 text-right">Qty</th>
            <th className="py-2.5 px-2 text-right">Unit Price</th>
            <th className="py-2.5 px-2 text-right">Discount</th>
            <th className="py-2.5 px-2 text-right">Tax</th>
            <th className="py-2.5 px-2 text-right">Line Total</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {(invoice.lines || []).map((line: any) => (
            <tr key={line.id}>
              <td className="py-2.5 px-2">
                <div className="font-medium">{line.itemName}</div>
                <div className="text-xs font-mono text-muted-foreground">{line.itemSku}</div>
              </td>
              <td className="py-2.5 px-2 text-right font-mono">
                {Number(line.quantity).toFixed(2)}
              </td>
              <td className="py-2.5 px-2 text-right font-mono">
                ${Number(line.unitPrice).toFixed(2)}
              </td>
              <td className="py-2.5 px-2 text-right font-mono">
                ${Number(line.discountAmount).toFixed(2)}
              </td>
              <td className="py-2.5 px-2 text-right font-mono">
                ${Number(line.taxAmount).toFixed(2)}
              </td>
              <td className="py-2.5 px-2 text-right font-mono font-semibold">
                ${Number(line.lineTotal).toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end pt-4 border-t">
        <div className="w-64 space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">Subtotal</span>
            <span className="font-mono">${Number(invoice.subtotal).toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Discount</span>
            <span className="font-mono text-rose-600">
              -${Number(invoice.discountAmount).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Tax</span>
            <span className="font-mono">${Number(invoice.taxAmount).toFixed(2)}</span>
          </div>
          <div className="flex justify-between border-t pt-2 font-bold text-base">
            <span>Grand Total</span>
            <span className="font-mono">${Number(invoice.grandTotal).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-xs text-slate-600">
            <span>Paid Amount</span>
            <span className="font-mono">${Number(invoice.paidAmount).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm font-semibold text-amber-700">
            <span>Balance Due</span>
            <span className="font-mono">${Number(invoice.outstandingAmount).toFixed(2)}</span>
          </div>
        </div>
      </div>

      {invoice.notes && (
        <div className="text-xs text-slate-600 border-t pt-4">
          <span className="font-semibold">Notes: </span>
          {invoice.notes}
        </div>
      )}
    </div>
  );
};
