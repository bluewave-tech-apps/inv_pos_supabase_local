/**
 * POS Cash Drawer Sessions & Shift Reconciliation Route
 * Feature: 010-transactions-management (US3: T033)
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Clock,
  Plus,
  Lock,
  CheckCircle2,
  ArrowUpDown,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { listPOSTerminalsServerFn } from '@/modules/pos/api/pos-checkout.api';
import {
  listPOSSessionsServerFn,
  openPOSSessionServerFn,
  closePOSSessionServerFn,
  recordPOSCashMovementServerFn,
  reconcilePOSSessionServerFn,
} from '@/modules/pos/api/pos-sessions.api';
import { OpenSessionDialog } from '@/modules/pos/components/OpenSessionDialog';
import { CloseSessionDialog } from '@/modules/pos/components/CloseSessionDialog';
import { CashMovementDialog } from '@/modules/pos/components/CashMovementDialog';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';

export const Route = createFileRoute('/pos/sessions')({
  component: POSSessionsReconciliationPage,
});

function POSSessionsReconciliationPage() {
  const [isOpenModal, setIsOpenModal] = useState(false);
  const [closingSession, setClosingSession] = useState<any | null>(null);
  const [movementSessionId, setMovementSessionId] = useState<string | null>(null);

  const { data: terminals = [] } = useQuery({
    queryKey: ['pos-terminals-list'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
  });

  const { data: sessions = [], isLoading, refetch } = useQuery({
    queryKey: ['pos-sessions'],
    queryFn: () => listPOSSessionsServerFn({ data: { limit: 50 } }),
  });

  const openMutation = useMutation({
    mutationFn: (payload: any) => openPOSSessionServerFn({ data: payload }),
    onSuccess: () => {
      setIsOpenModal(false);
      refetch();
    },
  });

  const closeMutation = useMutation({
    mutationFn: (payload: any) => closePOSSessionServerFn({ data: payload }),
    onSuccess: () => {
      setClosingSession(null);
      refetch();
    },
  });

  const movementMutation = useMutation({
    mutationFn: (payload: any) => recordPOSCashMovementServerFn({ data: payload }),
    onSuccess: () => {
      setMovementSessionId(null);
      refetch();
    },
  });

  const reconcileMutation = useMutation({
    mutationFn: (sessionId: string) =>
      reconcilePOSSessionServerFn({
        data: {
          posSessionId: sessionId,
          managerEmployeeId: '1',
          notes: 'Manager reconciled shift',
        },
      }),
    onSuccess: () => refetch(),
  });

  return (
    <ScreenGuard screenKey="pos.sessions">
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Clock className="w-6 h-6 text-primary" />
            POS Cash Drawer Sessions & Shift Reconciliation
          </h1>
          <p className="text-sm text-muted-foreground">
            Track opening floats, cash sales, petty cash movements, closing counts, and manager variance sign-offs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setIsOpenModal(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Open New Shift
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session #</TableHead>
                <TableHead>Terminal</TableHead>
                <TableHead>Cashier</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Opening Float</TableHead>
                <TableHead className="text-right">Expected Cash</TableHead>
                <TableHead className="text-right">Actual Cash</TableHead>
                <TableHead className="text-right">Variance</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    Loading sessions...
                  </TableCell>
                </TableRow>
              ) : sessions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    No POS drawer sessions recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                sessions.map((s: any) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono font-medium">#{s.id}</TableCell>
                    <TableCell>
                      {s.terminalCode} — {s.terminalName}
                    </TableCell>
                    <TableCell>{s.cashierName}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          s.status === 'OPEN'
                            ? 'default'
                            : s.status === 'RECONCILED'
                              ? 'outline'
                              : 'secondary'
                        }
                      >
                        {s.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      ${Number(s.openingFloat).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      ${Number(s.expectedCash).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {s.actualCash ? `$${Number(s.actualCash).toFixed(2)}` : '—'}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono font-bold ${
                        Number(s.cashVariance) < 0
                          ? 'text-destructive'
                          : Number(s.cashVariance) > 0
                            ? 'text-amber-600'
                            : ''
                      }`}
                    >
                      {s.cashVariance ? `$${Number(s.cashVariance).toFixed(2)}` : '—'}
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      {s.status === 'OPEN' && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setMovementSessionId(s.id)}
                          >
                            <ArrowUpDown className="w-3.5 h-3.5 mr-1" />
                            Cash In/Out
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setClosingSession(s)}
                          >
                            <Lock className="w-3.5 h-3.5 mr-1" />
                            Close
                          </Button>
                        </>
                      )}
                      {s.status === 'CLOSED' && (
                        <Button
                          size="sm"
                          onClick={() => reconcileMutation.mutate(s.id)}
                          disabled={reconcileMutation.isPending}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Manager Reconcile
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <OpenSessionDialog
        isOpen={isOpenModal}
        terminals={terminals}
        isSubmitting={openMutation.isPending}
        onClose={() => setIsOpenModal(false)}
        onConfirmOpen={async (payload) => {
          await openMutation.mutateAsync(payload);
        }}
      />

      <CloseSessionDialog
        isOpen={Boolean(closingSession)}
        session={closingSession}
        isSubmitting={closeMutation.isPending}
        onClose={() => setClosingSession(null)}
        onConfirmClose={async (payload) => {
          await closeMutation.mutateAsync(payload);
        }}
      />

      <CashMovementDialog
        isOpen={Boolean(movementSessionId)}
        sessionId={movementSessionId}
        isSubmitting={movementMutation.isPending}
        onClose={() => setMovementSessionId(null)}
        onConfirmMovement={async (payload) => {
          await movementMutation.mutateAsync(payload);
        }}
      />
      </div>
    </ScreenGuard>
  );
}

