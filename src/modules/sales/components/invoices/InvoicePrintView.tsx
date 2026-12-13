import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Printer, X } from 'lucide-react';
import { formatLocaleCurrency, formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';

interface InvoicePrintViewProps {
  invoice: any;
  onClose?: () => void;
}

export const InvoicePrintView: React.FC<InvoicePrintViewProps> = ({ invoice, onClose }) => {
  const { t, i18n } = useTranslation('sales');
  const isAr = i18n.language?.toLowerCase().startsWith('ar');

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="bg-white text-slate-900 border rounded-lg p-8 shadow-sm max-w-4xl mx-auto space-y-6 print:border-0 print:shadow-none print:p-0"
    >
      <div className="flex items-center justify-between print:hidden border-b pb-4">
        <span className="text-sm font-medium text-slate-600">
          {t('invoices.print.toolbarTitle')}
        </span>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4 me-1.5" />
            {t('invoices.print.printSavePdf')}
          </Button>
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="w-4 h-4 me-1" />
              {t('invoices.print.closePreview')}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-between gap-4 border-b pb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {t('invoices.print.documentTitle')}
          </h2>
          <p className="text-sm font-mono text-slate-600 mt-1">{invoice.invoiceNumber}</p>
          {invoice.salesOrderNumber && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('invoices.print.salesOrderPrefix')}{' '}
              <span className="font-mono">{invoice.salesOrderNumber}</span>
            </p>
          )}
        </div>
        <div className="text-sm sm:text-end space-y-0.5">
          <div>
            <span className="text-muted-foreground">{t('invoices.print.statusLabel')} </span>
            <span className="font-semibold">
              {translateSalesEnum(t, 'invoiceStatus', invoice.status)}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">{t('invoices.print.invoiceDateLabel')} </span>
            <span>{formatLocaleDate(invoice.invoiceDate, i18n.language)}</span>
          </div>
          {invoice.dueDate && (
            <div>
              <span className="text-muted-foreground">{t('invoices.print.dueDateLabel')} </span>
              <span>{formatLocaleDate(invoice.dueDate, i18n.language)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 text-sm">
        <div>
          <div className="text-xs uppercase font-semibold text-muted-foreground mb-1">
            {t('invoices.print.billTo')}
          </div>
          <div className="font-semibold text-base">{invoice.customerName}</div>
        </div>
        <div className="text-end">
          <div className="text-xs uppercase font-semibold text-muted-foreground mb-1">
            {t('invoices.print.issuingBranch')}
          </div>
          <div className="font-medium">{invoice.branchName}</div>
          <div className="text-xs text-muted-foreground">{invoice.warehouseName}</div>
        </div>
      </div>

      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-y bg-slate-50 text-start text-xs uppercase text-slate-600">
            <th className="py-2.5 px-2 text-start">{t('invoices.print.colSkuDesc')}</th>
            <th className="py-2.5 px-2 text-end">{t('invoices.print.colQty')}</th>
            <th className="py-2.5 px-2 text-end">{t('invoices.print.colUnitPrice')}</th>
            <th className="py-2.5 px-2 text-end">{t('invoices.print.colDiscount')}</th>
            <th className="py-2.5 px-2 text-end">{t('invoices.print.colTax')}</th>
            <th className="py-2.5 px-2 text-end">{t('invoices.print.colLineTotal')}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {(invoice.lines || []).map((line: any) => (
            <tr key={line.id}>
              <td className="py-2.5 px-2">
                <div className="font-medium">{line.itemName}</div>
                <div className="text-xs font-mono text-muted-foreground">{line.itemSku}</div>
              </td>
              <td className="py-2.5 px-2 text-end font-mono">
                {formatLocaleNumber(line.quantity, i18n.language, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </td>
              <td className="py-2.5 px-2 text-end font-mono">
                {formatLocaleCurrency(line.unitPrice, 'EGP', i18n.language)}
              </td>
              <td className="py-2.5 px-2 text-end font-mono">
                {formatLocaleCurrency(line.discountAmount, 'EGP', i18n.language)}
              </td>
              <td className="py-2.5 px-2 text-end font-mono">
                {formatLocaleCurrency(line.taxAmount, 'EGP', i18n.language)}
              </td>
              <td className="py-2.5 px-2 text-end font-mono font-semibold">
                {formatLocaleCurrency(line.lineTotal, 'EGP', i18n.language)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-end pt-4 border-t">
        <div className="w-64 space-y-1.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-600">{t('invoices.print.subtotal')}</span>
            <span className="font-mono">
              {formatLocaleCurrency(invoice.subtotal, 'EGP', i18n.language)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">{t('invoices.print.discount')}</span>
            <span className="font-mono text-rose-600">
              -{formatLocaleCurrency(invoice.discountAmount, 'EGP', i18n.language)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">{t('invoices.print.tax')}</span>
            <span className="font-mono">
              {formatLocaleCurrency(invoice.taxAmount, 'EGP', i18n.language)}
            </span>
          </div>
          <div className="flex justify-between border-t pt-2 font-bold text-base">
            <span>{t('invoices.print.grandTotal')}</span>
            <span className="font-mono">
              {formatLocaleCurrency(invoice.grandTotal, 'EGP', i18n.language)}
            </span>
          </div>
          <div className="flex justify-between text-xs text-slate-600">
            <span>{t('invoices.print.paidAmount')}</span>
            <span className="font-mono">
              {formatLocaleCurrency(invoice.paidAmount, 'EGP', i18n.language)}
            </span>
          </div>
          <div className="flex justify-between text-sm font-semibold text-amber-700">
            <span>{t('invoices.print.balanceDue')}</span>
            <span className="font-mono">
              {formatLocaleCurrency(invoice.outstandingAmount, 'EGP', i18n.language)}
            </span>
          </div>
        </div>
      </div>

      {invoice.notes && (
        <div className="text-xs text-slate-600 border-t pt-4">
          <span className="font-semibold">{t('invoices.print.notesLabel')} </span>
          {invoice.notes}
        </div>
      )}
    </div>
  );
};
