import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary';
import { PosApprovalsQueuePanel } from '@/modules/pos/components/PosApprovalsQueuePanel';

export const Route = createFileRoute('/pos/admin/approvals')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Admin Approvals Queue',
      description: 'Review and approve POS price overrides, refunds, and register variances with SoD.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminApprovalsPage,
});

function PosAdminApprovalsPage() {
  return (
    <ScreenGuard screenKey="pos.admin.approvals">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                POS Admin
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <ShieldCheck className="h-5 w-5 text-primary" />
                POS Approvals Queue
              </h1>
              <p className="text-sm text-muted-foreground">
                Company-wide override requests, refund approvals, and supervisor variance decisions.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/approvals">Inline PIN Override</Link>
          </Button>
        </div>

        <PosApprovalsQueuePanel showInlinePinGrant={false} />
      </div>
    </ScreenGuard>
  );
}

