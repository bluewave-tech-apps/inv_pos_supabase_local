import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary';
import { PosApprovalsQueuePanel } from '@/modules/pos/components/PosApprovalsQueuePanel';

export const Route = createFileRoute('/pos/admin/approvals')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.approvalsTitle'),
      description: i18n.t('pos:adminSeo.approvalsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminApprovalsPage,
});

function PosAdminApprovalsPage() {
  const { t } = useTranslation('pos');

  return (
    <ScreenGuard screenKey="pos.admin.approvals">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('adminRoutes.common.posAdmin')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {t('adminRoutes.approvals.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('adminRoutes.approvals.subtitle')}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/approvals">{t('adminRoutes.approvals.inlinePinOverride')}</Link>
          </Button>
        </div>

        <PosApprovalsQueuePanel showInlinePinGrant={false} />
      </div>
    </ScreenGuard>
  );
}

