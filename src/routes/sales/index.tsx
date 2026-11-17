import { createFileRoute } from '@tanstack/react-router';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { SalesDashboard } from '@/modules/sales/components/dashboard/SalesDashboard';

export const Route = createFileRoute('/sales/')({
  component: SalesRootDashboardPage,
});

function SalesRootDashboardPage() {
  return (
    <ScreenGuard screenKey="sales.dashboard">
      <SalesDashboard />
    </ScreenGuard>
  );
}
