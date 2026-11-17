/**
 * Route: /inventory/count/$sessionId (Stock Count Session Detail & Controls)
 * Feature: 019-stock-count-management (T018)
 */

import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate, useParams } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CountSessionActionBar } from '@/modules/stock-count/components/sessions/CountSessionActionBar';
import {
  ArrowLeft,
  Warehouse,
  Calendar,
  Lock,
  Unlock,
  EyeOff,
  User,
  ShieldCheck,
  FileText,
} from 'lucide-react';
import type { CountSessionDetailDTO, StockCountSessionStatus } from '@/modules/stock-count/types/stock-count.types';

export const Route = createFileRoute('/inventory/count/$sessionId' as any)({
  component: StockCountSessionDetailPage,
});

function StockCountSessionDetailPage() {
  const { sessionId } = useParams({ strict: false }) as { sessionId: string };
  const navigate = useNavigate();
  const [session, setSession] = useState<CountSessionDetailDTO | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fetchSessionDetail = async () => {
    setIsLoading(true);
    try {
      const { getCountSessionByIdServerFn } = await import('@/modules/stock-count/api/count-sessions.server');
      const data = await getCountSessionByIdServerFn({ data: { id: sessionId } });
      setSession(data);
    } catch {
      // Handle error
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSessionDetail();
  }, [sessionId]);

  const handleStatusTransition = async (targetStatus: StockCountSessionStatus, reason: string) => {
    const { transitionCountSessionStatusServerFn } = await import('@/modules/stock-count/api/count-sessions.server');
    await transitionCountSessionStatusServerFn({
      data: {
        data: {
          sessionId,
          targetStatus: targetStatus as any,
          reason,
        },
      },
    });
    await fetchSessionDetail();
  };

  if (!session && !isLoading) {
    return (
      <div className="container mx-auto p-6 text-center">
        <p className="text-muted-foreground">Count session not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate({ to: '/inventory/count/sessions' as any })}>
          Back to Sessions
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-7xl p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-muted-foreground mb-1"
            onClick={() => navigate({ to: '/inventory/count/sessions' as any })}
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> All Count Sessions
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">{session?.name}</h1>
            <Badge variant="outline" className="font-mono text-xs">
              {session?.sessionNumber}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Target Warehouse: <span className="font-medium text-foreground">{session?.warehouseName} ({session?.warehouseCode})</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {session?.isBlindCount && (
            <Badge variant="secondary" className="flex items-center gap-1">
              <EyeOff className="w-3.5 h-3.5" /> Blind Count Active
            </Badge>
          )}
          {session?.lockStatus === 'ACTIVE' ? (
            <Badge variant="destructive" className="flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" /> Operational Lock Active ({session?.lockMode})
            </Badge>
          ) : (
            <Badge variant="outline" className="flex items-center gap-1 text-muted-foreground">
              <Unlock className="w-3.5 h-3.5" /> Normal Selling Permitted
            </Badge>
          )}
        </div>
      </div>

      {/* Lifecycle Action Bar */}
      {session && (
        <CountSessionActionBar
          sessionId={session.id}
          status={session.status}
          lockStatus={session.lockStatus}
          onTransition={handleStatusTransition}
          onExecuteCount={() => navigate({ to: `/inventory/count/execute/${session.id}` })}
          onReviewVariances={() => navigate({ to: `/inventory/count/variances/${session.id}` })}
          isLoading={isLoading}
        />
      )}

      {/* Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Counting Progress
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold text-foreground">{session?.totalItemsCounted ?? 0}</div>
            <p className="text-xs text-muted-foreground mt-0.5">Physical items submitted</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Discrepant Lines
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className={`text-2xl font-bold ${session?.discrepantItemsCount ? 'text-amber-600' : 'text-foreground'}`}>
              {session?.discrepantItemsCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">Requiring review or recount</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Net Variance Quantity
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold text-foreground">{session?.totalVarianceQuantity ?? '0.0000'}</div>
            <p className="text-xs text-muted-foreground mt-0.5">Net units discrepancy</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Net Discrepancy Value
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0">
            <div className="text-2xl font-bold text-foreground">${session?.totalVarianceValue ?? '0.0000'}</div>
            <p className="text-xs text-muted-foreground mt-0.5">Financial impact</p>
          </CardContent>
        </Card>
      </div>

      {/* Scopes & Audit Information */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-primary" /> Session Scopes & Locations
            </CardTitle>
          </CardHeader>
          <CardContent>
            {session?.scopes && session.scopes.length > 0 ? (
              <div className="space-y-2">
                {session.scopes.map((s, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 bg-muted/30 border rounded-md text-sm">
                    <div>
                      <span className="font-medium">{s.locationCode ? `Location: ${s.locationCode}` : 'All Locations'}</span>
                      {s.categoryName && <span className="text-xs text-muted-foreground ml-2">Category: {s.categoryName}</span>}
                    </div>
                    {s.batchNumber && <Badge variant="outline" className="text-xs">Batch: {s.batchNumber}</Badge>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Entire warehouse inventory is included in this physical count scope.</p>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" /> Governance & Audit
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between py-1 border-b">
              <span className="text-muted-foreground">Supervisor:</span>
              <span className="font-medium">{session?.supervisorName || 'Not Assigned'}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b">
              <span className="text-muted-foreground">Started At:</span>
              <span className="font-mono text-xs">{session?.startedAt ? new Date(session.startedAt).toLocaleString() : 'Pending Release'}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b">
              <span className="text-muted-foreground">Completed At:</span>
              <span className="font-mono text-xs">{session?.completedAt ? new Date(session.completedAt).toLocaleString() : 'In Progress'}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b">
              <span className="text-muted-foreground">Approved By:</span>
              <span className="font-medium">{session?.approvedByName || 'Pending'}</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-muted-foreground">Ledger Adjustment:</span>
              <span className="font-mono text-xs">{session?.adjustmentTransactionNumber || 'Pending Posting'}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
