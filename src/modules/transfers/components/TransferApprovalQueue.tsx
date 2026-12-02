/**
 * Multi-Tier Transfer Approval Queue Component
 * Feature: 011-inventory-transfers (US1: T019)
 */

import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import {
  approveTransferRequestServerFn,
  rejectTransferRequestServerFn,
  returnTransferForCorrectionServerFn,
} from '../api/transfer-requests.api';

export interface PendingTransferQueueItem {
  id: string;
  transferNumber: string;
  priority: string;
  submittedAt: string | null;
  reason: string | null;
  sourceWarehouse: { id: string; warehouseCode: string; name: string };
  destinationWarehouse: { id: string; warehouseCode: string; name: string };
  requestedBy: { id: string; firstName: string; lastName: string; employeeNumber: string };
  items: Array<{
    id: string;
    quantityRequested: string;
    unitCost: string | null;
    inventoryItem: { id: string; inventoryCode: string };
    productVariant: { id: string; sku: string; variantName: string };
    uom: { id: string; code: string; name: string };
  }>;
}

export interface TransferApprovalQueueProps {
  companyId: string;
  approverEmployeeId: string;
  items: PendingTransferQueueItem[];
  onRefresh?: () => void;
}

export const TransferApprovalQueue: React.FC<TransferApprovalQueueProps> = ({
  companyId,
  approverEmployeeId,
  items,
  onRefresh,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasonByTransfer, setReasonByTransfer] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleApprove = async (transferId: string) => {
    setErrorMessage(null);
    setBusyId(transferId);
    try {
      await approveTransferRequestServerFn({
        data: {
          transferId,
          companyId,
          approverEmployeeId,
          approvalLevel: 1,
          comments: reasonByTransfer[transferId] || 'Approved via Transfer Approval Queue',
        },
      });
      onRefresh?.();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (transferId: string) => {
    const reason = (reasonByTransfer[transferId] || '').trim();
    if (reason.length < 3) {
      setErrorMessage('Please enter a rejection reason (minimum 3 characters) before rejecting.');
      return;
    }
    setErrorMessage(null);
    setBusyId(transferId);
    try {
      await rejectTransferRequestServerFn({
        data: {
          transferId,
          companyId,
          approverEmployeeId,
          rejectionReason: reason,
        },
      });
      onRefresh?.();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Rejection failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReturn = async (transferId: string) => {
    const reason = (reasonByTransfer[transferId] || '').trim();
    if (reason.length < 3) {
      setErrorMessage('Please enter a correction note (minimum 3 characters) before returning.');
      return;
    }
    setErrorMessage(null);
    setBusyId(transferId);
    try {
      await returnTransferForCorrectionServerFn({
        data: {
          transferId,
          companyId,
          approverEmployeeId,
          correctionReason: reason,
        },
      });
      onRefresh?.();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Return for correction failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Transfer Approval Queue ({items.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Enforces Separation of Duties & Atomic Source Stock Reservation upon final approval
            </p>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-muted-foreground">
          No pending transfer requests awaiting approval.
        </div>
      ) : (
        items.map((trf) => {
          const isSelfRequest = trf.requestedBy.id === approverEmployeeId;
          return (
            <div
              key={trf.id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-indigo-600">
                      {trf.transferNumber}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      {trf.priority}
                    </span>
                    {isSelfRequest && (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                        Self-Approval Blocked (SoD)
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-medium">
                      [{trf.sourceWarehouse.warehouseCode}] {trf.sourceWarehouse.name}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-medium">
                      [{trf.destinationWarehouse.warehouseCode}] {trf.destinationWarehouse.name}
                    </span>
                  </div>
                </div>

                <div className="text-right text-xs text-muted-foreground">
                  <div>
                    Requested by: {trf.requestedBy.firstName} {trf.requestedBy.lastName} (
                    {trf.requestedBy.employeeNumber})
                  </div>
                  <div>Lines: {trf.items.length}</div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-xs">
                  <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Variant / SKU</th>
                      <th className="px-3 py-2">UOM</th>
                      <th className="px-3 py-2 text-right">Requested Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {trf.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 font-mono">{item.inventoryItem.inventoryCode}</td>
                        <td className="px-3 py-2">
                          {item.productVariant.variantName} ({item.productVariant.sku})
                        </td>
                        <td className="px-3 py-2">{item.uom.code}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold">
                          {item.quantityRequested}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 pt-2 md:flex-row md:items-center md:justify-between">
                <input
                  type="text"
                  placeholder="Review comments / rejection or correction reason..."
                  value={reasonByTransfer[trf.id] || ''}
                  onChange={(e) =>
                    setReasonByTransfer((prev) => ({ ...prev, [trf.id]: e.target.value }))
                  }
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === trf.id}
                    onClick={() => handleReturn(trf.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Return to Draft
                  </button>
                  <button
                    type="button"
                    disabled={busyId === trf.id}
                    onClick={() => handleReject(trf.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={busyId === trf.id || isSelfRequest}
                    onClick={() => handleApprove(trf.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve & Reserve Stock
                  </button>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

