import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary';
import { PosReturnExchangeWorkbench } from '@/modules/pos/components/PosReturnExchangeWorkbench';
import { listPOSTerminalsServerFn } from '@/modules/pos/api/pos-checkout.api';
import { resolveEffectivePosSettingsServerFn } from '@/modules/pos/api/pos-settings.api';
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store';

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EGP: 'EGP ',
  EUR: '€',
  GBP: '£',
  SAR: 'SAR ',
  AED: 'AED ',
};

export const Route = createFileRoute('/pos/returns')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Returns & Exchanges',
      description: 'Process POS invoice returns, warehouse inspection restocking, and item exchanges.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosReturnsPage,
});

function PosReturnsPage() {
  const {
    selectedTerminalId,
    selectedSessionId,
    selectedRegisterSessionId,
    selectedWarehouseId,
  } = usePOSCartStore();

  const { data: terminals = [] } = useQuery({
    queryKey: ['pos-terminals-returns'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
  });

  const activeTerminal =
    terminals.find((t) => t.id === selectedTerminalId) ?? terminals[0] ?? null;

  const terminalId = selectedTerminalId || activeTerminal?.id || '';
  const sessionId = selectedSessionId || activeTerminal?.activeSessionId || '';
  const warehouseId = selectedWarehouseId || activeTerminal?.defaultWarehouseId || '';

  const { data: resolvedSettings } = useQuery({
    queryKey: [
      'pos-effective-settings-returns',
      terminalId,
      activeTerminal?.branchId,
      activeTerminal?.storeId,
    ],
    queryFn: () =>
      resolveEffectivePosSettingsServerFn({
        data: {
          posTerminalId: terminalId || undefined,
          branchId: activeTerminal?.branchId || undefined,
          storeId: activeTerminal?.storeId || undefined,
        },
      }),
  });

  const generalSettings = resolvedSettings?.values?.GENERAL ?? {};
  const inventorySettings = resolvedSettings?.values?.INVENTORY ?? {};
  const currencyCode = String(generalSettings.default_currency_code ?? 'USD').toUpperCase();
  const currencySymbol = CURRENCY_SYMBOLS[currencyCode] ?? '$';
  const maxCashierRefundAmount = Number(generalSettings.max_cashier_refund_amount ?? 1000);
  const maxRefundWithoutApproval = Number(generalSettings.max_refund_without_approval ?? 500);
  const returnWindowDays = Number(inventorySettings.return_window_days ?? 30);

  return (
    <ScreenGuard screenKey="pos.ops.returns">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                POS Home
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <RotateCcw className="h-5 w-5 text-primary" />
                POS Returns & Exchanges
              </h1>
              <p className="text-sm text-muted-foreground">
                Terminal: {activeTerminal?.name || 'None'} · Session #{sessionId || 'Closed'}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/approvals">Supervisor Approvals</Link>
          </Button>
        </div>

        <PosReturnExchangeWorkbench
          terminalId={terminalId}
          posSessionId={sessionId}
          registerSessionId={selectedRegisterSessionId}
          defaultWarehouseId={warehouseId}
          returnWindowDays={returnWindowDays}
          maxCashierRefundAmount={maxCashierRefundAmount}
          maxRefundWithoutApproval={maxRefundWithoutApproval}
          currencySymbol={currencySymbol}
        />
      </div>
    </ScreenGuard>
  );
}

