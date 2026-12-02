/**
 * Outstanding In-Transit Balance Card (WH-TRANSIT-VIRTUAL Custody Breakdown)
 * Feature: 011-inventory-transfers (US7: T055)
 */

import React from 'react';
import { Truck, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export interface TransferOutstandingTransitCardProps {
  items: Array<{
    id: string | number;
    inventoryItem?: {
      inventoryCode?: string;
      productVariant?: {
        product?: { name?: string };
      };
    };
    quantityApproved: string | number;
    quantityDispatched: string | number;
    quantityReceivedGood: string | number;
    quantityReceivedDamaged: string | number;
    quantityReconciledLoss: string | number;
    quantityCancelled: string | number;
  }>;
}

export const TransferOutstandingTransitCard: React.FC<TransferOutstandingTransitCardProps> = ({
  items,
}) => {
  const rows = items.map((item) => {
    const approved = Number(item.quantityApproved || 0);
    const dispatched = Number(item.quantityDispatched || 0);
    const good = Number(item.quantityReceivedGood || 0);
    const damaged = Number(item.quantityReceivedDamaged || 0);
    const loss = Number(item.quantityReconciledLoss || 0);
    const cancelled = Number(item.quantityCancelled || 0);
    const inTransit = Math.max(0, dispatched - good - damaged - loss);
    const remainingToDispatch = Math.max(0, approved - dispatched - cancelled);

    return {
      id: String(item.id),
      sku: item.inventoryItem?.inventoryCode ?? `ITEM-${item.id}`,
      name: item.inventoryItem?.productVariant?.product?.name ?? '',
      approved,
      dispatched,
      good,
      damaged,
      loss,
      inTransit,
      remainingToDispatch,
    };
  });

  const totalInTransit = rows.reduce((acc, r) => acc + r.inTransit, 0);

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Truck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Singleton Virtual Transit Warehouse Custody (WH-TRANSIT-VIRTUAL)
            </h3>
            <p className="text-xs text-slate-600">
              Formula: Dispatched − (Received Good + Received Damaged + Reconciled Loss)
            </p>
          </div>
        </div>
        <Badge
          className={
            totalInTransit > 0
              ? 'bg-indigo-600 text-white font-mono'
              : 'bg-emerald-100 text-emerald-800 border-emerald-200 font-mono'
          }
        >
          {totalInTransit > 0 ? (
            <span className="flex items-center gap-1">
              <ShieldAlert className="h-3.5 w-3.5" />
              Outstanding In-Transit: {totalInTransit.toFixed(4)}
            </span>
          ) : (
            <span className="flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              All Transit Custody Reconciled (0.0000)
            </span>
          )}
        </Badge>
      </div>

      <div className="overflow-x-auto rounded-lg border border-indigo-100 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-3.5 py-2.5">SKU</th>
              <th className="px-3.5 py-2.5 text-right">Approved</th>
              <th className="px-3.5 py-2.5 text-right">Dispatched</th>
              <th className="px-3.5 py-2.5 text-right">Rcvd Good</th>
              <th className="px-3.5 py-2.5 text-right">Quarantine Dmg</th>
              <th className="px-3.5 py-2.5 text-right">Reconciled Loss</th>
              <th className="px-3.5 py-2.5 text-right font-bold text-indigo-700">
                Active In-Transit
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3.5 py-2.5">
                  <span className="font-mono font-semibold text-slate-900">{r.sku}</span>
                  {r.name && <span className="ml-2 text-muted-foreground">{r.name}</span>}
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono">{r.approved.toFixed(4)}</td>
                <td className="px-3.5 py-2.5 text-right font-mono">{r.dispatched.toFixed(4)}</td>
                <td className="px-3.5 py-2.5 text-right font-mono text-emerald-700">
                  {r.good.toFixed(4)}
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono text-amber-700">
                  {r.damaged.toFixed(4)}
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono text-rose-700">
                  {r.loss.toFixed(4)}
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono font-bold text-indigo-700">
                  {r.inTransit.toFixed(4)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

