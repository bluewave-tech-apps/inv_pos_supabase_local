/**
 * Company-Wide Virtual Transit Warehouse & Transfer Policy Settings View
 * Feature: 011-inventory-transfers (US11: T078)
 */

import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Settings2, ShieldCheck, CheckCircle2, AlertCircle, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  getTransferSettingsFn,
  updateTransferSettingsFn,
} from '../api/transfer-settings.api';

export interface TransferSettingsViewProps {
  companyId: string;
  actorEmployeeId: string;
}

export const TransferSettingsView: React.FC<TransferSettingsViewProps> = ({
  companyId,
  actorEmployeeId,
}) => {
  const queryClient = useQueryClient();

  const [allowPartialDispatch, setAllowPartialDispatch] = useState(true);
  const [allowPartialReceipt, setAllowPartialReceipt] = useState(true);
  const [allowOverReceipt, setAllowOverReceipt] = useState(false);
  const [requirePhotoOnDamage, setRequirePhotoOnDamage] = useState(true);
  const [defaultAgingSlaHours, setDefaultAgingSlaHours] = useState(48);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const { data: settings, isLoading } = useQuery({
    queryKey: ['transfers', 'settings', companyId],
    queryFn: () => getTransferSettingsFn({ data: { companyId } }),
  });

  useEffect(() => {
    if (settings) {
      setAllowPartialDispatch(settings.allowPartialDispatch);
      setAllowPartialReceipt(settings.allowPartialReceipt);
      setAllowOverReceipt(settings.allowOverReceipt);
      setRequirePhotoOnDamage(settings.requirePhotoOnDamage);
      setDefaultAgingSlaHours(settings.defaultAgingSlaHours);
    }
  }, [settings]);

  const updateMutation = useMutation({
    mutationFn: () =>
      updateTransferSettingsFn({
        data: {
          companyId,
          allowPartialDispatch,
          allowPartialReceipt,
          allowOverReceipt,
          requirePhotoOnDamage,
          defaultAgingSlaHours: Number(defaultAgingSlaHours),
          actorEmployeeId,
        },
      }),
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message: 'Company transfer governance policies updated.',
      });
      queryClient.invalidateQueries({ queryKey: ['transfers', 'settings', companyId] });
    },
    onError: (err: Error) => {
      setFeedback({ type: 'error', message: err.message });
    },
  });

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading transfer governance settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Settings2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Company-Wide Transit Warehouse & Transfer Policy Administration
            </h1>
            <p className="text-xs text-muted-foreground">
              Configure singleton Virtual Transit Warehouse custody, partial fulfillment rules,
              quarantine photo evidence, and in-transit SLA thresholds.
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
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Singleton Virtual Transit Warehouse Card */}
      {settings && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Singleton Company-Wide Virtual Transit Warehouse
              </h2>
            </div>
            <Badge className="bg-indigo-600 text-white font-mono">
              {settings.transitWarehouseCode}
            </Badge>
          </div>
          <p className="text-xs text-slate-600">
            Name: <strong>{settings.transitWarehouseName}</strong> (Warehouse ID:{' '}
            <span className="font-mono">#{settings.transitWarehouseId}</span>). Protected from POS
            sales issues, direct purchase receipts, and non-transfer reservations.
          </p>
        </div>
      )}

      {/* Governance Policies Form */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-700">
          Transfer Operational Governance Policies
        </h3>

        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5">
            <div>
              <div className="font-semibold text-slate-900">Allow Partial Dispatches</div>
              <div className="text-xs text-muted-foreground">
                Permit source warehouses to ship approved transfers across multiple staggered
                shipments.
              </div>
            </div>
            <input
              type="checkbox"
              checked={allowPartialDispatch}
              onChange={(e) => setAllowPartialDispatch(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5">
            <div>
              <div className="font-semibold text-slate-900">Allow Partial Receipts</div>
              <div className="text-xs text-muted-foreground">
                Permit destination warehouses to receive dispatched shipments incrementally.
              </div>
            </div>
            <input
              type="checkbox"
              checked={allowPartialReceipt}
              onChange={(e) => setAllowPartialReceipt(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5">
            <div>
              <div className="font-semibold text-slate-900">Allow Over-Receipts</div>
              <div className="text-xs text-muted-foreground">
                When disabled (recommended), receiving more than the dispatched quantity is strictly
                blocked.
              </div>
            </div>
            <input
              type="checkbox"
              checked={allowOverReceipt}
              onChange={(e) => setAllowOverReceipt(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5">
            <div>
              <div className="font-semibold text-slate-900">
                Require Photographic Evidence on Damaged Goods
              </div>
              <div className="text-xs text-muted-foreground">
                Mandate damage reason and photo URLs before routing damaged items into quarantine.
              </div>
            </div>
            <input
              type="checkbox"
              checked={requirePhotoOnDamage}
              onChange={(e) => setRequirePhotoOnDamage(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
          </label>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3.5">
            <div>
              <div className="font-semibold text-slate-900">
                Default In-Transit Aging SLA Threshold (Hours)
              </div>
              <div className="text-xs text-muted-foreground">
                Shipments remaining in WH-TRANSIT-VIRTUAL beyond this threshold are flagged as
                overdue.
              </div>
            </div>
            <Input
              type="number"
              min="1"
              max="720"
              className="w-28 text-right font-mono"
              value={defaultAgingSlaHours}
              onChange={(e) => setDefaultAgingSlaHours(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button
            onClick={() => updateMutation.mutate()}
            disabled={updateMutation.isPending}
            className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Save className="h-4 w-4" />
            {updateMutation.isPending ? 'Saving Policies...' : 'Save Transfer Governance Policies'}
          </Button>
        </div>
      </div>
    </div>
  );
};

