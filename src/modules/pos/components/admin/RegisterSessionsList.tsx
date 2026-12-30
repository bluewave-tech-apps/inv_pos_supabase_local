import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Lock, ReceiptText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  forceCloseRegisterSessionServerFn,
  reconcileRegisterSessionServerFn,
} from '../../api/pos-registers.api'
import type { PosCashMovementDto, PosRegisterSessionDto } from '../../types/pos.types'
import { RegisterXZReportDialog } from '../reports/RegisterXZReportDialog'

export type RegisterSessionRow = PosRegisterSessionDto & {
  movements?: PosCashMovementDto[]
}

export interface RegisterSessionsListProps {
  sessions: RegisterSessionRow[]
  canReconcile?: boolean
  canForceClose?: boolean
}

const STATUS_BADGE: Record<string, string> = {
  OPEN: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  PENDING_VARIANCE_APPROVAL: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  CLOSED: 'border-slate-500/40 bg-slate-500/10 text-foreground/85',
  RECONCILED: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
  FORCE_CLOSED: 'border-red-500/40 bg-red-500/10 text-red-300',
}

export function RegisterSessionsList({
  sessions,
  canReconcile = true,
  canForceClose = true,
}: RegisterSessionsListProps) {
  const { t, i18n } = useTranslation('pos')
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US'
  const queryClient = useQueryClient()
  const [reconcileTarget, setReconcileTarget] = useState<RegisterSessionRow | null>(null)
  const [forceCloseTarget, setForceCloseTarget] = useState<RegisterSessionRow | null>(null)
  const [xzSessionId, setXzSessionId] = useState<string | null>(null)
  const [adjustmentAmount, setAdjustmentAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['pos-register-sessions'] })
  }

  const reconcileMutation = useMutation({
    mutationFn: () => {
      if (!reconcileTarget) throw new Error(t('adminExt.registerSessions.noSessionSelected'))
      return reconcileRegisterSessionServerFn({
        data: {
          registerSessionId: reconcileTarget.id,
          adjustmentAmount: adjustmentAmount.trim() || null,
          decisionNotes: notes.trim() || null,
        },
      })
    },
    onSuccess: async () => {
      setErrorMessage(null)
      setReconcileTarget(null)
      setAdjustmentAmount('')
      setNotes('')
      await refresh()
    },
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : t('adminExt.registerSessions.reconcileFailed')),
  })

  const forceCloseMutation = useMutation({
    mutationFn: () => {
      if (!forceCloseTarget) throw new Error(t('adminExt.registerSessions.noSessionSelected'))
      return forceCloseRegisterSessionServerFn({
        data: {
          registerSessionId: forceCloseTarget.id,
          reason: notes.trim() || 'Administrative force-close',
        },
      })
    },
    onSuccess: async () => {
      setErrorMessage(null)
      setForceCloseTarget(null)
      setNotes('')
      await refresh()
    },
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : t('adminExt.registerSessions.forceCloseFailed')),
  })

  return (
    <div className="space-y-4">
      {errorMessage && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {errorMessage}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t('adminExt.registerSessions.title', { count: sessions.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('adminExt.registerSessions.colSessionRegister')}</TableHead>
                <TableHead>{t('adminExt.registerSessions.colStatus')}</TableHead>
                <TableHead className="text-end">{t('adminExt.registerSessions.colOpening')}</TableHead>
                <TableHead className="text-end">{t('adminExt.registerSessions.colExpectedCash')}</TableHead>
                <TableHead className="text-end">{t('adminExt.registerSessions.colActualVariance')}</TableHead>
                <TableHead>{t('adminExt.registerSessions.colOperators')}</TableHead>
                <TableHead className="text-end">{t('adminExt.registerSessions.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    {t('adminExt.registerSessions.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                sessions.map((s) => {
                  const hasVariance = s.cashVariance !== null && s.cashVariance !== undefined && s.cashVariance !== 0
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <div className="font-semibold">
                          #{s.id} · {s.registerCode ?? s.cashRegisterId}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {t('adminExt.registerSessions.openedAt', {
                            time: new Date(s.openedAt).toLocaleString(locale),
                          })}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE[s.status] ?? STATUS_BADGE.CLOSED
                          }`}
                        >
                          {t(`adminExt.registerSessions.statuses.${s.status}`, { defaultValue: s.status })}
                        </span>
                      </TableCell>
                      <TableCell className="text-end font-mono text-xs">
                        {s.openingBalance.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-end font-mono text-xs">
                        {s.expectedCash.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-end font-mono text-xs">
                        {s.actualCash !== null && s.actualCash !== undefined ? (
                          <div>
                            <div>{s.actualCash.toFixed(2)}</div>
                            <div
                              className={
                                hasVariance ? 'text-amber-400 font-semibold' : 'text-emerald-400'
                              }
                            >
                              {s.cashVariance! > 0 ? `+${s.cashVariance!.toFixed(2)}` : s.cashVariance!.toFixed(2)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>
                          {t('adminExt.registerSessions.openedBy', {
                            name: s.openedByName ?? s.openedByEmployeeId,
                          })}
                        </div>
                        {s.closedByEmployeeId && (
                          <div className="text-muted-foreground">
                            {t('adminExt.registerSessions.closedBy', {
                              name: s.closedByName ?? s.closedByEmployeeId,
                            })}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-end">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setXzSessionId(s.id)}
                          >
                            <ReceiptText className="me-1 h-3.5 w-3.5" />
                            {s.status === 'OPEN'
                              ? t('adminExt.registerSessions.xReport')
                              : t('adminExt.registerSessions.zReport')}
                          </Button>
                          {canReconcile &&
                            ['CLOSED', 'PENDING_VARIANCE_APPROVAL', 'FORCE_CLOSED'].includes(
                              s.status
                            ) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setReconcileTarget(s)
                                  setAdjustmentAmount('')
                                  setNotes('')
                                }}
                              >
                                <CheckCircle2 className="me-1 h-3.5 w-3.5" />
                                {t('adminExt.registerSessions.reconcileBtn')}
                              </Button>
                            )}
                          {canForceClose &&
                            ['OPEN', 'PENDING_VARIANCE_APPROVAL'].includes(s.status) && (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => {
                                  setForceCloseTarget(s)
                                  setNotes('')
                                }}
                              >
                                <Lock className="me-1 h-3.5 w-3.5" />
                                {t('adminExt.registerSessions.forceCloseBtn')}
                              </Button>
                            )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(reconcileTarget)}
        onOpenChange={(open) => {
          if (!open) setReconcileTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t('adminExt.registerSessions.reconcileTitle', { id: reconcileTarget?.id })}
            </DialogTitle>
            <DialogDescription>
              {t('adminExt.registerSessions.reconcileDescription')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="rounded-md border border-border bg-muted/20 p-3 text-xs space-y-1">
              <div>
                {t('adminExt.registerSessions.expectedLabel', {
                  amount: reconcileTarget?.expectedCash.toFixed(2),
                })}
              </div>
              <div>
                {t('adminExt.registerSessions.actualCountedLabel', {
                  amount: reconcileTarget?.actualCash?.toFixed(2) ?? '—',
                })}
              </div>
              <div className="font-semibold text-amber-300">
                {t('adminExt.registerSessions.varianceLabel', {
                  amount: reconcileTarget?.cashVariance?.toFixed(2) ?? '0.00',
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminExt.registerSessions.adjustingEntryLabel')}</Label>
              <Input
                value={adjustmentAmount}
                onChange={(e) => setAdjustmentAmount(e.target.value)}
                placeholder={t('adminExt.registerSessions.adjustingEntryPlaceholder')}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminExt.registerSessions.managerSignOffLabel')}</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('adminExt.registerSessions.managerSignOffPlaceholder')}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReconcileTarget(null)}>
              {t('adminExt.registerSessions.cancel')}
            </Button>
            <Button disabled={reconcileMutation.isPending} onClick={() => reconcileMutation.mutate()}>
              {reconcileMutation.isPending
                ? t('adminExt.registerSessions.reconciling')
                : t('adminExt.registerSessions.confirmReconcile')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(forceCloseTarget)}
        onOpenChange={(open) => {
          if (!open) setForceCloseTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-400">
              <AlertTriangle className="h-5 w-5" />
              {t('adminExt.registerSessions.forceCloseTitle', { id: forceCloseTarget?.id })}
            </DialogTitle>
            <DialogDescription>
              {t('adminExt.registerSessions.forceCloseDescription')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>{t('adminExt.registerSessions.forceCloseReasonLabel')}</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('adminExt.registerSessions.forceCloseReasonPlaceholder')}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setForceCloseTarget(null)}>
              {t('adminExt.registerSessions.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={forceCloseMutation.isPending || notes.trim().length < 3}
              onClick={() => forceCloseMutation.mutate()}
            >
              {forceCloseMutation.isPending
                ? t('adminExt.registerSessions.closing')
                : t('adminExt.registerSessions.forceCloseConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RegisterXZReportDialog
        registerSessionId={xzSessionId}
        open={Boolean(xzSessionId)}
        onOpenChange={(open) => !open && setXzSessionId(null)}
      />
    </div>
  )
}

