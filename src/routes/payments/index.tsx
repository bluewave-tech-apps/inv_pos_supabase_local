/**
 * Centralized Payments Dashboard Route
 * Feature: 010-transactions-management (US8: T061)
 */

import { createFileRoute, Link } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { CreditCard, Plus, Scale } from 'lucide-react';
import {
  listPaymentsServerFn,
  recordCustomerPaymentServerFn,
} from '@/modules/payments/api/payments.api';
import { PaymentAllocationModal } from '@/modules/payments/components/PaymentAllocationModal';

export const Route = createFileRoute('/payments/')({
  component: PaymentsDashboardPage,
});

function PaymentsDashboardPage() {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const loadPayments = async () => {
    setLoading(true);
    try {
      const res = await listPaymentsServerFn({ data: { companyId: '1', limit: 50 } });
      setPayments(res);
    } catch (err) {
      console.error('Failed to load payments', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
  }, []);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <CreditCard className="h-6 w-6 text-emerald-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Centralized Payments</h1>
            <p className="text-sm text-muted-foreground">
              Customer receipts, supplier disbursements, multi-invoice allocations & refunds
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/payments/balances"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Scale className="h-4 w-4" /> Aging Balances
          </Link>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Record Customer Payment
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Payment #</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Counterparty</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Allocations</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  Loading payments...
                </td>
              </tr>
            ) : payments.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No payment transactions recorded yet.
                </td>
              </tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-slate-900">
                    {p.paymentNumber}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-600">
                    {p.paymentType}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{p.paymentMethod}</td>
                  <td className="px-4 py-3 text-slate-800">
                    {p.customerName || p.supplierName || 'Walk-in'}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    ${Number(p.amount).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {p.allocations?.length || 0} document(s)
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PaymentAllocationModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={async (payload) => {
          await recordCustomerPaymentServerFn({
            data: {
              companyId: '1',
              branchId: '1',
              ...payload,
              exchangeRate: '1.000000',
              convertUnallocatedToStoreCredit: true,
              idempotencyKey: `PAY-UI-${Date.now()}`,
            },
          });
          await loadPayments();
        }}
      />
    </div>
  );
}

