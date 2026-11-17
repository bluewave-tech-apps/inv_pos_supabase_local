/**
 * Stock Count Main Overview Dashboard
 * Feature: 019-stock-count-management (T071)
 */

import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { listCountSessionsServerFn } from '@/modules/stock-count/api/count-sessions.server';
import { getApprovalQueueServerFn } from '@/modules/stock-count/api/count-approvals.server';
import { getAccuracyReportServerFn } from '@/modules/stock-count/api/count-reports.server';
import { getActiveLocksSummaryServerFn } from '@/modules/stock-count/api/count-locks.server';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ClipboardList,
  ShieldCheck,
  AlertTriangle,
  Target,
  Plus,
  Play,
  Zap,
  BarChart3,
  Lock,
  ArrowRight,
  RotateCw,
} from 'lucide-react';

export const Route = createFileRoute('/inventory/count/')({
  component: StockCountDashboardRoute,
});

function StockCountDashboardRoute() {
  const companyId = '1';

  // Sessions Query
  const { data: sessionsRes, isLoading: isSessionsLoading, refetch: refetchSessions } = useQuery({
    queryKey: ['stock-count', 'sessions', companyId],
    queryFn: () => listCountSessionsServerFn({ data: { companyId } }),
  });

  // Approvals Query
  const { data: approvalsRes, refetch: refetchApprovals } = useQuery({
    queryKey: ['stock-count', 'approvals', companyId],
    queryFn: () => getApprovalQueueServerFn({ data: { companyId } }),
  });

  // Accuracy Query
  const { data: accuracyRes, refetch: refetchAccuracy } = useQuery({
    queryKey: ['stock-count', 'accuracy', companyId],
    queryFn: () => getAccuracyReportServerFn({ data: { companyId } }),
  });

  // Active Locks Query
  const { data: locksRes, refetch: refetchLocks } = useQuery({
    queryKey: ['stock-count', 'active-locks', companyId],
    queryFn: () => getActiveLocksSummaryServerFn({ data: { companyId } }),
  });

  const sessions = (sessionsRes as any)?.items ?? [];
  const approvals = (approvalsRes?.success ? approvalsRes.data : []) ?? [];
  const accuracy = accuracyRes?.success ? accuracyRes.data : null;
  const activeLocks = (locksRes?.success ? locksRes.data : []) ?? [];

  const activeSessionsCount = sessions.filter(
    (s: any) => s.status === 'RELEASED' || s.status === 'IN_PROGRESS'
  ).length;

  const handleRefresh = () => {
    refetchSessions();
    refetchApprovals();
    refetchAccuracy();
    refetchLocks();
  };

  return (
    <div className="space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-primary" />
            Stock Count & Stocktaking Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Plan, freeze, scan, reconcile cutoff variances, and post atomic inventory adjustments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            <RotateCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
          <Button size="sm" asChild>
            <Link to={'/inventory/count/sessions' as any}>
              <Plus className="w-4 h-4 mr-1.5" />
              New Session
            </Link>
          </Button>
        </div>
      </div>

      {/* Operational Freeze Warning Banner */}
      {activeLocks.length > 0 && (
        <div className="p-4 bg-amber-500/10 border border-amber-300 dark:border-amber-800 rounded-lg flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 rounded-full text-amber-700 dark:text-amber-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-semibold text-sm text-amber-900 dark:text-amber-200">
                {activeLocks.length} Active Operational Lock(s) in Effect
              </h4>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                POS checkouts and warehouse dispatches are restricted in: {activeLocks.map((l: any) => l.warehouseName).join(', ')}.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" className="border-amber-400 text-amber-800" asChild>
            <Link to={'/inventory/count/reports' as any}>
              View Lock Details
            </Link>
          </Button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Counts</CardTitle>
            <Play className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono">{activeSessionsCount}</div>
            <p className="text-xs text-muted-foreground mt-1">Sessions currently executing</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Approvals</CardTitle>
            <ShieldCheck className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-amber-600">{approvals.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              <Link to={'/inventory/count/approvals' as any} className="hover:underline text-primary">
                Review queue &rarr;
              </Link>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Inventory Accuracy (IRA)</CardTitle>
            <Target className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-emerald-600">
              {accuracy?.overallIra ?? '100.00'}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Target &ge; 95% record accuracy
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Discrepancies</CardTitle>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-rose-600">
              {accuracy?.totalDiscrepancyValue ?? '0.0000'}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Cumulative variance valuation</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Navigation Hub */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Button variant="outline" className="h-auto p-4 flex flex-col items-center justify-center gap-2" asChild>
          <Link to={'/inventory/count/plans' as any}>
            <ClipboardList className="w-5 h-5 text-primary" />
            <span className="text-xs font-semibold">Count Plans</span>
          </Link>
        </Button>
        <Button variant="outline" className="h-auto p-4 flex flex-col items-center justify-center gap-2" asChild>
          <Link to={'/inventory/count/sessions' as any}>
            <Play className="w-5 h-5 text-blue-600" />
            <span className="text-xs font-semibold">Active Sessions</span>
          </Link>
        </Button>
        <Button variant="outline" className="h-auto p-4 flex flex-col items-center justify-center gap-2" asChild>
          <Link to={'/inventory/count/automation' as any}>
            <Zap className="w-5 h-5 text-purple-600" />
            <span className="text-xs font-semibold">Automation & ABC</span>
          </Link>
        </Button>
        <Button variant="outline" className="h-auto p-4 flex flex-col items-center justify-center gap-2" asChild>
          <Link to={'/inventory/count/reports' as any}>
            <BarChart3 className="w-5 h-5 text-emerald-600" />
            <span className="text-xs font-semibold">Reports & Loss</span>
          </Link>
        </Button>
      </div>

      {/* Recent Sessions Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Recent Count Sessions</CardTitle>
            <CardDescription>All physical, partial, and cycle stock counting events.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link to={'/inventory/count/sessions' as any}>
              View All
              <ArrowRight className="w-4 h-4 ml-1" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session #</TableHead>
                <TableHead>Session Name</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Lock Mode</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.slice(0, 6).map((s: any) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs font-medium">
                    <Link to={`/inventory/count/${s.id}` as any} className="hover:underline text-primary">
                      {s.sessionNumber}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm font-medium">{s.name}</TableCell>
                  <TableCell className="text-xs">{s.warehouseName}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{s.countType}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{s.lockMode}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        s.status === 'POSTED' || s.status === 'APPROVED'
                          ? 'default'
                          : s.status === 'IN_PROGRESS' || s.status === 'RELEASED'
                          ? 'outline'
                          : 'secondary'
                      }
                    >
                      {s.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(s.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="ghost" asChild>
                      <Link to={`/inventory/count/${s.id}` as any}>Details</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
