import { createFileRoute } from '@tanstack/react-router';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { SalesDashboard } from '@/modules/sales/components/dashboard/SalesDashboard';

export const Route = createFileRoute('/sales/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.dashboardTitle'),
      description: i18n.t('sales:seo.dashboardDesc'),
    }),
  }),
  component: SalesRootDashboardPage,
});

function SalesRootDashboardPage() {
  return (
    <ScreenGuard screenKey="sales.dashboard">
      <SalesDashboard />
    </ScreenGuard>
  );
}
