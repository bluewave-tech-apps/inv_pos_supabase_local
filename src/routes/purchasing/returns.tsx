/**
 * Purchase Returns Route
 * Feature: 010-transactions-management (US6: T049)
 */

import { createFileRoute } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Undo2, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const loadReturns = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await listPurchaseReturnsServerFn({ data: { companyId: '1', limit: 50 } });
      setReturns(res);
    } catch (err) {
      console.error('Failed to load purchase returns', err);
      setLoadError(err instanceof Error ? err.message : t('common.loadFailed', 'Failed to load purchase returns'));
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Undo2 className="h-6 w-6 text-[var(--status-amber-text)] shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-2xl font-bold text-foreground">{t('returns.title')}</h1>
            <p className="text-sm text-muted-foreground">
              {t('returns.subtitle')}
            </p>
          </div>
        </div>
        <Button type="button" onClick={() => setDialogOpen(true)} className="gap-1.5">
          <Plus className="h-4 w-4" aria-hidden="true" /> {t('returns.newReturnBtn')}
        </Button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {loadError}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={loadReturns}>
            {t('common.refresh')}
          </Button>
        </div>
      )}

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{t('returns.colReturnNo')}</TableHead>
              <TableHead scope="col">{t('returns.colReceiptNo')}</TableHead>
              <TableHead scope="col">{t('returns.colSupplier')}</TableHead>
              <TableHead scope="col">{t('returns.colCreditNoteRef')}</TableHead>
              <TableHead scope="col" className="text-end">{t('returns.colTotalCost')}</TableHead>
              <TableHead scope="col">{t('returns.colStatus')}</TableHead>
              <TableHead scope="col" className="text-end">{t('returns.colActions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  {t('returns.loading')}
                </TableCell>
              </TableRow>
            ) : returns.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                  {t('returns.empty')}
                </TableCell>
              </TableRow>
            ) : (
              returns.map((pr) => (
                <TableRow key={pr.id}>
                  <TableCell className="font-mono font-medium text-foreground">
                    {pr.returnNumber}
                  </TableCell>
                  <TableCell className="font-mono text-muted-foreground">
                    {pr.purchaseReceiptNumber}
                  </TableCell>
                  <TableCell className="text-foreground">{pr.supplierName}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {pr.supplierCreditNoteRef || '—'}
                  </TableCell>
                  <TableCell className="text-end font-semibold text-foreground font-mono">
                    {formatLocaleCurrency(pr.totalCost, pr.currencyCode || 'EGP', i18n.language)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {t(`status.${pr.status}`, { defaultValue: pr.status })}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end">
                    {pr.status !== 'POSTED' && pr.status !== 'CANCELLED' && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handlePost(pr.id)}
                        className="h-8 gap-1 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {t('returns.postDeductBtn')}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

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

