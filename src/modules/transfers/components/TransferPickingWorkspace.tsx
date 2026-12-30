/**
 * Warehouse Transfer Picking Workspace (Barcode Scanner, Bin Guidance, Batch & Serial Verification)
 * Feature: 011-inventory-transfers (US3: T032)
 */

import React, { useState } from 'react';
import {
  ScanBarcode,
  MapPin,
  PackageCheck,
  Hash,
  Layers,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useTransferPickingStore } from '../stores/transfer-picking.store';
import {
  scanPickingItemServerFn,
  completePickingSlipServerFn,
} from '../api/transfer-pickings.api';

export interface TransferPickingWorkspaceProps {
  companyId: string;
  transferId: string;
  transferNumber: string;
  actorEmployeeId: string;
  onCompleted?: () => void;
}

export const TransferPickingWorkspace: React.FC<TransferPickingWorkspaceProps> = ({
  companyId,
  transferNumber,
  actorEmployeeId,
  onCompleted,
}) => {
  const {
    activePickingId,
    pickingNumber,
    items,
    barcodeInput,
    setBarcodeInput,
    updateItemPickedQuantity,
    addSerialToItem,
    removeSerialFromItem,
    getCompletionPercentage,
  } = useTransferPickingStore();

  const [serialDraftByLine, setSerialDraftByLine] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleConfirmLine = async (pickingItemId: string) => {
    const line = items.find((i) => i.pickingItemId === pickingItemId);
    if (!line || !activePickingId) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      await scanPickingItemServerFn({
        data: {
          companyId,
          pickingId: activePickingId,
          pickingItemId: line.pickingItemId,
          quantityPicked: line.quantityPicked,
          barcodeScanned: barcodeInput || line.barcodeScanned || line.inventoryCode,
          locationId: line.locationId,
          batchId: line.batchId,
          serialNumbers: line.serialNumbers.length > 0 ? line.serialNumbers : undefined,
          actorEmployeeId,
        },
      });
      setSuccessMessage(`Verified line ${line.inventoryCode} (${line.quantityPicked} picked).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to verify picking scan.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompletePicking = async () => {
    if (!activePickingId) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      await completePickingSlipServerFn({
        data: {
          companyId,
          pickingId: activePickingId,
          actorEmployeeId,
          notes: 'Picking completed via Warehouse Picking Workspace',
        },
      });
      setSuccessMessage(`Picking slip ${pickingNumber} completed and staged for dispatch.`);
      onCompleted?.();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to complete picking slip.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <ScanBarcode className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Warehouse Picking Workspace • {transferNumber}
            </h2>
            <p className="text-xs text-muted-foreground">
              Picking Slip: {pickingNumber || 'Unassigned'} • Progress: {getCompletionPercentage()}%
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={busy || !activePickingId}
          onClick={handleCompletePicking}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <PackageCheck className="h-4 w-4" />
          Complete Picking Session
        </button>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Barcode Scanner Input Bar */}
      <div className="flex items-center gap-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
        <ScanBarcode className="h-5 w-5 text-indigo-600" />
        <input
          type="text"
          value={barcodeInput}
          onChange={(e) => setBarcodeInput(e.target.value)}
          placeholder="Scan or type item barcode / SKU to verify..."
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {/* Picking Lines */}
      <div className="space-y-4">
        {items.length === 0 ? (
          <div className="rounded-lg border border-slate-200 p-8 text-center text-xs text-muted-foreground">
            No active picking items loaded for this transfer.
          </div>
        ) : (
          items.map((line) => (
            <div
              key={line.pickingItemId}
              className="rounded-lg border border-slate-200 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {line.inventoryCode}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">({line.sku})</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                    Bin: {line.locationCode || 'Default Storage'}
                  </span>
                  {line.batchNumber && (
                    <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 font-mono text-blue-700">
                      <Layers className="h-3 w-3" />
                      Batch: {line.batchNumber}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600">
                  Target to Pick:{' '}
                  <span className="font-mono font-bold text-slate-900">
                    {line.quantityToPick}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-slate-700">Picked Qty:</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0"
                    value={line.quantityPicked}
                    onChange={(e) =>
                      updateItemPickedQuantity(line.pickingItemId, e.target.value)
                    }
                    className="w-28 rounded border border-slate-300 px-2 py-1 text-right font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConfirmLine(line.pickingItemId)}
                    className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Verify Scan
                  </button>
                </div>
              </div>

              {line.isSerialTracked && (
                <div className="border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2">
                    <Hash className="h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Scan serial number..."
                      value={serialDraftByLine[line.pickingItemId] || ''}
                      onChange={(e) =>
                        setSerialDraftByLine((prev) => ({
                          ...prev,
                          [line.pickingItemId]: e.target.value,
                        }))
                      }
                      className="rounded border border-slate-300 px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = serialDraftByLine[line.pickingItemId] || '';
                        if (val.trim()) {
                          addSerialToItem(line.pickingItemId, val.trim());
                          setSerialDraftByLine((prev) => ({
                            ...prev,
                            [line.pickingItemId]: '',
                          }));
                        }
                      }}
                      className="rounded bg-secondary px-2.5 py-1 text-xs font-medium text-foreground"
                    >
                      Add Serial
                    </button>
                  </div>

                  {line.serialNumbers.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {line.serialNumbers.map((sn) => (
                        <span
                          key={sn}
                          className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs text-slate-700"
                        >
                          {sn}
                          <button
                            type="button"
                            onClick={() => removeSerialFromItem(line.pickingItemId, sn)}
                            className="text-red-500 hover:text-red-700"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

