/**
 * Purchasing Executive Dashboard Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/dashboard
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  ShoppingBag,
  Truck,
  Plus,
  RefreshCw,
  TrendingUp,
  ShieldAlert,
  ArrowRight,
  DollarSign,
  Boxes,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  getPurchasingDashboardKPIsServerFn,
  getSupplierScorecardsServerFn,
} from '@/modules/purchasing/api/purchasing-reports.api';
import { PurchasingDashboardKPICards } from '@/modules/purchasing/components/dashboard/PurchasingDashboardKPICards';
import { SupplierPerformanceTable } from '@/modules/purchasing/components/reports/SupplierPerformanceTable';

export const Route = createFileRoute('/purchasing/dashboard')({
  component: PurchasingDashboardPage,
});

export function PurchasingDashboardPage() {
  const {
    data: kpis,
    isLoading: isLoadingKPIs,
    refetch: refetchKPIs,
    isFetching: isFetchingKPIs,
  } = useQuery({
    queryKey: ['purchasing-dashboard-kpis'],
    queryFn: () => getPurchasingDashboardKPIsServerFn({ data: {} }),
  });

  const {
    data: scorecards = [],
    isLoading: isLoadingScorecards,
    refetch: refetchScorecards,
  } = useQuery({
    queryKey: ['supplier-scorecards'],
    queryFn: () => getSupplierScorecardsServerFn(),
  });

  const handleRefreshAll = () => {
    refetchKPIs();
    refetchScorecards();
  };

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6 text-primary" />
            Purchasing Intelligence & Operations
          </h1>
          <p className="text-sm text-muted-foreground">
            Procurement commitments, supplier punctuality, dock receiving throughput, and defect analytics
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={handleRefreshAll}
            disabled={isFetchingKPIs}
            className="h-9 w-9"
          >
            <RefreshCw className={`h-4 w-4 ${isFetchingKPIs ? 'animate-spin' : ''}`} />
          </Button>

          <Link to="/purchasing/orders/create">
            <Button variant="outline" className="gap-1.5">
              <ShoppingBag className="h-4 w-4" /> New PO
            </Button>
          </Link>

          <Link to="/purchasing/receipts/create">
            <Button className="gap-1.5">
              <Truck className="h-4 w-4" /> Receive Goods
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <PurchasingDashboardKPICards kpis={kpis || null} isLoading={isLoadingKPIs} />

      {/* Navigation Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/purchasing/orders" className="block">
          <Card className="hover:border-primary/50 transition-colors shadow-sm cursor-pointer">
            <CardContent className="pt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-md text-primary">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">Purchase Orders</div>
                  <div className="text-xs text-muted-foreground">Review, draft & approve orders</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/purchasing/receipts" className="block">
          <Card className="hover:border-primary/50 transition-colors shadow-sm cursor-pointer">
            <CardContent className="pt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/10 rounded-md text-blue-600">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">Goods Receipts (GRN)</div>
                  <div className="text-xs text-muted-foreground">Warehouse receiving & ledger posting</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>

        <Link to="/purchasing/reports/price-variance" className="block">
          <Card className="hover:border-primary/50 transition-colors shadow-sm cursor-pointer">
            <CardContent className="pt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/10 rounded-md text-emerald-600">
                  <DollarSign className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">Price Variance (PPV)</div>
                  <div className="text-xs text-muted-foreground">Vendor invoice price discrepancies</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Supplier Performance Scorecards */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold">Supplier Performance Scorecards</CardTitle>
            <p className="text-xs text-muted-foreground">
              Evaluate vendor fulfillment accuracy, on-time delivery rates, and defect percentages
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <SupplierPerformanceTable
            scorecards={scorecards}
            isLoading={isLoadingScorecards}
          />
        </CardContent>
      </Card>
    </div>
  );
}

