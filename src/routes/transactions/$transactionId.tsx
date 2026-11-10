/**
 * Transaction Detail, Document Lineage & Authorized Reversal Route
 * Feature: 010-transactions-management (US10: T073)
 */

import { createFileRoute, Link } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import {
  getSalesInvoiceLineageTreeServerFn,
  reverseSalesInvoiceServerFn,
} from '@/modules/transactions/api/transactions.api';
import { DocumentLineageTree } from '@/modules/transactions/components/DocumentLineageTree';
import type { DocumentLineageNode } from '@/modules/transactions/types/transactions.types';

export const Route = createFileRoute('/transactions/$transactionId')({
  component: TransactionDetailPage,
});

function TransactionDetailPage() {
  const { transactionId } = Route.useParams();
  const [lineage, setLineage] = useState<DocumentLineageNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [reversalReason, setReversalReason] = useState('');
  const [isReversing, setIsReversing] = useState(false);

  const loadLineage = async () => {
    setLoading(true);
    try {
      const tree = await getSalesInvoiceLineageTreeServerFn({
        data: { companyId: '1', salesInvoiceId: transactionId },
      });
      setLineage(tree);
    } catch (err) {
      console.error('Failed to load lineage tree', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLineage();
  }, [transactionId]);

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversalReason || reversalReason.trim().length < 5) return;
    setIsReversing(true);
    try {
      await reverseSalesInvoiceServerFn({
        data: {
          salesInvoiceId: transactionId,
          reversalReason,
          authorizedByEmployeeId: '1',
          idempotencyKey: `UI-REV-${transactionId}-${Date.now()}`,
        },
      });
      setReversalReason('');
      await loadLineage();
    } finally {
      setIsReversing(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/transactions"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Hub
          </Link>
          <h1 className="text-xl font-bold text-slate-900">
            Transaction Lineage & Audit Inspector (#{transactionId})
          </h1>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border bg-white p-8 text-center text-sm text-slate-400">
          Tracing document lifecycle...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <DocumentLineageTree root={lineage} />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2 text-red-700">
              <RotateCcw className="h-5 w-5" />
              <h3 className="font-bold">Authorized Counter-Reversal</h3>
            </div>
            <p className="mb-4 text-xs text-slate-500">
              Posted commercial & inventory transactions are immutable. Executing a reversal posts
              equal-and-opposite ledger counter-entries and restores stock balances.
            </p>
            <form onSubmit={handleReverse} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Mandatory Audit Reason (min 5 chars)
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="Enter reason for authorized transaction reversal..."
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={isReversing}
                className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isReversing ? 'Posting Counter-Entries...' : 'Execute Reversal'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

