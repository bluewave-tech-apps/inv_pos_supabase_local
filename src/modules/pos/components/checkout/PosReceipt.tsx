/**
 * POS Printable Receipt Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T050
 * @module modules/pos/components/checkout/PosReceipt
 */

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Printer, Store, Truck, ShoppingBag, CheckCircle } from 'lucide-react';
import type { POSDeliveryMethod } from '../../schemas/pos-delivery.schema';

export interface PosReceiptData {
  companyName: string;
  branchName: string;
  invoiceNumber: string;
  salesOrderNumber?: string;
  cashierName: string;
  date: string;
  items: Array<{
    name: string;
    qty: number | string;
    price: number | string;
    total: number | string;
  }>;
  subtotal: number | string;
  tax: number | string;
  deliveryFee?: number | string;
  discount?: number | string;
  total: number | string;
  paidAmount: number | string;
  changeDue: number | string;
  paymentMethod: string;
  deliveryMethod?: POSDeliveryMethod;
  recipientName?: string;
  recipientPhone?: string;
  deliveryAddress?: string;
  pickupVerificationCode?: string | null;
  trackingNumber?: string | null;
  fulfillmentStatus?: string;
}

interface PosReceiptProps {
  receipt: PosReceiptData;
  onPrint?: () => void;
}

export const PosReceipt: React.FC<PosReceiptProps> = ({ receipt, onPrint }) => {
  const isPickup = receipt.deliveryMethod === 'CUSTOMER_PICKUP';
  const isDelivery =
    receipt.deliveryMethod === 'STORE_DELIVERY' ||
    receipt.deliveryMethod === 'COMPANY_DELIVERY' ||
    receipt.deliveryMethod === 'EXTERNAL_COURIER';

  return (
    <div className="w-full max-w-sm mx-auto font-mono text-xs p-4 bg-white text-black border rounded shadow-sm">
      {/* Header */}
      <div className="text-center pb-3 border-b border-dashed border-gray-300">
        <h2 className="text-base font-bold uppercase">{receipt.companyName}</h2>
        <p className="text-gray-500 text-[11px]">{receipt.branchName}</p>
        <p className="text-gray-500 text-[10px] mt-1">{receipt.date}</p>
      </div>

      {/* Identifiers */}
      <div className="py-2.5 border-b border-dashed border-gray-300 space-y-0.5 text-[11px]">
        <div className="flex justify-between">
          <span>Invoice #:</span>
          <span className="font-semibold">{receipt.invoiceNumber}</span>
        </div>
        {receipt.salesOrderNumber && (
          <div className="flex justify-between">
            <span>Order #:</span>
            <span>{receipt.salesOrderNumber}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Cashier:</span>
          <span>{receipt.cashierName}</span>
        </div>
      </div>

      {/* Delivery / Fulfillment Header Banner */}
      {receipt.deliveryMethod && receipt.deliveryMethod !== 'IMMEDIATE_SALE' && (
        <div className="my-2 p-2 bg-gray-50 rounded border border-gray-200 text-center">
          <div className="font-bold uppercase tracking-wider text-[11px]">
            {isPickup ? 'STORE PICKUP' : 'DELIVERY ORDER'}
          </div>
          {receipt.fulfillmentStatus && (
            <div className="text-[10px] text-gray-600 mt-0.5">
              Status: {receipt.fulfillmentStatus}
            </div>
          )}
          {receipt.pickupVerificationCode && (
            <div className="mt-1.5 p-1 bg-white border border-gray-400 font-bold text-sm tracking-widest text-black">
              CODE: {receipt.pickupVerificationCode}
            </div>
          )}
          {receipt.trackingNumber && (
            <div className="text-[10px] text-gray-700 mt-1">
              Tracking: {receipt.trackingNumber}
            </div>
          )}
        </div>
      )}

      {/* Items */}
      <div className="py-2.5 border-b border-dashed border-gray-300 space-y-1.5">
        <div className="grid grid-cols-4 font-semibold pb-1 border-b border-gray-200 text-[11px]">
          <span className="col-span-2">Item</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Total</span>
        </div>
        {receipt.items.map((item, idx) => (
          <div key={idx} className="grid grid-cols-4 text-[11px]">
            <span className="col-span-2 truncate">{item.name}</span>
            <span className="text-right">{item.qty}</span>
            <span className="text-right">{parseFloat(item.total.toString()).toFixed(2)}</span>
          </div>
        ))}
      </div>

      {/* Totals */}
      <div className="py-2.5 border-b border-dashed border-gray-300 space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span>Subtotal:</span>
          <span>{parseFloat(receipt.subtotal.toString()).toFixed(2)}</span>
        </div>
        <div className="flex justify-between">
          <span>Tax (VAT):</span>
          <span>{parseFloat(receipt.tax.toString()).toFixed(2)}</span>
        </div>
        {Number(receipt.deliveryFee || 0) > 0 && (
          <div className="flex justify-between">
            <span>Delivery Fee:</span>
            <span>{parseFloat(receipt.deliveryFee!.toString()).toFixed(2)}</span>
          </div>
        )}
        {Number(receipt.discount || 0) > 0 && (
          <div className="flex justify-between text-gray-600">
            <span>Discount:</span>
            <span>-{parseFloat(receipt.discount!.toString()).toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-sm pt-1 border-t border-gray-300">
          <span>Total:</span>
          <span>{parseFloat(receipt.total.toString()).toFixed(2)}</span>
        </div>
        <div className="flex justify-between pt-1">
          <span>Paid ({receipt.paymentMethod}):</span>
          <span>{parseFloat(receipt.paidAmount.toString()).toFixed(2)}</span>
        </div>
        {Number(receipt.changeDue || 0) > 0 && (
          <div className="flex justify-between">
            <span>Change:</span>
            <span>{parseFloat(receipt.changeDue.toString()).toFixed(2)}</span>
          </div>
        )}
      </div>

      {/* Destination Snapshot (if delivery) */}
      {isDelivery && receipt.deliveryAddress && (
        <div className="py-2 border-b border-dashed border-gray-300 text-[10px] space-y-0.5">
          <div className="font-semibold">Deliver To:</div>
          <div>{receipt.recipientName} ({receipt.recipientPhone})</div>
          <div>{receipt.deliveryAddress}</div>
        </div>
      )}

      {/* Footer */}
      <div className="text-center pt-3 text-[10px] text-gray-500">
        <p>Thank you for shopping with us!</p>
        <p className="mt-0.5">Please retain this receipt for warranty and returns</p>
      </div>

      {onPrint && (
        <div className="mt-4 pt-2 border-t flex justify-center">
          <Button size="sm" variant="outline" onClick={onPrint} className="w-full text-xs">
            <Printer className="w-3.5 h-3.5 mr-1.5" /> Print Receipt
          </Button>
        </div>
      )}
    </div>
  );
};
