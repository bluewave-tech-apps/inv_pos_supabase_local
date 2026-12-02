/**
 * Product Exchange Dialog and Differential Settlement Modal
 * Feature: 010-transactions-management (US5: T043)
 */

import React, { useState } from 'react';
import { ArrowLeftRight, Plus, Trash2, DollarSign } from 'lucide-react';
import { calculateExchangeNetDifference } from '@/modules/transactions/utils/currency-math';

interface ProductExchangeModalProps {
  isOpen: boolean;
  onClose: () => void;
  salesReturn: {
    id: string;
    returnNumber: string;
    totalRefundAmount: string;
    branchId: string;
  } | null;
  onExchangeComplete: (payload: {
    salesReturnId: string;
    branchId: string;
    replacementItems: Array<{
      inventoryItemId: string;
      warehouseId: string;
      quantity: string;
      unitOfMeasureId: string;
      unitPrice: string;
      discountAmount: string;
      taxAmount: string;
    }>;
    paymentMethodForSurplus?: 'CASH' | 'CARD';
    refundMethodForExcessCredit?: 'CASH' | 'STORE_CREDIT';
    idempotencyKey: string;
  }) => Promise<void>;
}

export const ProductExchangeModal: React.FC<ProductExchangeModalProps> = ({
  isOpen,
  onClose,
  salesReturn,
  onExchangeComplete,
}) => {
  const [replacementItems, setReplacementItems] = useState([
    {
      inventoryItemId: '',
      warehouseId: '1',
      quantity: '1',
      unitOfMeasureId: '1',
      unitPrice: '0.00',
      discountAmount: '0.00',
      taxAmount: '0.00',
    },
  ]);
  const [paymentMethodForSurplus, setPaymentMethodForSurplus] = useState<'CASH' | 'CARD'>('CASH');
  const [refundMethodForExcessCredit, setRefundMethodForExcessCredit] = useState<'CASH' | 'STORE_CREDIT'>('STORE_CREDIT');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen || !salesReturn) return null;

  const replacementTotal = replacementItems.reduce((acc, item) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const disc = Number(item.discountAmount) || 0;
    const tax = Number(item.taxAmount) || 0;
    return acc + (qty * price - disc + tax);
  }, 0);

  const netDiffStr = calculateExchangeNetDifference(
    replacementTotal.toFixed(4),
    salesReturn.totalRefundAmount
  );
  const netDiff = Number(netDiffStr);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onExchangeComplete({
        salesReturnId: salesReturn.id,
        branchId: salesReturn.branchId,
        replacementItems,
        paymentMethodForSurplus: netDiff > 0 ? paymentMethodForSurplus : undefined,
        refundMethodForExcessCredit: netDiff < 0 ? refundMethodForExcessCredit : undefined,
        idempotencyKey: `EX-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5 text-indigo-600" />
            <h3 className="text-lg font-bold text-slate-900">
              Product Exchange ({salesReturn.returnNumber})
            </h3>
          </div>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-800">
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase text-muted-foreground">Replacement Items</h4>
              <button
                type="button"
                onClick={() =>
                  setReplacementItems((prev) => [
                    ...prev,
                    {
                      inventoryItemId: '',
                      warehouseId: '1',
                      quantity: '1',
                      unitOfMeasureId: '1',
                      unitPrice: '0.00',
                      discountAmount: '0.00',
                      taxAmount: '0.00',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </button>
            </div>

            {replacementItems.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 rounded-lg border border-slate-200 p-2.5">
                <div className="col-span-4">
                  <label className="block text-[11px] font-medium text-muted-foreground">Item ID</label>
                  <input
                    type="text"
                    required
                    value={item.inventoryItemId}
                    onChange={(e) => {
                      const next = [...replacementItems];
                      next[idx].inventoryItemId = e.target.value;
                      setReplacementItems(next);
                    }}
                    className="mt-0.5 w-full rounded border px-2 py-1 text-xs"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block text-[11px] font-medium text-muted-foreground">Qty</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...replacementItems];
                      next[idx].quantity = e.target.value;
                      setReplacementItems(next);
                    }}
                    className="mt-0.5 w-full rounded border px-2 py-1 text-xs"
                  />
                </div>
                <div className="col-span-4">
                  <label className="block text-[11px] font-medium text-muted-foreground">Unit Price ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={item.unitPrice}
                    onChange={(e) => {
                      const next = [...replacementItems];
                      next[idx].unitPrice = e.target.value;
                      setReplacementItems(next);
                    }}
                    className="mt-0.5 w-full rounded border px-2 py-1 text-xs"
                  />
                </div>
                <div className="col-span-1 flex items-end justify-end">
                  {replacementItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setReplacementItems(replacementItems.filter((_, i) => i !== idx))}
                      className="rounded p-1.5 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-slate-50 p-4">
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Return Credit</p>
                <p className="font-semibold text-emerald-700">
                  ${Number(salesReturn.totalRefundAmount).toFixed(2)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Replacement Total</p>
                <p className="font-semibold text-slate-900">${replacementTotal.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Net Difference</p>
                <p
                  className={`font-bold ${
                    netDiff > 0
                      ? 'text-amber-600'
                      : netDiff < 0
                        ? 'text-emerald-600'
                        : 'text-slate-700'
                  }`}
                >
                  {netDiff > 0
                    ? `Collect $${netDiff.toFixed(2)}`
                    : netDiff < 0
                      ? `Refund $${Math.abs(netDiff).toFixed(2)}`
                      : 'Even Exchange ($0.00)'}
                </p>
              </div>
            </div>

            {netDiff > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-3">
                <label className="block text-xs font-medium text-slate-700">
                  Surplus Payment Method
                </label>
                <select
                  value={paymentMethodForSurplus}
                  onChange={(e) => setPaymentMethodForSurplus(e.target.value as 'CASH' | 'CARD')}
                  className="mt-1 rounded border px-3 py-1.5 text-xs"
                >
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
            )}

            {netDiff < 0 && (
              <div className="mt-3 border-t border-slate-200 pt-3">
                <label className="block text-xs font-medium text-slate-700">
                  Excess Credit Settlement Method
                </label>
                <select
                  value={refundMethodForExcessCredit}
                  onChange={(e) =>
                    setRefundMethodForExcessCredit(e.target.value as 'CASH' | 'STORE_CREDIT')
                  }
                  className="mt-1 rounded border px-3 py-1.5 text-xs"
                >
                  <option value="STORE_CREDIT">Issue Store Credit</option>
                  <option value="CASH">Cash Refund</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <DollarSign className="h-4 w-4" />
              {isSubmitting ? 'Processing Exchange...' : 'Complete Exchange'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

