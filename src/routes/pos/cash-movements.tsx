import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowDownUp, ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  listRegisterSessionsServerFn,
  recordRegisterCashMovementServerFn,
} from '@/modules/pos/api/pos-registers.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { usePosOperatorStore } from '@/modules/pos/stores/pos-operator.store'

export const Route = createFileRoute('/pos/cash-movements')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.cashMovementsTitle'),
      description: i18nInstance.t('pos:opsSeo.cashMovementsDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosCashMovementsPage,
})

function PosCashMovementsPage() {
  const { t, i18n } = useTranslation('pos')
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US'
  const queryClient = useQueryClient()
  const { activeRegisterSessionId, activePosSessionId } = usePosOperatorStore()

  const [selectedRegId, setSelectedRegId] = useState(activeRegisterSessionId ?? '')
  const [movementType, setMovementType] = useState<'CASH_IN' | 'CASH_OUT' | 'ADJUSTMENT'>(
    'CASH_IN'
  )
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successNotice, setSuccessNotice] = useState<string | null>(null)

  const { data: openSessions = [], isLoading } = useQuery({
    queryKey: ['pos-register-sessions', 'OPEN'],
    queryFn: () => listRegisterSessionsServerFn({ data: { status: 'OPEN', limit: 50 } }),
  })

  const currentReg =
    openSessions.find((s) => s.id === (selectedRegId || activeRegisterSessionId)) ??
    openSessions[0] ??
    null

  const movementMutation = useMutation({
    mutationFn: () => {
      if (!currentReg) throw new Error(t('opsRoutes.cashMovements.selectOpenFirst'))
      return recordRegisterCashMovementServerFn({
        data: {
          registerSessionId: currentReg.id,
          posSessionId: activePosSessionId ?? null,
          movementType,
          amount,
          reason,
        },
      })
    },
    onSuccess: async () => {
      setErrorMessage(null)
      setSuccessNotice(t('opsRoutes.cashMovements.successRecorded'))
      setAmount('')
      setReason('')
      await queryClient.invalidateQueries({ queryKey: ['pos-register-sessions'] })
    },
    onError: (err) => {
      setSuccessNotice(null)
      setErrorMessage(err instanceof Error ? err.message : t('opsRoutes.cashMovements.failedPost'))
    },
  })

  return (
    <ScreenGuard screenKey="pos.ops.cash_movements">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/pos">
              <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
              {t('opsRoutes.nav.backToPos')}
            </Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <ArrowDownUp className="h-5 w-5 text-amber-400" />
              {t('opsRoutes.cashMovements.title')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('opsRoutes.cashMovements.subtitle')}
            </p>
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {errorMessage}
          </div>
        )}
        {successNotice && (
          <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            {successNotice}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-5">
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">{t('opsRoutes.cashMovements.postTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>{t('opsRoutes.cashMovements.openRegisterSession')}</Label>
                <select
                  value={currentReg?.id ?? ''}
                  onChange={(e) => setSelectedRegId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {openSessions.length === 0 ? (
                    <option value="">{t('opsRoutes.cashMovements.noOpenSessions')}</option>
                  ) : (
                    openSessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {t('opsRoutes.cashMovements.sessionOption', {
                          id: s.id,
                          code: s.registerCode ?? s.cashRegisterId,
                          expected: s.expectedCash.toFixed(2),
                        })}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>{t('opsRoutes.cashMovements.movementType')}</Label>
                <select
                  value={movementType}
                  onChange={(e) => setMovementType(e.target.value as any)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="CASH_IN">{t('opsRoutes.cashMovements.typeCashIn')}</option>
                  <option value="CASH_OUT">{t('opsRoutes.cashMovements.typeCashOut')}</option>
                  <option value="ADJUSTMENT">{t('opsRoutes.cashMovements.typeAdjustment')}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>{t('opsRoutes.cashMovements.amount')}</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="space-y-1.5">
                <Label>{t('opsRoutes.cashMovements.mandatoryReason')}</Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t('opsRoutes.cashMovements.reasonPlaceholder')}
                  rows={2}
                />
              </div>

              <Button
                className="w-full"
                disabled={
                  !currentReg ||
                  !amount ||
                  reason.trim().length < 3 ||
                  movementMutation.isPending
                }
                onClick={() => movementMutation.mutate()}
              >
                {movementMutation.isPending
                  ? t('opsRoutes.cashMovements.recording')
                  : t('opsRoutes.cashMovements.recordButton')}
              </Button>
            </CardContent>
          </Card>

          <Card className="md:col-span-3">
            <CardHeader>
              <CardTitle className="text-base">
                {currentReg
                  ? t('opsRoutes.cashMovements.ledgerTitleWithId', { id: currentReg.id })
                  : t('opsRoutes.cashMovements.ledgerTitle')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  {t('opsRoutes.common.loading')}
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('opsRoutes.cashMovements.colType')}</TableHead>
                      <TableHead className="text-end">{t('opsRoutes.cashMovements.colAmount')}</TableHead>
                      <TableHead>{t('opsRoutes.cashMovements.colReason')}</TableHead>
                      <TableHead>{t('opsRoutes.cashMovements.colTime')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!currentReg || currentReg.movements.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                          {t('opsRoutes.cashMovements.emptyMovements')}
                        </TableCell>
                      </TableRow>
                    ) : (
                      currentReg.movements.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell>
                            <Badge variant="outline">
                              {t(`opsRoutes.cashMovements.movementBadges.${m.movementType}`, {
                                defaultValue: m.movementType,
                              })}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-end font-mono text-xs">
                            {m.amount.toFixed(2)}
                          </TableCell>
                          <TableCell className="text-xs">{m.reason ?? '—'}</TableCell>
                          <TableCell className="text-[11px] text-muted-foreground">
                            {new Date(m.createdAt).toLocaleString(locale)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </ScreenGuard>
  )
}

