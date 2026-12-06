import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import i18nInstance from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary';
import { PosApprovalsQueuePanel } from '@/modules/pos/components/PosApprovalsQueuePanel';
import { listPOSTerminalsServerFn } from '@/modules/pos/api/pos-checkout.api';
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store';

export const Route = createFileRoute('/pos/approvals')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.approvalsTitle'),
      description: i18nInstance.t('pos:opsSeo.approvalsDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosOperationalApprovalsPage,
});

function PosOperationalApprovalsPage() {
  const { t } = useTranslation('pos');
  const { selectedTerminalId } = usePOSCartStore();

  const { data: terminals = [] } = useQuery({
    queryKey: ['pos-terminals-approvals'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
  });

  const activeTerminal =
    terminals.find((term) => term.id === selectedTerminalId) ?? terminals[0] ?? null;

  return (
    <ScreenGuard screenKey="pos.ops.approvals">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('opsRoutes.nav.posHome')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {t('opsRoutes.approvals.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.approvals.activeTerminal', {
                  name: activeTerminal?.name || t('opsRoutes.approvals.noneSelected'),
                })}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/returns">{t('opsRoutes.nav.returnsExchanges')}</Link>
          </Button>
        </div>

        <PosApprovalsQueuePanel
          terminalId={activeTerminal?.id}
          showInlinePinGrant={true}
        />
      </div>
    </ScreenGuard>
  );
}

