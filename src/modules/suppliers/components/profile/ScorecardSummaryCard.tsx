/**
 * Supplier Scorecard Summary Card Component
 * Feature: 009-supplier-management (US8: T074)
 * @module modules/suppliers/components/profile/ScorecardSummaryCard
 */

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Award,
  Clock,
  CheckCircle2,
  PackageCheck,
  TrendingUp,
  AlertTriangle,
  RotateCw,
  Calendar,
} from 'lucide-react';
import type { AutomatedScorecardResultDTO } from '../../types/supplier.types';

interface ScorecardSummaryCardProps {
  scorecard: AutomatedScorecardResultDTO | null;
  isLoading?: boolean;
  onRefresh?: () => void;
  onSaveAsEvaluation?: () => void;
}

export const ScorecardSummaryCard: React.FC<ScorecardSummaryCardProps> = ({
  scorecard,
  isLoading,
  onRefresh,
  onSaveAsEvaluation,
}) => {
  if (!scorecard) {
    return (
      <Card className="border border-border/80 shadow-xs">
        <CardContent className="p-8 text-center text-muted-foreground flex flex-col items-center gap-2">
          <Award className="h-10 w-10 text-muted-foreground/40" />
          <p className="text-sm">No scorecard computed for this period.</p>
          {onRefresh && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isLoading}
              className="mt-2"
            >
              <RotateCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
              Compute Automated Scorecard
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  const {
    grade,
    compositeScore,
    isInsufficientHistory,
    onTimeDeliveryRate,
    qualityAcceptanceRate,
    orderFulfillmentRate,
    priceCompetitivenessRate,
    leadTimePerformanceRate,
    totalReceipts,
    minOrdersThreshold,
    periodStart,
    periodEnd,
  } = scorecard;

  // Grade color badges
  const getGradeStyle = (g: string) => {
    switch (g) {
      case 'A':
        return 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800';
      case 'B':
        return 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800';
      case 'C':
        return 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800';
      case 'D':
        return 'bg-orange-50 text-orange-700 border-orange-300 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-800';
      default:
        return 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800';
    }
  };

  const metrics = [
    {
      label: 'On-Time Delivery',
      weight: '30%',
      rate: onTimeDeliveryRate,
      icon: Clock,
      color: 'bg-emerald-500',
    },
    {
      label: 'Quality Acceptance',
      weight: '30%',
      rate: qualityAcceptanceRate,
      icon: CheckCircle2,
      color: 'bg-indigo-500',
    },
    {
      label: 'Order Fulfillment',
      weight: '20%',
      rate: orderFulfillmentRate,
      icon: PackageCheck,
      color: 'bg-blue-500',
    },
    {
      label: 'Price Competitiveness',
      weight: '10%',
      rate: priceCompetitivenessRate,
      icon: TrendingUp,
      color: 'bg-cyan-500',
    },
    {
      label: 'Lead Time Performance',
      weight: '10%',
      rate: leadTimePerformanceRate,
      icon: Award,
      color: 'bg-purple-500',
    },
  ];

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
            <Award className="h-5 w-5 text-primary" />
            <span>Automated Performance Scorecard</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" />
            Period: {periodStart} to {periodEnd} ({totalReceipts} goods receipt{totalReceipts === 1 ? '' : 's'})
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onRefresh && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isLoading}
              className="h-8 gap-1.5"
            >
              <RotateCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="text-xs">Recalculate</span>
            </Button>
          )}
          {onSaveAsEvaluation && !isInsufficientHistory && (
            <Button
              variant="default"
              size="sm"
              onClick={onSaveAsEvaluation}
              disabled={isLoading}
              className="h-8 text-xs"
            >
              Save as Periodic Evaluation
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {isInsufficientHistory ? (
          <div className="p-4 rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900/50 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-300">
                Insufficient Transaction History
              </h4>
              <p className="text-xs text-amber-700 dark:text-amber-400">
                This supplier has {totalReceipts} posted goods receipt(s). A minimum of{' '}
                {minOrdersThreshold} receipts is required to compute reliable statistical performance
                benchmarks.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center p-4 bg-muted/30 rounded-xl border border-border/50">
            <div className="flex flex-col items-center justify-center p-4 bg-card rounded-lg border border-border/80 shadow-2xs">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                Performance Grade
              </span>
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl font-black border-2 shadow-sm ${getGradeStyle(
                  grade
                )}`}
              >
                {grade}
              </div>
            </div>

            <div className="md:col-span-3 flex flex-col justify-center space-y-2">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-3xl font-black tracking-tight text-foreground">
                    {compositeScore.toFixed(1)}
                  </span>
                  <span className="text-sm text-muted-foreground ml-1.5 font-medium">/ 100</span>
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  Weighted Composite Score
                </span>
              </div>

              <div className="h-3 w-full bg-muted rounded-full overflow-hidden border border-border/40">
                <div
                  className="h-full bg-primary transition-all duration-500 rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, compositeScore))}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>0 (Unacceptable)</span>
                <span>70 (Target Benchmark)</span>
                <span>100 (Optimal)</span>
              </div>
            </div>
          </div>
        )}

        {/* 5-pillar Breakdown */}
        <div className="space-y-3 pt-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Core Evaluation Dimensions
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {metrics.map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.label}
                  className="p-3 rounded-lg border border-border/70 bg-card hover:bg-muted/10 transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-md bg-muted text-foreground">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-medium text-foreground">{m.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-muted-foreground px-1.5 py-0.5 rounded bg-muted/60">
                        {m.weight}
                      </span>
                      <span className="text-xs font-bold font-mono text-foreground">
                        {m.rate.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full ${m.color} rounded-full`}
                      style={{ width: `${Math.min(100, Math.max(0, m.rate))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

