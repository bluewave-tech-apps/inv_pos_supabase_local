/**
 * POS Cash Drawer Sessions & Shift Reconciliation Route
 * Feature: 010-transactions-management (US3: T033)
 */

import React, { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import i18nInstance from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import {
  AlertCircle,
  Clock,
  Plus,
  Lock,
  CheckCircle2,
  ArrowUpDown,
  RefreshCw,
  X,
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
import { ReconcileSessionDialog } from '@/modules/pos/components/ReconcileSessionDialog';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';

interface PosSessionMovementItem {
  id: string;
  movementType: string;
  amount: string;
  reason: string;
  createdAt: string;
}

interface PosSessionListItem {
  id: string;
  companyId: string;
  terminalId: string;
  terminalCode: string;
  terminalName: string;
  cashierEmployeeId: string;
  cashierName: string;
  status: 'OPEN' | 'CLOSED' | 'RECONCILED' | 'FORCE_CLOSED' | string;
  openedAt: string;
  closedAt: string | null;
  openingFloat: string;
  expectedCash: string;
  actualCash: string | null;
  cashVariance: string | null;
  requiresManagerSignOff: boolean;
  totalSales: string;
  totalReturns: string;
  closingNotes: string | null;
  reconciledByEmployeeId: string | null;
  reconciledByName: string | null;
  reconciledAt: string | null;
  movements: PosSessionMovementItem[];
}

interface OpenSessionPayload {
  posTerminalId: string;
  openingFloat: string;
  notes?: string;
  confirmFloatOverride?: boolean;
}

interface CloseSessionPayload {
  posSessionId: string;
  actualCash: string;
  cashDenominations?: Record<string, number>;
  closingNotes?: string;
}

interface CashMovementPayload {
  posSessionId: string;
  movementType: 'CASH_IN' | 'CASH_OUT';
  amount: string;
  reason: string;
}

interface ReconcileSessionPayload {
  posSessionId: string;
  notes?: string;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.trim()) {
    return err;
  }
  return fallback;
}

export const Route = createFileRoute('/pos/sessions')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.sessionsTitle'),
      description: i18nInstance.t('pos:opsSeo.sessionsDesc'),
    }),
  }),
  component: POSSessionsReconciliationPage,
});

function POSSessionsReconciliationPage() {
  const { t } = useTranslation('pos');
  const queryClient = useQueryClient();
  const { hasPermission } = useAuthorization();
  const canReconcile = hasPermission('pos.session.reconcile');

  const [isOpenModal, setIsOpenModal] = useState(false);
  const [closingSession, setClosingSession] = useState<PosSessionListItem | null>(null);
  const [movementSessionId, setMovementSessionId] = useState<string | null>(null);
  const [reconcilingSession, setReconcilingSession] = useState<PosSessionListItem | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [openDialogError, setOpenDialogError] = useState<string | null>(null);
  const [reconcileError, setReconcileError] = useState<string | null>(null);

  const { data: terminals = [] } = useQuery({
    queryKey: ['pos-terminals-list'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
  });

  const { data: sessions = [], isLoading, refetch } = useQuery<PosSessionListItem[]>({
    queryKey: ['pos-sessions'],
    queryFn: () => listPOSSessionsServerFn({ data: { limit: 50 } }),
  });

  const openMutation = useMutation({
    mutationFn: (payload: OpenSessionPayload) => openPOSSessionServerFn({ data: payload }),
    onSuccess: () => {
      setErrorMessage(null);
      setOpenDialogError(null);
      setIsOpenModal(false);
      void queryClient.invalidateQueries({ queryKey: ['pos-terminals'] });
      void queryClient.invalidateQueries({ queryKey: ['pos-previous-closed-session'] });
      refetch();
    },
    onError: (err: unknown) => {
      const msg = extractErrorMessage(err, t('opsRoutes.sessions.openError'));
      setOpenDialogError(msg);
      setErrorMessage(msg);
    },
  });

  const closeMutation = useMutation({
    mutationFn: (payload: CloseSessionPayload) => closePOSSessionServerFn({ data: payload }),
    onSuccess: () => {
      setErrorMessage(null);
      setClosingSession(null);
      void queryClient.invalidateQueries({ queryKey: ['pos-terminals'] });
      void queryClient.invalidateQueries({ queryKey: ['pos-previous-closed-session'] });
      refetch();
    },
    onError: (err: unknown) => {
      setErrorMessage(extractErrorMessage(err, t('opsRoutes.sessions.closeError')));
    },
  });

  const movementMutation = useMutation({
    mutationFn: (payload: CashMovementPayload) =>
      recordPOSCashMovementServerFn({ data: payload }),
    onSuccess: () => {
      setErrorMessage(null);
      setMovementSessionId(null);
      refetch();
    },
    onError: (err: unknown) => {
      setErrorMessage(extractErrorMessage(err, t('opsRoutes.sessions.movementError')));
    },
  });

  const reconcileMutation = useMutation({
    mutationFn: (payload: ReconcileSessionPayload) =>
      reconcilePOSSessionServerFn({
        data: {
          posSessionId: payload.posSessionId,
          notes: payload.notes,
        },
      }),
    onSuccess: () => {
      setReconcileError(null);
      setErrorMessage(null);
      setReconcilingSession(null);
      void queryClient.invalidateQueries({ queryKey: ['pos-previous-closed-session'] });
      refetch();
    },
    onError: (err: unknown) => {
      const msg = extractErrorMessage(err, t('opsRoutes.sessions.reconcileError'));
      setReconcileError(msg);
      setErrorMessage(msg);
    },
  });

  return (
    <ScreenGuard screenKey="pos.sessions">
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Clock className="w-6 h-6 text-primary" />
            {t('opsRoutes.sessions.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('opsRoutes.sessions.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 me-1.5" />
            {t('opsRoutes.sessions.refresh')}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setOpenDialogError(null);
              setIsOpenModal(true);
            }}
          >
            <Plus className="w-4 h-4 me-1.5" />
            {t('opsRoutes.sessions.openNewShift')}
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-destructive hover:text-destructive"
            onClick={() => setErrorMessage(null)}
            aria-label={t('opsRoutes.sessions.dismissError')}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('opsRoutes.sessions.colSession')}</TableHead>
                <TableHead>{t('opsRoutes.sessions.colTerminal')}</TableHead>
                <TableHead>{t('opsRoutes.sessions.colCashier')}</TableHead>
                <TableHead>{t('opsRoutes.sessions.colStatus')}</TableHead>
                <TableHead className="text-end">{t('opsRoutes.sessions.colOpeningFloat')}</TableHead>
                <TableHead className="text-end">{t('opsRoutes.sessions.colExpectedCash')}</TableHead>
                <TableHead className="text-end">{t('opsRoutes.sessions.colActualCash')}</TableHead>
                <TableHead className="text-end">{t('opsRoutes.sessions.colVariance')}</TableHead>
                <TableHead className="text-end">{t('opsRoutes.sessions.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    {t('opsRoutes.sessions.loading')}
                  </TableCell>
                </TableRow>
              ) : sessions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    {t('opsRoutes.sessions.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                sessions.map((s) => (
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
                            : s.status === 'FORCE_CLOSED'
                              ? 'destructive'
                              : s.status === 'RECONCILED'
                                ? 'outline'
                                : 'secondary'
                        }
                      >
                        {t(`opsRoutes.sessions.statusLabels.${s.status}`, { defaultValue: s.status })}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      ${Number(s.openingFloat).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-end font-mono font-semibold">
                      ${Number(s.expectedCash).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-end font-mono">
                      {s.actualCash ? `$${Number(s.actualCash).toFixed(2)}` : '—'}
                    </TableCell>
                    <TableCell
                      className={`text-end font-mono font-bold ${
                        Number(s.cashVariance) < 0
                          ? 'text-destructive'
                          : Number(s.cashVariance) > 0
                            ? 'text-amber-600'
                            : ''
                      }`}
                    >
                      {s.cashVariance ? `$${Number(s.cashVariance).toFixed(2)}` : '—'}
                    </TableCell>
                    <TableCell className="text-end space-x-1">
                      {s.status === 'OPEN' && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setMovementSessionId(s.id)}
                          >
                            <ArrowUpDown className="w-3.5 h-3.5 me-1" />
                            {t('opsRoutes.sessions.cashInOut')}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setClosingSession(s)}
                          >
                            <Lock className="w-3.5 h-3.5 me-1" />
                            {t('opsRoutes.sessions.close')}
                          </Button>
                        </>
                      )}
                      {canReconcile &&
                        (s.status === 'CLOSED' || s.status === 'FORCE_CLOSED') && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setReconcileError(null);
                              setReconcilingSession(s);
                            }}
                            disabled={reconcileMutation.isPending}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 me-1" />
                            {t('opsRoutes.sessions.managerReconcile')}
                          </Button>
                        )}
                      {s.status === 'RECONCILED' && s.reconciledByName && (
                        <span className="text-xs text-muted-foreground">
                          {t('opsRoutes.sessions.reconciledBy', { name: s.reconciledByName })}
                        </span>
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
        errorMessage={openDialogError}
        onClose={() => {
          setOpenDialogError(null);
          setIsOpenModal(false);
        }}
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

      <ReconcileSessionDialog
        isOpen={Boolean(reconcilingSession)}
        session={reconcilingSession}
        isSubmitting={reconcileMutation.isPending}
        errorMessage={reconcileError}
        onClose={() => {
          setReconcileError(null);
          setReconcilingSession(null);
        }}
        onConfirmReconcile={async (payload) => {
          await reconcileMutation.mutateAsync(payload);
        }}
      />
      </div>
    </ScreenGuard>
  );
}

