import { createFileRoute } from '@tanstack/react-router';
import { SalesDashboard } from '@/modules/sales/components/dashboard/SalesDashboard';

export const Route = createFileRoute('/sales/')({
  component: SalesRootDashboardPage,
});

function SalesRootDashboardPage() {
  return <SalesDashboard />;
}
