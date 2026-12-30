/**
 * Document Numbering Sequences Route
 * Feature: 010-transactions-management (US9: T067)
 */

import { createFileRoute } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { Hash, RefreshCw } from 'lucide-react';
import { listDocumentSequencesServerFn } from '@/modules/documents/api/documents.api';

export const Route = createFileRoute('/documents/sequences')({
  component: DocumentSequencesPage,
});

function DocumentSequencesPage() {
  const [sequences, setSequences] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSequences = async () => {
    setLoading(true);
    try {
      const res = await listDocumentSequencesServerFn({ data: { companyId: '1' } });
      setSequences(res);
    } catch (err) {
      console.error('Failed to load sequences', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSequences();
  }, []);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Hash className="h-6 w-6 text-indigo-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Document Numbering Sequences</h1>
            <p className="text-sm text-muted-foreground">
              Concurrency-safe gapless sequence counters per branch, POS terminal, and document type
            </p>
          </div>
        </div>
        <button
          onClick={loadSequences}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Document Type</th>
              <th className="px-4 py-3">Branch</th>
              <th className="px-4 py-3">Terminal</th>
              <th className="px-4 py-3">Prefix</th>
              <th className="px-4 py-3 text-right">Current Counter</th>
              <th className="px-4 py-3 text-center">Padding</th>
              <th className="px-4 py-3 text-center">Yearly Reset</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  Loading sequences...
                </td>
              </tr>
            ) : sequences.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No sequences initialized yet.
                </td>
              </tr>
            ) : (
              sequences.map((seq) => (
                <tr key={seq.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                    {seq.documentType}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{seq.branchName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {seq.terminalCode || '—'}
                  </td>
                  <td className="px-4 py-3 font-mono font-medium text-indigo-600">
                    {seq.prefix}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                    {seq.currentVal}
                  </td>
                  <td className="px-4 py-3 text-center text-slate-600">{seq.paddingLength} digits</td>
                  <td className="px-4 py-3 text-center text-slate-600">
                    {seq.yearlyReset ? `Yes (${seq.lastResetYear})` : 'No'}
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

