/**
 * Stock Ledger & Movements Audit Route
 * Feature: 007-stock-balance-engine & 011-inventory-transfers
 */

import React from 'react';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { requireAuth } from '@/modules/rbac/utils/route-guards';
import { getMyAuthorizationServerFn } from '@/modules/rbac/services/authorization.server';
import { StockLedgerWorkbench } from '@/modules/stock-balance/components/inventory-ledger/StockLedgerWorkbench';

export const Route = createFileRoute('/inventory/movements')({
  beforeLoad: async () => {
    await requireAuth('/inventory/movements');
    const auth = await getMyAuthorizationServerFn();
    const isSuperAdmin =
      auth.effectivePermissions.includes('*') ||
      auth.effectivePermissions.includes('system.super_admin');
    const canView =
      isSuperAdmin ||
      auth.effectivePermissions.includes('inventory.movements.view') ||
      auth.effectivePermissions.includes('inventory.stock.view');

    if (!canView) {
      throw redirect({
        to: '/unauthorized',
        search: {
          required: 'inventory.movements.view',
        },
      });
    }
  },
  component: StockMovementsPage,
});

function StockMovementsPage() {
  const { t } = useTranslation();

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-5">
      <StockLedgerWorkbench
        renderToolbarActions={(actionsNode) => (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/40 pb-4">
            <div className="flex items-start gap-3">
              <Link
                to="/inventory"
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground transition-colors"
                title={t('inventory.movementsPage.backToInventory', 'Back to Inventory')}
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                    {t('inventory.movementsPage.title', 'Stock Ledger & Movements')}
                  </h1>
                  <Badge
                    variant="outline"
                    className="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-[11px]"
                  >
                    <ShieldCheck className="h-3 w-3 mr-1" />
                    {t('inventory.movementsPage.immutableBadge', 'Immutable Audit Trail')}
                  </Badge>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                  {t(
                    'inventory.movementsPage.subtitle',
                    'Audit trail of all inbound stock receipts, sales depletions, transfers, and ledger adjustments.'
                  )}
                </p>
              </div>
            </div>

            {actionsNode}
          </div>
        )}
      />
    </div>
  );
}
