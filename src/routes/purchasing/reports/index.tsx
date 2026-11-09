/**
 * Purchasing Reports Hub Route View
 * Feature: 008-purchase-order-receiving
 * @module routes/purchasing/reports/index
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  FileSpreadsheet,
  Users,
  ShieldAlert,
  DollarSign,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  getSupplierScorecardsServerFn,
  getDamagedGoodsBreakdownServerFn,
} from '@/modules/purchasing/api/purchasing-reports.api';
import {
  SupplierPerformanceTable,
  DamagedGoodsReportTable,
} from '@/modules/purchasing/components/reports/SupplierPerformanceTable';

export const Route = createFileRoute('/purchasing/reports/')({
  component: PurchasingReportsHubPage,
});

export function PurchasingReportsHubPage() {
  const [activeTab, setActiveTab] = useState<'SUPPLIERS' | 'DAMAGED'>('SUPPLIERS');

  const {
    data: scorecards = [],
    isLoading: isLoadingScorecards,
    refetch: refetchScorecards,
  } = useQuery({
    queryKey: ['supplier-scorecards'],
    queryFn: () => getSupplierScorecardsServerFn(),
  });

  const {
    data: damagedGoods = [],
    isLoading: isLoadingDamaged,
    refetch: refetchDamaged,
  } = useQuery({
    queryKey: ['damaged-goods-breakdown'],
    queryFn: () => getDamagedGoodsBreakdownServerFn(),
  });

  return (
    <div className="container mx-auto p-6 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-primary" />
            Purchasing Analytics & Operational Reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Comprehensive audit reports on vendor fulfillment, damaged shipments, and price variance
          </p>
        </div>

        <Link to="/purchasing/reports/price-variance">
          <Button variant="outline" className="gap-1.5">
            <DollarSign className="h-4 w-4" /> View Price Variance (PPV)
          </Button>
        </Link>
      </div>

      {/* Report Switcher Tabs */}
      <div className="flex gap-2 border-b pb-2">
        <Button
          variant={activeTab === 'SUPPLIERS' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setActiveTab('SUPPLIERS')}
          className="gap-2"
        >
          <Users className="h-4 w-4" /> Supplier Performance Scorecards
        </Button>
        <Button
          variant={activeTab === 'DAMAGED' ? 'default' : 'ghost'}
          size="sm"
          onClick={() => setActiveTab('DAMAGED')}
          className="gap-2"
        >
          <ShieldAlert className="h-4 w-4" /> Damaged & Defective Goods Breakdown
        </Button>
      </div>

      {/* Active Tab View */}
      {activeTab === 'SUPPLIERS' && (
        <Card className="shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">
                Vendor Delivery & Quality Performance
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Punctuality, damage ratios, and net purchase price variances per supplier
              </p>
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={() => refetchScorecards()}
              className="h-8 w-8"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            <SupplierPerformanceTable
              scorecards={scorecards}
              isLoading={isLoadingScorecards}
            />
          </CardContent>
        </Card>
      )}

      {activeTab === 'DAMAGED' && (
        <Card className="shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">
                Damaged & Rejected Goods Breakdown
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Defective units categorized into damaged stock, scrap, commercial return, and quarantine hold
              </p>
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={() => refetchDamaged()}
              className="h-8 w-8"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent>
            <DamagedGoodsReportTable
              items={damagedGoods}
              isLoading={isLoadingDamaged}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

