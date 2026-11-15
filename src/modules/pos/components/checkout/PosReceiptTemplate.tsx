/**
 * POS Thermal / Printable Receipt Template
 * Feature: 016-sales-management (T031)
 */

import React from 'react';

export interface PosReceiptLine {
  name: string;
  sku?: string;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
}

export interface PosReceiptTemplateProps {
  storeName: string;
  invoiceNumber: string;
  salesOrderNumber?: string;
  cashierName: string;
  postedAt: string;
  lines: PosReceiptLine[];
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  grandTotal: string;
  paidAmount: string;
  changeDue: string;
  headerNote?: string | null;
  footerNote?: string | null;
}

export function PosReceiptTemplate({
  storeName,
  invoiceNumber,
  salesOrderNumber,
  cashierName,
  postedAt,
  lines,
  subtotal,
  discountAmount,
  taxAmount,
  grandTotal,
  paidAmount,
  changeDue,
  headerNote,
  footerNote,
}: PosReceiptTemplateProps) {
  return (
    <div className="w-80 mx-auto bg-white text-black p-4 font-mono text-xs border shadow-sm print:shadow-none print:border-0">
      <div className="text-center border-b border-dashed border-gray-400 pb-2 mb-2">
        <div className="font-bold text-sm uppercase">{storeName}</div>
        {headerNote && <div className="text-[11px] text-gray-600 mt-0.5">{headerNote}</div>}
      </div>

      <div className="space-y-0.5 text-[11px] mb-2 border-b border-dashed border-gray-400 pb-2">
        <div className="flex justify-between">
          <span>Receipt:</span>
          <span>{invoiceNumber}</span>
        </div>
        {salesOrderNumber && (
          <div className="flex justify-between">
            <span>Order:</span>
            <span>{salesOrderNumber}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Cashier:</span>
          <span>{cashierName}</span>
        </div>
        <div className="flex justify-between">
          <span>Date:</span>
          <span>{new Date(postedAt).toLocaleString()}</span>
        </div>
      </div>

      <div className="space-y-1.5 border-b border-dashed border-gray-400 pb-2 mb-2">
        {lines.map((line, idx) => (
          <div key={idx}>
            <div className="font-medium truncate">{line.name}</div>
            <div className="flex justify-between text-[11px] text-gray-700">
              <span>
                {line.quantity} x {line.unitPrice}
              </span>
              <span>{line.lineTotal}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{subtotal}</span>
        </div>
        <div className="flex justify-between">
          <span>Discount</span>
          <span>-{discountAmount}</span>
        </div>
        <div className="flex justify-between">
          <span>Tax</span>
          <span>{taxAmount}</span>
        </div>
        <div className="flex justify-between font-bold text-sm border-t border-dashed border-gray-400 pt-1 mt-1">
          <span>TOTAL</span>
          <span>{grandTotal}</span>
        </div>
        <div className="flex justify-between">
          <span>Paid</span>
          <span>{paidAmount}</span>
        </div>
        {Number(changeDue) > 0 && (
          <div className="flex justify-between font-semibold">
            <span>Change</span>
            <span>{changeDue}</span>
          </div>
        )}
      </div>

      <div className="text-center border-t border-dashed border-gray-400 pt-2 mt-3 text-[11px] text-gray-600">
        {footerNote || 'Thank you for your business!'}
      </div>
    </div>
  );
}
