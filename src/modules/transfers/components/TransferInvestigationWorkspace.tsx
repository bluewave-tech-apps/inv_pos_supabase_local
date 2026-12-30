/**
 * Transit Shortage Investigation & Discrepancy Resolution Workspace
 * Feature: 011-inventory-transfers (US9: T066)
 */

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ShieldAlert,
  SearchCheck,
  CheckCircle2,
  AlertTriangle,
  Gavel,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  getTransferExceptionByIdFn,
  listTransferExceptionsFn,
  submitTransferInvestigationFindingsFn,
  resolveTransferExceptionFn,
} from '../api/transfer-exceptions.api';

export interface TransferInvestigationWorkspaceProps {
  companyId: string;
  exceptionId?: string;
  actorEmployeeId: string;
}

const RESOLUTION_OPTIONS = [
  { value: 'CONFIRMED_CARRIER_LOSS', label: 'Confirmed Carrier Loss (Transit Write-Off)' },
  { value: 'CONFIRMED_TRANSIT_THEFT', label: 'Confirmed Transit Theft (Security Write-Off)' },
  { value: 'INVENTORY_WRITE_OFF', label: 'General Inventory Write-Off' },
  { value: 'LATE_DELIVERY_LOCATED', label: 'Late Delivery Located (Receive into Destination)' },
  { value: 'RECEIVING_COUNT_ERROR', label: 'Receiving Count Error (Receive into Destination)' },
  { value: 'RETURN_TO_SOURCE', label: 'Returned to Source Warehouse' },
] as const;

export const TransferInvestigationWorkspace: React.FC<TransferInvestigationWorkspaceProps> = ({
  companyId,
  exceptionId,
  actorEmployeeId,
}) => {
  const queryClient = useQueryClient();

  const [investigationNotes, setInvestigationNotes] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [proposedResolution, setProposedResolution] = useState<string>('CONFIRMED_CARRIER_LOSS');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const listQuery = useQuery({
    queryKey: ['transfers', 'exceptions', companyId],
    queryFn: () => listTransferExceptionsFn({ data: { companyId } }),
    enabled: !exceptionId,
  });

  const detailQuery = useQuery({
    queryKey: ['transfers', 'exception-detail', companyId, exceptionId],
    queryFn: () =>
      getTransferExceptionByIdFn({ data: { companyId, exceptionId: exceptionId! } }),
    enabled: Boolean(exceptionId),
  });

  const submitFindingsMutation = useMutation({
    mutationFn: () =>
      submitTransferInvestigationFindingsFn({
        data: {
          companyId,
          exceptionId: exceptionId!,
          investigatorEmployeeId: actorEmployeeId,
          investigationNotes,
          evidenceDocumentUrls: evidenceUrl.trim() ? [evidenceUrl.trim()] : null,
          proposedResolution: proposedResolution as any,
          resolutionNotes: resolutionNotes || null,
        },
      }),
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message: 'Investigation findings & proposed resolution submitted for controller approval.',
      });
      queryClient.invalidateQueries({ queryKey: ['transfers'] });
      queryClient.invalidateQueries({ queryKey: ['stock-balances'] });
      queryClient.invalidateQueries({ queryKey: ['in-transit-shipments'] });
    },
    onError: (err: Error) => {
      setFeedback({ type: 'error', message: err.message });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: (approveResolution: boolean) =>
      resolveTransferExceptionFn({
        data: {
          companyId,
          exceptionId: exceptionId!,
          resolvedByEmployeeId: actorEmployeeId,
          resolution: proposedResolution as any,
          resolutionNotes: resolutionNotes || null,
          approveResolution,
        },
      }),
    onSuccess: (res: any) => {
      setFeedback({
        type: 'success',
        message: `Exception ${res.exception.exceptionNumber} ${res.exception.status}. ${
          res.adjustmentTransactionId
            ? `Compensating StockPostingEngine transaction #${res.adjustmentTransactionId} posted.`
            : ''
        }`,
      });
      queryClient.invalidateQueries({ queryKey: ['transfers'] });
      queryClient.invalidateQueries({ queryKey: ['stock-balances'] });
      queryClient.invalidateQueries({ queryKey: ['in-transit-shipments'] });
    },
    onError: (err: Error) => {
      setFeedback({ type: 'error', message: err.message });
    },
  });

  if (!exceptionId) {
    const exceptions = (listQuery.data as any[]) ?? [];
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Transit Shortage & Discrepancy Investigations
              </h1>
              <p className="text-xs text-muted-foreground">
                Missing in-transit quantities remain locked in WH-TRANSIT-VIRTUAL until formal
                investigation & controller resolution.
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Exception #</th>
                <th className="px-4 py-3">Transfer #</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3 text-right">Discrepancy</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {exceptions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-muted-foreground">
                    No open or historical transfer discrepancy cases found.
                  </td>
                </tr>
              ) : (
                exceptions.map((exc: any) => (
                  <tr key={exc.id}>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {exc.exceptionNumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-indigo-600">
                      {exc.transfer?.transferNumber}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className="bg-amber-100 text-amber-900">{exc.category}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {exc.transferItem?.inventoryItem?.inventoryCode}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-rose-700">
                      {Number(exc.quantityDiscrepancy).toFixed(4)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline">{exc.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to="/inventory/transfers/exceptions/$exceptionId"
                        params={{ exceptionId: String(exc.id) }}
                      >
                        <Button size="sm" variant="outline" className="text-xs">
                          Investigate
                        </Button>
                      </Link>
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

  if (detailQuery.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading investigation case...</div>;
  }

  const exc = detailQuery.data as any;
  if (!exc) {
    return <div className="p-6 text-sm text-rose-600">Exception case not found.</div>;
  }

  const isResolved = exc.status === 'RESOLVED' || exc.status === 'CLOSED';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <SearchCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{exc.exceptionNumber}</h1>
              <Badge className="bg-amber-100 text-amber-900">{exc.category}</Badge>
              <Badge variant="outline">{exc.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Transfer: {exc.transfer?.transferNumber} • Discrepancy:{' '}
              <strong className="font-mono text-rose-700">
                {Number(exc.quantityDiscrepancy).toFixed(4)}
              </strong>{' '}
              units (Expected {Number(exc.quantityExpected).toFixed(4)} vs Actual{' '}
              {Number(exc.quantityActual).toFixed(4)})
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border p-3.5 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Step 1: Investigator Findings Submission */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
          1. Investigator Root-Cause Findings & Evidence
        </h3>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Investigation Notes & Root Cause *
            </label>
            <Textarea
              rows={3}
              disabled={isResolved}
              placeholder="Document carrier seal inspection, CCTV check, weighbridge records..."
              value={investigationNotes || exc.investigationNotes || ''}
              onChange={(e) => setInvestigationNotes(e.target.value)}
            />
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Proposed Resolution Classification *
              </label>
              <select
                disabled={isResolved}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                value={proposedResolution}
                onChange={(e) => setProposedResolution(e.target.value)}
              >
                {RESOLUTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Supporting Evidence Document URL
              </label>
              <Input
                disabled={isResolved}
                placeholder="https://storage.company.local/claims/incident-report.pdf"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
              />
            </div>
          </div>
        </div>

        {!isResolved && (
          <div className="flex justify-end">
            <Button
              variant="outline"
              disabled={submitFindingsMutation.isPending}
              onClick={() => submitFindingsMutation.mutate()}
            >
              {submitFindingsMutation.isPending
                ? 'Submitting Findings...'
                : 'Submit Investigation Findings'}
            </Button>
          </div>
        )}
      </div>

      {/* Step 2: Independent Controller Resolution & Compensating Adjustment */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-indigo-950">
          <Gavel className="h-5 w-5 text-indigo-600" />
          <h3 className="text-sm font-bold uppercase tracking-wider">
            2. Independent Controller Approval & Compensating Transit Adjustment
          </h3>
        </div>
        <p className="text-xs text-slate-600">
          Separation of Duties enforced: the controller approving this resolution cannot be the
          assigned investigator. Approving a shortage loss posts an atomic compensating{' '}
          <span className="font-mono font-semibold">STOCK_ADJUSTMENT</span> out of{' '}
          <span className="font-mono font-semibold">WH-TRANSIT-VIRTUAL</span>.
        </p>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Controller Resolution Approval Notes
          </label>
          <Input
            disabled={isResolved}
            placeholder="Insurance claim reference, write-off authorization code..."
            value={resolutionNotes}
            onChange={(e) => setResolutionNotes(e.target.value)}
          />
        </div>

        {!isResolved && (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={resolveMutation.isPending}
              onClick={() => resolveMutation.mutate(false)}
              className="border-rose-200 text-rose-700 hover:bg-rose-50"
            >
              Return for Further Investigation
            </Button>
            <Button
              disabled={resolveMutation.isPending}
              onClick={() => resolveMutation.mutate(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {resolveMutation.isPending
                ? 'Posting Compensating Adjustment...'
                : 'Approve Resolution & Reconcile Transit Custody'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

