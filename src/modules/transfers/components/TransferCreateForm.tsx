/**
 * Transfer Request Creation & Draft Builder Form
 * Feature: 011-inventory-transfers (US1: T018)
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRightLeft,
  Plus,
  Trash2,
  Send,
  Save,
  AlertTriangle,
  CheckCircle2,
  Warehouse,
} from 'lucide-react';
import { useTransferDraftStore } from '../stores/transfer-draft.store';
import { createTransferRequestServerFn } from '../api/transfer-requests.api';
import type { TransferDTO } from '../types/transfer.types';
import { toTransferDecimal } from '../utils/transfer-math';
import { DatePicker } from '@/components/ui/date-picker';

export interface WarehouseOption {
  id: string;
  warehouseCode: string;
  name: string;
}

export interface TransferCreateFormProps {
  companyId: string;
  warehouses: WarehouseOption[];
  actorEmployeeId?: string;
  onSuccess?: (transferId: string) => void;
}

export const TransferCreateForm: React.FC<TransferCreateFormProps> = ({
  companyId,
  warehouses,
  actorEmployeeId,
  onSuccess,
}) => {
  const { t } = useTranslation('transfers');
  const {
    sourceWarehouseId,
    destinationWarehouseId,
    priority,
    expectedShipDate,
    expectedArrivalDate,
    reason,
    notes,
    lines,
    setSourceWarehouse,
    setDestinationWarehouse,
    setPriority,
    setDates,
    setReason,
    setNotes,
    addOrUpdateLine,
    updateLineQuantity,
    removeLine,
    resetDraft,
    getTotalQuantity,
    getTotalEstimatedValue,
  } = useTransferDraftStore();

  const [newItemId, setNewItemId] = useState('');
  const [newItemCode, setNewItemCode] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [newItemUomId, setNewItemUomId] = useState('1');
  const [newItemUomCode, setNewItemUomCode] = useState('EA');
  const [newItemQty, setNewItemQty] = useState('1.0000');
  const [newItemAvailable, setNewItemAvailable] = useState('100.0000');
  const [newItemCost, setNewItemCost] = useState('0.0000');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filter out any Virtual Transit Warehouse from manual dropdown selection (FR-005)
  const selectableWarehouses = warehouses.filter(
    (wh) => wh.warehouseCode !== 'WH-TRANSIT-VIRTUAL'
  );

  const handleAddLine = () => {
    if (!newItemId.trim()) {
      setErrorMessage('Please enter or select an Inventory Item ID.');
      return;
    }
    setErrorMessage(null);
    addOrUpdateLine({
      inventoryItemId: newItemId.trim(),
      inventoryCode: newItemCode.trim() || `INV-${newItemId.trim()}`,
      productName: newItemName.trim() || `Item #${newItemId.trim()}`,
      sku: newItemCode.trim() || `SKU-${newItemId.trim()}`,
      uomId: newItemUomId.trim() || '1',
      uomCode: newItemUomCode.trim() || 'EA',
      quantityRequested: newItemQty,
      availableAtSource: newItemAvailable,
      unitCost: newItemCost,
      notes: '',
    });
    setNewItemId('');
    setNewItemCode('');
    setNewItemName('');
    setNewItemQty('1.0000');
  };

  const handleSave = async (submitImmediately: boolean) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!sourceWarehouseId || !destinationWarehouseId) {
      setErrorMessage('Both Source Warehouse and Destination Warehouse are required.');
      return;
    }
    if (sourceWarehouseId === destinationWarehouseId) {
      setErrorMessage('Source Warehouse and Destination Warehouse must be distinct.');
      return;
    }
    if (lines.length === 0) {
      setErrorMessage('Please add at least one line item to the transfer request.');
      return;
    }

    try {
      setSubmitting(true);
      const created = (await createTransferRequestServerFn({
        data: {
          companyId,
          sourceWarehouseId,
          destinationWarehouseId,
          priority,
          expectedShipDate: expectedShipDate || null,
          expectedArrivalDate: expectedArrivalDate || null,
          reason: reason || null,
          notes: notes || null,
          submitImmediately,
          requestedByEmployeeId: actorEmployeeId || null,
          items: lines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            uomId: l.uomId,
            quantityRequested: l.quantityRequested,
            notes: l.notes || null,
          })),
        },
      })) as TransferDTO;

      setSuccessMessage(
        submitImmediately
          ? `Transfer ${created.transferNumber} submitted for approval.`
          : `Transfer draft ${created.transferNumber} saved.`
      );
      resetDraft();
      onSuccess?.(created.id.toString());
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create transfer request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <ArrowRightLeft className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {t('requests.newTransfer', 'Create Inter-Warehouse Transfer Request')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('subtitle', 'Three-Step ERP Workflow via Singleton Virtual Transit Warehouse')}
            </p>
          </div>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>{t('requests.totalQty', 'Total Qty:')} <span className="font-semibold text-slate-900">{getTotalQuantity()}</span></div>
          <div>{t('requests.estValue', 'Est. Value:')} <span className="font-semibold text-slate-900">{getTotalEstimatedValue()}</span></div>
        </div>
      </div>

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Warehouse & Priority Selection */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Source Warehouse (Origin) *
          </label>
          <div className="relative">
            <select
              value={sourceWarehouseId}
              onChange={(e) => setSourceWarehouse(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Select Source Warehouse...</option>
              {selectableWarehouses.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  [{wh.warehouseCode}] {wh.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Destination Warehouse (Receiving) *
          </label>
          <select
            value={destinationWarehouseId}
            onChange={(e) => setDestinationWarehouse(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Select Destination Warehouse...</option>
            {selectableWarehouses
              .filter((wh) => wh.id !== sourceWarehouseId)
              .map((wh) => (
                <option key={wh.id} value={wh.id}>
                  [{wh.warehouseCode}] {wh.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Priority *
          </label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as any)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          >
            <option value="LOW">LOW</option>
            <option value="NORMAL">NORMAL</option>
            <option value="HIGH">HIGH</option>
            <option value="URGENT">URGENT</option>
          </select>
        </div>
      </div>

      {/* Dates & Reason */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Expected Dispatch Date
          </label>
          <DatePicker
            value={expectedShipDate}
            onChange={(val) => setDates(val, expectedArrivalDate)}
            className="h-9 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Expected Receipt Date
          </label>
          <DatePicker
            value={expectedArrivalDate}
            onChange={(val) => setDates(expectedShipDate, val)}
            className="h-9 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Transfer Reason
          </label>
          <input
            type="text"
            placeholder="e.g., Weekly store stock replenishment"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Add Line Item Bar */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
          <Warehouse className="h-3.5 w-3.5" />
          Add Transfer Line Item
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
          <input
            type="text"
            placeholder="Inventory Item ID *"
            value={newItemId}
            onChange={(e) => setNewItemId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <input
            type="text"
            placeholder="Item Code / SKU"
            value={newItemCode}
            onChange={(e) => setNewItemCode(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <input
            type="text"
            placeholder="Product Name"
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <input
            type="text"
            placeholder="UOM ID (e.g. 1)"
            value={newItemUomId}
            onChange={(e) => setNewItemUomId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <input
            type="number"
            step="0.0001"
            min="0.0001"
            placeholder="Quantity *"
            value={newItemQty}
            onChange={(e) => setNewItemQty(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={handleAddLine}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Line
          </button>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Item Code</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">UOM</th>
              <th className="px-4 py-3 text-right">Source Avail.</th>
              <th className="px-4 py-3 text-right">Requested Qty</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No line items added yet.
                </td>
              </tr>
            ) : (
              lines.map((line) => {
                const exceedsAvail = toTransferDecimal(line.quantityRequested).greaterThan(
                  toTransferDecimal(line.availableAtSource)
                );
                return (
                  <tr key={line.inventoryItemId}>
                    <td className="px-4 py-3 font-mono text-xs font-medium text-slate-800">
                      {line.inventoryCode}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{line.productName}</td>
                    <td className="px-4 py-3 text-slate-600">{line.uomCode}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                      {line.availableAtSource}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        value={line.quantityRequested}
                        onChange={(e) =>
                          updateLineQuantity(line.inventoryItemId, e.target.value)
                        }
                        className={`w-28 rounded border px-2 py-1 text-right font-mono text-xs ${
                          exceedsAvail
                            ? 'border-amber-400 bg-amber-50 text-amber-900'
                            : 'border-slate-300'
                        }`}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeLine(line.inventoryItemId)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Notes & Actions */}
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">
          Additional Operational Notes
        </label>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Special handling instructions or vehicle notes..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSave(false)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          Save as Draft
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSave(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          Submit for Approval
        </button>
      </div>
    </div>
  );
};

