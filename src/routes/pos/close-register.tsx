import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, CheckCircle2, Lock, ReceiptText } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { listRegisterSessionsServerFn } from '@/modules/pos/api/pos-registers.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { CloseRegisterForm } from '@/modules/pos/components/CloseRegisterForm'
import { RegisterXZReportDialog } from '@/modules/pos/components/reports/RegisterXZReportDialog'
import { usePosOperatorStore } from '@/modules/pos/stores/pos-operator.store'
import type { PosRegisterSessionDto } from '@/modules/pos/types/pos.types'

export const Route = createFileRoute('/pos/close-register')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.closeRegisterTitle'),
      description: i18nInstance.t('pos:opsSeo.closeRegisterDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CloseCashRegisterPage,
})

function CloseCashRegisterPage() {
  const { t } = useTranslation('pos')
  const { hasPermission } = useAuthorization()
  const { activeRegisterSessionId, setSessionIds } = usePosOperatorStore()
  const [selectedId, setSelectedId] = useState<string>(activeRegisterSessionId ?? '')
  const [closedSummary, setClosedSummary] = useState<PosRegisterSessionDto | null>(null)
  const [xzOpen, setXzOpen] = useState(false)

  const { data: openSessions = [], isLoading } = useQuery({
    queryKey: ['pos-register-sessions', 'OPEN'],
    queryFn: () => listRegisterSessionsServerFn({ data: { status: 'OPEN', limit: 50 } }),
  })

  const currentSession =
    openSessions.find((s) => s.id === (selectedId || activeRegisterSessionId)) ??
    openSessions[0] ??
    null

  return (
    <ScreenGuard screenKey="pos.ops.close_register">
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/pos">
              <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
              {t('opsRoutes.nav.backToPos')}
            </Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Lock className="h-5 w-5 text-amber-400" />
              {t('opsRoutes.closeRegister.title')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('opsRoutes.closeRegister.subtitle')}
            </p>
          </div>
        </div>

        {closedSummary && (
          <Card className="border-emerald-500/40 bg-emerald-500/5">
            <CardContent className="space-y-2 py-4 text-sm">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                {t('opsRoutes.closeRegister.submittedSummary', {
                  id: closedSummary.id,
                  status: t(`errorBoundary.statuses.${closedSummary.status}`, {
                    defaultValue: closedSummary.status,
                  }),
                })}
              </div>
              <div className="grid grid-cols-3 gap-4 text-xs">
                <div>
                  {t('opsRoutes.closeRegister.expectedAmount', {
                    amount: closedSummary.expectedCash.toFixed(2),
                  })}
                </div>
                <div>
                  {t('opsRoutes.closeRegister.actualAmount', {
                    amount: closedSummary.actualCash?.toFixed(2) ?? '0.00',
                  })}
                </div>
                <div>
                  {t('opsRoutes.closeRegister.varianceAmount', {
                    amount: closedSummary.cashVariance?.toFixed(2) ?? '0.00',
                  })}
                </div>
              </div>
              {closedSummary.status === 'PENDING_VARIANCE_APPROVAL' && (
                <Badge variant="outline" className="border-amber-500/40 text-amber-300">
                  {t('opsRoutes.closeRegister.varianceApprovalQueued')}
                </Badge>
              )}
              <div className="pt-2">
                <Button size="sm" variant="outline" onClick={() => setXzOpen(true)}>
                  <ReceiptText className="h-4 w-4 me-1.5" />
                  {t('opsRoutes.closeRegister.printZReport')}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <RegisterXZReportDialog
          registerSessionId={closedSummary?.id ?? null}
          open={xzOpen}
          onOpenChange={setXzOpen}
        />

        {isLoading ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            {t('opsRoutes.closeRegister.loading')}
          </div>
        ) : !currentSession ? (
          <Card>
            <CardContent className="space-y-3 py-10 text-center text-sm">
              <p className="text-muted-foreground">
                {t('opsRoutes.closeRegister.emptyOpenSessions')}
              </p>
              <Button variant="outline" size="sm" asChild>
                <Link to="/pos/open-register">{t('opsRoutes.closeRegister.openRegisterCta')}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {openSessions.length > 1 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium">
                  {t('opsRoutes.closeRegister.selectSessionLabel')}
                </label>
                <select
                  value={currentSession.id}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  {openSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t('opsRoutes.closeRegister.sessionOption', {
                        id: s.id,
                        code: s.registerCode ?? s.cashRegisterId,
                        openedBy: s.openedByName ?? s.openedByEmployeeId,
                      })}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <CloseRegisterForm
              session={currentSession}
              allowViewExpectedCash={hasPermission('pos.register.blind_count_view')}
              onClosed={(closed) => {
                setClosedSummary(closed)
                if (activeRegisterSessionId === closed.id) {
                  setSessionIds({ registerSessionId: null })
                }
              }}
            />
          </div>
        )}
      </div>
    </ScreenGuard>
  )
}

