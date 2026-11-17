/**
 * Route: /inventory/count/plans (Stock Count Plans Management)
 * Feature: 019-stock-count-management (T018)
 */

import React, { useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CountPlanForm } from '@/modules/stock-count/components/plans/CountPlanForm';
import { Plus, ClipboardList, CheckCircle2, ArrowLeft } from 'lucide-react';
import type { CreateCountPlanInput } from '@/modules/stock-count/schemas/count-plan.schema';

export const Route = createFileRoute('/inventory/count/plans' as any)({
  component: StockCountPlansPage,
});

function StockCountPlansPage() {
  const navigate = useNavigate();
  const [isCreating, setIsCreating] = useState(false);

  // Mock initial setup for demo/UI rendering; real calls use serverFn
  const sampleWarehouses = [
    { id: '1', name: 'Main Distribution Center', warehouseCode: 'WH-MAIN' },
    { id: '2', name: 'Downtown Retail Store Hub', warehouseCode: 'WH-RETAIL-01' },
  ];

  const handleCreatePlan = async (data: CreateCountPlanInput) => {
    // Invoke createCountPlanServerFn
    const { createCountPlanServerFn } = await import('@/modules/stock-count/api/count-plans.server');
    await createCountPlanServerFn({ data: { data } });
    setIsCreating(false);
  };

  return (
    <div className="container mx-auto max-w-7xl p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-1.5"
              onClick={() => navigate({ to: '/inventory/count' as any })}
            >
              <ArrowLeft className="w-4 h-4 mr-1" /> Count Dashboard
            </Button>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Stock Count Plans</h1>
          <p className="text-sm text-muted-foreground">
            Configure reusable counting policies, default lock modes, blind count enforcement, and discrepancy thresholds.
          </p>
        </div>

        {!isCreating && (
          <Button onClick={() => setIsCreating(true)} className="flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> New Count Plan
          </Button>
        )}
      </div>

      {isCreating ? (
        <CountPlanForm
          companyId="1"
          warehouses={sampleWarehouses}
          onSubmit={handleCreatePlan}
          onCancel={() => setIsCreating(false)}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-primary" /> Active Count Plans
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center py-8 text-muted-foreground">
              <p className="text-sm">No count plans loaded. Click "New Count Plan" to create your first policy.</p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
