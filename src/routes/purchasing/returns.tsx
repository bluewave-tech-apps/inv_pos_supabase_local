/**
 * Purchase Returns Route
 * Feature: 010-transactions-management (US6: T049)
 */

import { createFileRoute } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Undo2, Plus, CheckCircle2 } from 'lucide-react';
import { formatLocaleCurrency } from '@/lib/i18n/format';
import {
  listPurchaseReturnsServerFn,
  createPurchaseReturnServerFn,
  postPurchaseReturnServerFn,
} from '@/modules/purchasing/api/purchase-returns.api';
import { PurchaseReturnDialog } from '@/modules/purchasing/components/returns/PurchaseReturnDialog';

export const Route = createFileRoute('/purchasing/returns')({
  component: PurchaseReturnsPage,
});

function PurchaseReturnsPage() {
  const { t, i18n } = useTranslation('purchasing');
  const [returns, setReturns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  const loadReturns = async () => {
    setLoading(true);
    try {
      const res = await listPurchaseReturnsServerFn({ data: { companyId: '1', limit: 50 } });
      setReturns(res);
    } catch (err) {
      console.error('Failed to load purchase returns', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReturns();
  }, []);

  const handlePost = async (purchaseReturnId: string) => {
    await postPurchaseReturnServerFn({
      data: {
        purchaseReturnId,
        idempotencyKey: `POST-PR-${purchaseReturnId}-${Date.now()}`,
      },
    });
    await loadReturns();
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Undo2 className="h-6 w-6 text-amber-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t('returns.title')}</h1>
            <p className="text-sm text-muted-foreground">
              {t('returns.subtitle')}
            </p>
          </div>
        </div>
        <button
          onClick={() => setDialogOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
        >
          <Plus className="h-4 w-4" /> {t('returns.newReturnBtn')}
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">{t('returns.colReturnNo')}</th>
              <th className="px-4 py-3">{t('returns.colReceiptNo')}</th>
              <th className="px-4 py-3">{t('returns.colSupplier')}</th>
              <th className="px-4 py-3">{t('returns.colCreditNoteRef')}</th>
              <th className="px-4 py-3 text-end">{t('returns.colTotalCost')}</th>
              <th className="px-4 py-3">{t('returns.colStatus')}</th>
              <th className="px-4 py-3 text-end">{t('returns.colActions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  {t('returns.loading')}
                </td>
              </tr>
            ) : returns.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  {t('returns.empty')}
                </td>
              </tr>
            ) : (
              returns.map((pr) => (
                <tr key={pr.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-slate-900">
                    {pr.returnNumber}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600">
                    {pr.purchaseReceiptNumber}
                  </td>
                  <td className="px-4 py-3 text-slate-800">{pr.supplierName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {pr.supplierCreditNoteRef || '—'}
                  </td>
                  <td className="px-4 py-3 text-end font-semibold text-slate-900 font-mono">
                    {formatLocaleCurrency(pr.totalCost, pr.currencyCode || 'EGP', i18n.language)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {t(`status.${pr.status}`, { defaultValue: pr.status })}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-end">
                    {pr.status !== 'POSTED' && pr.status !== 'CANCELLED' && (
                      <button
                        onClick={() => handlePost(pr.id)}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> {t('returns.postDeductBtn')}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PurchaseReturnDialog
        isOpen={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={async (payload) => {
          await createPurchaseReturnServerFn({
            data: {
              companyId: '1',
              branchId: '1',
              ...payload,
              autoSubmit: true,
            },
          });
          await loadReturns();
        }}
      />
    </div>
  );
}

