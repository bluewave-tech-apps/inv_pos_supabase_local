/**
 * Payment Allocation Modal Component
 * Feature: 010-transactions-management (US8: T060)
 */

import React, { useState } from 'react';
import { CreditCard, Plus, Trash2 } from 'lucide-react';

interface PaymentAllocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    customerId: string;
    paymentMethod: 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'MOBILE_WALLET' | 'STORE_CREDIT';
    amount: string;
    paymentReference?: string;
    allocations: Array<{
      salesInvoiceId: string;
      allocatedAmount: string;
    }>;
  }) => Promise<void>;
}

export const PaymentAllocationModal: React.FC<PaymentAllocationModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<
    'CASH' | 'CARD' | 'BANK_TRANSFER' | 'MOBILE_WALLET' | 'STORE_CREDIT'
  >('BANK_TRANSFER');
  const [amount, setAmount] = useState('0.00');
  const [paymentReference, setPaymentReference] = useState('');
  const [allocations, setAllocations] = useState<
    Array<{ salesInvoiceId: string; allocatedAmount: string }>
  >([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const allocatedTotal = allocations.reduce(
    (sum, a) => sum + (Number(a.allocatedAmount) || 0),
    0
  );
  const unallocated = Math.max(0, (Number(amount) || 0) - allocatedTotal);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onSubmit({
        customerId,
        paymentMethod,
        amount,
        paymentReference: paymentReference || undefined,
        allocations: allocations.filter(
          (a) => a.salesInvoiceId && Number(a.allocatedAmount) > 0
        ),
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-xl rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-emerald-600" />
            <h3 className="text-lg font-bold text-slate-900">
              Record Customer Payment & Allocate Invoices
            </h3>
          </div>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-800">
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Customer ID</label>
              <input
                type="text"
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              >
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="MOBILE_WALLET">Mobile Wallet</option>
                <option value="STORE_CREDIT">Store Credit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Total Payment Amount ($)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Reference #</label>
              <input
                type="text"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="Check / Wire ref"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-muted-foreground">
                Invoice Allocations
              </span>
              <button
                type="button"
                onClick={() =>
                  setAllocations([
                    ...allocations,
                    { salesInvoiceId: '', allocatedAmount: '0.00' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <Plus className="h-3.5 w-3.5" /> Add Invoice
              </button>
            </div>

            {allocations.map((alloc, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 rounded-lg border p-2.5">
                <div className="col-span-6">
                  <label className="block text-[11px] text-muted-foreground">Sales Invoice ID</label>
                  <input
                    type="text"
                    required
                    value={alloc.salesInvoiceId}
                    onChange={(e) => {
                      const next = [...allocations];
                      next[idx].salesInvoiceId = e.target.value;
                      setAllocations(next);
                    }}
                    className="mt-0.5 w-full rounded border px-2 py-1 text-xs"
                  />
                </div>
                <div className="col-span-5">
                  <label className="block text-[11px] text-muted-foreground">Allocated Amount ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={alloc.allocatedAmount}
                    onChange={(e) => {
                      const next = [...allocations];
                      next[idx].allocatedAmount = e.target.value;
                      setAllocations(next);
                    }}
                    className="mt-0.5 w-full rounded border px-2 py-1 text-xs"
                  />
                </div>
                <div className="col-span-1 flex items-end justify-end">
                  <button
                    type="button"
                    onClick={() => setAllocations(allocations.filter((_, i) => i !== idx))}
                    className="rounded p-1 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-between rounded-lg bg-slate-50 p-3 text-xs">
            <span>
              Allocated: <b>${allocatedTotal.toFixed(2)}</b>
            </span>
            <span className="text-emerald-700">
              Advance Store Credit (Unallocated): <b>${unallocated.toFixed(2)}</b>
            </span>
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
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Recording...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

