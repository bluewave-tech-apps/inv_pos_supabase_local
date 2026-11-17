/**
 * Route: /inventory/count/variances/$sessionId (Variance Review & Cutoff Reconciliation)
 * Feature: 019-stock-count-management (T043)
 */

import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate, useParams } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { VarianceSummaryCards } from '@/modules/stock-count/components/variances/VarianceSummaryCards';
import { VarianceDataTable } from '@/modules/stock-count/components/variances/VarianceDataTable';
import {
  ArrowLeft,
  RefreshCw,
  Calculator,
  ShieldCheck,
  FileCheck,
} from 'lucide-react';
import type { VarianceLineDTO } from '@/modules/stock-count/types/stock-count.types';

export const Route = createFileRoute('/inventory/count/variances/$sessionId' as any)({
  component: StockCountVarianceReviewPage,
});

function StockCountVarianceReviewPage() {
  const { sessionId } = useParams({ strict: false }) as { sessionId: string };
  const navigate = useNavigate();

  const [variances, setVariances] = useState<VarianceLineDTO[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const runVarianceEvaluation = async () => {
    setIsLoading(true);
    try {
      const { evaluateVariancesServerFn } = await import('@/modules/stock-count/api/count-variances.server');
      const data = await evaluateVariancesServerFn({ data: { sessionId } });
      setVariances(data);
    } catch {
      // Handle error
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    runVarianceEvaluation();
  }, [sessionId]);

  return (
    <div className="container mx-auto max-w-7xl p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-muted-foreground mb-1"
            onClick={() => navigate({ to: `/inventory/count/${sessionId}` })}
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to Session Details
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Variance Review & Reconciliation</h1>
            <Badge variant="outline" className="font-mono text-xs">
              Cutoff Reconciliation Engine
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Expected quantities dynamically incorporate post-snapshot ledger receipts and sales to avoid phantom shrinkage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={runVarianceEvaluation}
            disabled={isLoading}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} /> Re-evaluate Variances
          </Button>
          <Button
            size="sm"
            onClick={() => navigate({ to: `/inventory/count/recounts/${sessionId}` })}
            className="flex items-center gap-1.5"
          >
            <FileCheck className="w-4 h-4" /> Recounts & Multi-Round
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <VarianceSummaryCards variances={variances} />

      {/* Table */}
      <VarianceDataTable
        variances={variances}
        onRequestRecount={(v) => navigate({ to: `/inventory/count/recounts/${sessionId}` })}
        isLoading={isLoading}
      />
    </div>
  );
}
