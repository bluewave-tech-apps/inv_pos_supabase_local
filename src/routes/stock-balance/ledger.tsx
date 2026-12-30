/**
 * Perpetual Inventory Ledger Audit Route View
 * Feature: 007-stock-balance-engine
 */

import React from 'react';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { requireAuth } from '@/modules/rbac/utils/route-guards';
import { getMyAuthorizationServerFn } from '@/modules/rbac/services/authorization.server';
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout';
import { StockLedgerWorkbench } from '@/modules/stock-balance/components/inventory-ledger/StockLedgerWorkbench';

export const Route = createFileRoute('/stock-balance/ledger')({
  beforeLoad: async () => {
    await requireAuth('/stock-balance/ledger');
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
          required: 'inventory.stock.view',
        },
      });
    }
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('stockBalance:seo.ledgerTitle', 'Perpetual Inventory Ledger | Inventory ERP'),
      description: i18n.t(
        'stockBalance:seo.ledgerDescription',
        'Chronological audit trail of stock movements with point-in-time inventory reconstruction.'
      ),
    }),
  }),
  component: InventoryLedgerPage,
});

function InventoryLedgerPage() {
  const { t } = useTranslation();

  return (
    <StockBalanceLayout
      title={t('stockBalance.ledgerTitle', 'Perpetual Inventory Ledger')}
      description={t(
        'stockBalance.ledgerSubtitle',
        'Complete chronological audit trail of all warehouse stock movements with point-in-time reconstruction.'
      )}
    >
      <StockLedgerWorkbench />
    </StockBalanceLayout>
  );
}
