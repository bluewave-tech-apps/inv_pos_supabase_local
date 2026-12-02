/**
 * Product Exchanges View & Route
 * Feature: 010-transactions-management (US5: T044)
 */

import { createFileRoute, redirect } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, RefreshCw } from 'lucide-react';
import { listProductExchangesServerFn } from '@/modules/returns/api/product-exchanges.api';

export const Route = createFileRoute('/returns/exchanges')({
  beforeLoad: () => {
    throw redirect({ to: '/refunds/list' });
  },
  component: ProductExchangesPage,
});

function ProductExchangesPage() {
  const [exchanges, setExchanges] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadExchanges = async () => {
    setLoading(true);
    try {
      const res = await listProductExchangesServerFn({ data: { companyId: '1', limit: 50 } });
      setExchanges(res);
    } catch (err) {
      console.error('Failed to load exchanges', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExchanges();
  }, []);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ArrowLeftRight className="h-6 w-6 text-indigo-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Product Exchanges</h1>
            <p className="text-sm text-muted-foreground">
              Linked sales return & replacement invoice pairs with differential settlements
            </p>
          </div>
        </div>
        <button
          onClick={loadExchanges}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Return #</th>
              <th className="px-4 py-3">Replacement Invoice #</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3 text-right">Return Credit</th>
              <th className="px-4 py-3 text-right">Replacement Total</th>
              <th className="px-4 py-3 text-right">Net Difference</th>
              <th className="px-4 py-3">Settlement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  Loading product exchanges...
                </td>
              </tr>
            ) : exchanges.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No product exchanges recorded yet.
                </td>
              </tr>
            ) : (
              exchanges.map((ex) => (
                <tr key={ex.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-indigo-600">
                    {ex.salesReturnNumber}
                  </td>
                  <td className="px-4 py-3 font-mono font-medium text-emerald-700">
                    {ex.replacementInvoiceNumber}
                  </td>
                  <td className="px-4 py-3 text-slate-800">{ex.customerName}</td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    ${Number(ex.returnCreditAmount).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    ${Number(ex.replacementTotalAmount).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-900">
                    ${Number(ex.netDifference).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {ex.settlementDirection}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

