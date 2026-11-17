/**
 * Route: /inventory/count/sessions (Stock Count Sessions Management)
 * Feature: 019-stock-count-management (T018)
 */

import React, { useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { CountSessionTable } from '@/modules/stock-count/components/sessions/CountSessionTable';
import { Plus, ArrowLeft, RefreshCw } from 'lucide-react';
import type { CountSessionSummaryDTO } from '@/modules/stock-count/types/stock-count.types';

export const Route = createFileRoute('/inventory/count/sessions' as any)({
  component: StockCountSessionsPage,
});

function StockCountSessionsPage() {
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<CountSessionSummaryDTO[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchSessions = async () => {
    setIsLoading(true);
    try {
      const { listCountSessionsServerFn } = await import('@/modules/stock-count/api/count-sessions.server');
      const res = await listCountSessionsServerFn({ data: { companyId: '1' } });
      setSessions(res.items);
    } catch {
      // Empty fallback
    } finally {
      setIsLoading(false);
    }
  };

  React.useEffect(() => {
    fetchSessions();
  }, []);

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
          <h1 className="text-2xl font-bold tracking-tight">Stock Count Sessions</h1>
          <p className="text-sm text-muted-foreground">
            Track active floor counting sessions, warehouse locking status, and lifecycle state machines.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchSessions} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => navigate({ to: '/inventory/count/plans' as any })}
            className="flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Launch Session
          </Button>
        </div>
      </div>

      <CountSessionTable
        sessions={sessions}
        onSelectSession={(id) => navigate({ to: `/inventory/count/${id}` })}
        onExecuteCount={(id) => navigate({ to: `/inventory/count/execute/${id}` })}
        onReviewVariances={(id) => navigate({ to: `/inventory/count/variances/${id}` })}
        isLoading={isLoading}
      />
    </div>
  );
}
