import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { listCreditDashboardServerFn } from '@/modules/sales/api/sales-credit.api';
import { CustomerCreditProfileCard } from '@/modules/sales/components/credit/CustomerCreditProfileCard';
import { CreditHoldBanner } from '@/modules/sales/components/credit/CreditHoldBanner';
import { CreditOverrideModal } from '@/modules/sales/components/credit/CreditOverrideModal';
import { ShieldAlert, Search } from 'lucide-react';

export const Route = createFileRoute('/sales/credit/')({
  component: SalesCreditManagementRoute,
});

function SalesCreditManagementRoute() {
  return (
    <ScreenGuard screenKey="sales.credit.management">
      <SalesCreditManagementPage />
    </ScreenGuard>
  );
}

function SalesCreditManagementPage() {
  const [search, setSearch] = useState('');
  const [overrideTarget, setOverrideTarget] = useState<{
    salesOrderId: string;
    orderNumber?: string;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['sales-credit-dashboard'],
    queryFn: () => listCreditDashboardServerFn(),
  });

  const profiles = (data?.profiles || []).filter(
    (p) =>
      !search ||
      p.customerName.toLowerCase().includes(search.toLowerCase()) ||
      p.customerCode.toLowerCase().includes(search.toLowerCase())
  );

  const activeHolds = data?.activeHolds || [];

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-primary" />
            B2B Customer Credit & Exposure Governance
          </h1>
          <p className="text-sm text-muted-foreground">
            Monitor real-time AR exposure (`Open Invoices + Committed Unbilled Orders`), credit limits, and manager overrides.
          </p>
        </div>
        <Link to="/sales/orders">
          <Button variant="outline">Back to Sales Orders</Button>
        </Link>
      </div>

      {activeHolds.length > 0 && (
        <Card className="border-rose-200">
          <CardHeader className="pb-3 border-b bg-rose-50/40">
            <CardTitle className="text-base text-rose-900">
              Active Credit Holds Queue ({activeHolds.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {activeHolds.map((hold) => (
              <div key={hold.id} className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {hold.customerName}
                    {hold.orderNumber ? ` • Order ${hold.orderNumber}` : ''}
                  </span>
                  <Badge variant="outline">{hold.holdType}</Badge>
                </div>
                <CreditHoldBanner
                  reason={`Exposure $${Number(hold.outstandingBalance).toFixed(2)} vs Limit $${Number(hold.creditLimit).toFixed(2)} (Overdue: ${hold.overdueDays}d)`}
                  onOverrideClick={
                    hold.salesOrderId
                      ? () =>
                          setOverrideTarget({
                            salesOrderId: hold.salesOrderId!,
                            orderNumber: hold.orderNumber ?? undefined,
                          })
                      : undefined
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search customer name or code..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {isLoading ? (
        <div className="text-sm text-muted-foreground py-8 text-center">
          Loading customer credit profiles...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {profiles.map((profile) => (
            <CustomerCreditProfileCard key={profile.customerId} profile={profile} />
          ))}
        </div>
      )}

      {overrideTarget && (
        <CreditOverrideModal
          open={Boolean(overrideTarget)}
          onOpenChange={(open) => {
            if (!open) setOverrideTarget(null);
          }}
          salesOrderId={overrideTarget.salesOrderId}
          orderNumber={overrideTarget.orderNumber}
        />
      )}
    </div>
  );
}
