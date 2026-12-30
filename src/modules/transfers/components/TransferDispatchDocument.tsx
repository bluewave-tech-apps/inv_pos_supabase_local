/**
 * Printable Transfer Dispatch Note & Shipping Manifest Document
 * Feature: 011-inventory-transfers (US4: T039)
 */

import React from 'react';
import { Printer, Truck, Warehouse, Calendar, FileCheck2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export interface TransferDispatchDocumentProps {
  transferNumber: string;
  dispatchNumber: string;
  manifestNumber?: string | null;
  dispatchedAt: string;
  sourceWarehouseName: string;
  destinationWarehouseName: string;
  carrierName?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  vehiclePlateNumber?: string | null;
  trackingNumber?: string | null;
  dispatchedByName?: string;
  notes?: string | null;
  items: Array<{
    id: string;
    inventoryCode: string;
    productName?: string;
    batchNumber?: string | null;
    quantityDispatched: string;
    unitCost?: string;
    serialNumbers?: string[] | null;
  }>;
}

export const TransferDispatchDocument: React.FC<TransferDispatchDocumentProps> = ({
  transferNumber,
  dispatchNumber,
  manifestNumber,
  dispatchedAt,
  sourceWarehouseName,
  destinationWarehouseName,
  carrierName,
  driverName,
  driverPhone,
  vehiclePlateNumber,
  trackingNumber,
  dispatchedByName,
  notes,
  items,
}) => {
  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm print:border-0 print:shadow-none">
      {/* Header Toolbar (Hidden on print) */}
      <div className="mb-6 flex items-center justify-between border-b border-slate-100 pb-4 print:hidden">
        <div className="flex items-center gap-2">
          <FileCheck2 className="h-5 w-5 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-700">
            Official Transfer Dispatch Note & Manifest
          </span>
        </div>
        <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5">
          <Printer className="h-4 w-4" />
          Print Dispatch Note
        </Button>
      </div>

      {/* Document Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
            Inter-Warehouse Stock Transfer Manifest
          </p>
          <h2 className="mt-1 text-2xl font-bold text-slate-900">{dispatchNumber}</h2>
          <p className="mt-1 text-sm text-slate-600">
            Transfer Reference: <span className="font-mono font-semibold">{transferNumber}</span>
          </p>
          {manifestNumber && (
            <p className="text-xs text-muted-foreground">
              Manifest #: <span className="font-mono">{manifestNumber}</span>
            </p>
          )}
        </div>

        <div className="flex flex-col items-end gap-1.5 text-right">
          <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 font-mono">
            VIRTUAL TRANSIT CUSTODY (WH-TRANSIT-VIRTUAL)
          </Badge>
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Dispatched: {new Date(dispatchedAt).toLocaleString()}</span>
          </div>
          {/* Barcode Representation */}
          <div className="mt-1 rounded border border-slate-300 bg-slate-50 px-3 py-1 font-mono text-xs tracking-widest text-slate-800">
            ||| |||| | ||| {dispatchNumber} ||| ||
          </div>
        </div>
      </div>

      {/* Custody Route & Carrier Details */}
      <div className="my-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
            <Warehouse className="h-3.5 w-3.5 text-muted-foreground" />
            Origin Warehouse (Source)
          </div>
          <p className="mt-1.5 text-sm font-bold text-slate-900">{sourceWarehouseName}</p>
          {dispatchedByName && (
            <p className="mt-1 text-xs text-slate-600">Dispatched by: {dispatchedByName}</p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
            <Warehouse className="h-3.5 w-3.5 text-indigo-500" />
            Destination Warehouse
          </div>
          <p className="mt-1.5 text-sm font-bold text-slate-900">{destinationWarehouseName}</p>
          <p className="mt-1 text-xs text-indigo-600 font-medium">
            In-Transit Custodian: WH-TRANSIT-VIRTUAL
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
            <Truck className="h-3.5 w-3.5 text-emerald-600" />
            Carrier & Vehicle Logistics
          </div>
          <p className="mt-1.5 text-sm font-semibold text-slate-900">
            {carrierName || 'Internal Fleet'}
          </p>
          <p className="text-xs text-slate-600">
            Driver: {driverName || '—'} {driverPhone ? `(${driverPhone})` : ''}
          </p>
          <p className="text-xs text-slate-600">
            Plate: <span className="font-mono">{vehiclePlateNumber || '—'}</span>
            {trackingNumber ? ` • Tracking: ${trackingNumber}` : ''}
          </p>
        </div>
      </div>

      {/* Dispatched Items Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-2.5">#</th>
              <th className="px-4 py-2.5">SKU / Inventory Code</th>
              <th className="px-4 py-2.5">Batch / Lot</th>
              <th className="px-4 py-2.5">Serial Numbers</th>
              <th className="px-4 py-2.5 text-right">Qty Dispatched</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, idx) => (
              <tr key={item.id}>
                <td className="px-4 py-2.5 text-xs text-muted-foreground">{idx + 1}</td>
                <td className="px-4 py-2.5">
                  <div className="font-mono font-semibold text-slate-900">{item.inventoryCode}</div>
                  {item.productName && (
                    <div className="text-xs text-muted-foreground">{item.productName}</div>
                  )}
                </td>
                <td className="px-4 py-2.5 font-mono text-xs text-slate-700">
                  {item.batchNumber || '—'}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-600">
                  {item.serialNumbers && item.serialNumbers.length > 0
                    ? item.serialNumbers.join(', ')
                    : '—'}
                </td>
                <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                  {Number(item.quantityDispatched).toFixed(4)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {notes && (
        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          <span className="font-semibold text-slate-700">Dispatch Remarks: </span>
          {notes}
        </div>
      )}

      {/* Signature Blocks */}
      <div className="mt-10 grid grid-cols-3 gap-8 pt-6 border-t border-slate-200 text-xs text-slate-600">
        <div>
          <p className="font-semibold text-slate-800">Source Warehouse Dispatcher</p>
          <div className="mt-8 border-b border-dashed border-slate-400" />
          <p className="mt-1 text-[11px] text-muted-foreground">Name, Signature & Date</p>
        </div>
        <div>
          <p className="font-semibold text-slate-800">Carrier / Driver Custody Handover</p>
          <div className="mt-8 border-b border-dashed border-slate-400" />
          <p className="mt-1 text-[11px] text-muted-foreground">Driver Name, Plate & Signature</p>
        </div>
        <div>
          <p className="font-semibold text-slate-800">Destination Warehouse Receiver</p>
          <div className="mt-8 border-b border-dashed border-slate-400" />
          <p className="mt-1 text-[11px] text-muted-foreground">Receiving Officer Signature & Stamp</p>
        </div>
      </div>
    </div>
  );
};

