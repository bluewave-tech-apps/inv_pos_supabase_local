import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, CheckCircle2, KeyRound, Lock, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  listMyAssignedTerminalsServerFn,
  listTerminalEmployeesServerFn,
  setEmployeePinServerFn,
} from '@/modules/pos/api/pos-employees.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PinSwitchModal } from '@/modules/pos/components/admin/PinSwitchModal'
import { usePosOperatorStore } from '@/modules/pos/stores/pos-operator.store'

export const Route = createFileRoute('/pos/pin')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.pinTitle'),
      description: i18nInstance.t('pos:opsSeo.pinDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosPinOperationsPage,
})

function PosPinOperationsPage() {
  const { t, i18n } = useTranslation('pos')
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const {
    activeTerminal,
    operatorName,
    operatorNumber,
    isLocked,
    pinVerifiedAt,
    lockTerminal,
    setOperatorVerified,
  } = usePosOperatorStore()

  const [switchModalOpen, setSwitchModalOpen] = useState(false)
  const [newPin, setNewPin] = useState('')
  const [pinNotice, setPinNotice] = useState<string | null>(null)
  const [pinError, setPinError] = useState<string | null>(null)

  const { data: myData } = useQuery({
    queryKey: ['pos-my-assigned-terminals'],
    queryFn: () => listMyAssignedTerminalsServerFn(),
  })

  const effectiveTerminalId =
    activeTerminal?.terminalId ?? myData?.terminals[0]?.terminalId ?? ''

  const { data: terminalOperators = [] } = useQuery({
    queryKey: ['pos-terminal-employees', effectiveTerminalId, false],
    queryFn: () =>
      listTerminalEmployeesServerFn({
        data: { terminalId: effectiveTerminalId, includeInactive: false },
      }),
    enabled: Boolean(effectiveTerminalId),
  })

  const setOwnPinMutation = useMutation({
    mutationFn: () => {
      if (!myData?.employeeId) throw new Error(t('opsRoutes.pin.employeeNotLoaded'))
      return setEmployeePinServerFn({
        data: { employeeId: myData.employeeId, pin: newPin },
      })
    },
    onSuccess: async () => {
      setPinError(null)
      setPinNotice(t('opsRoutes.pin.pinUpdated'))
      setNewPin('')
      await queryClient.invalidateQueries({ queryKey: ['pos-my-assigned-terminals'] })
    },
    onError: (err) => {
      setPinNotice(null)
      setPinError(err instanceof Error ? err.message : t('opsRoutes.pin.pinSaveError'))
    },
  })

  const operatorOptions = terminalOperators.map((op) => ({
    employeeId: op.employeeId,
    employeeName: op.employeeName ?? `#${op.employeeId}`,
    employeeCode: op.employeeCode,
  }))

  return (
    <ScreenGuard screenKey="pos.ops.pin">
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('opsRoutes.nav.backToPos')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <KeyRound className="h-5 w-5 text-[var(--status-amber-text)]" aria-hidden="true" />
                {t('opsRoutes.pin.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.pin.subtitle')}
              </p>
            </div>
          </div>
          {isLocked ? (
            <Badge variant="destructive">{t('opsRoutes.pin.terminalLockedBadge')}</Badge>
          ) : (
            <Badge variant="outline" className="border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)]">
              {t('opsRoutes.pin.unlockedBadge')}
            </Badge>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('opsRoutes.pin.activeOperatorTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="rounded-md border border-border bg-muted/20 p-3 text-xs space-y-1">
                <div>
                  <span className="text-muted-foreground">{t('opsRoutes.pin.terminalLabel')}</span>{' '}
                  <span className="font-medium">
                    {activeTerminal
                      ? `${activeTerminal.terminalCode} — ${activeTerminal.name}`
                      : t('opsRoutes.pin.terminalNotSelected')}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">{t('opsRoutes.pin.currentOperatorLabel')}</span>{' '}
                  <span className="font-medium">
                    {operatorName ?? t('opsRoutes.pin.authenticatedUser')}
                    {operatorNumber ? ` (${operatorNumber})` : ''}
                  </span>
                </div>
                {pinVerifiedAt && (
                  <div>
                    <span className="text-muted-foreground">{t('opsRoutes.pin.pinVerifiedLabel')}</span>{' '}
                    {new Date(pinVerifiedAt).toLocaleString(locale)}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() => setSwitchModalOpen(true)}
                  disabled={!effectiveTerminalId}
                >
                  <RefreshCw className="me-1.5 h-4 w-4" />
                  {t('opsRoutes.pin.switchVerifyButton')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    lockTerminal()
                    setSwitchModalOpen(true)
                  }}
                  disabled={!effectiveTerminalId}
                >
                  <Lock className="me-1.5 h-4 w-4" />
                  {t('opsRoutes.pin.lockScreenButton')}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('opsRoutes.pin.updatePinTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">
                {t('opsRoutes.pin.pinPolicyHelp')}
              </p>

              {pinNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 rounded-md border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] px-3 py-2 text-xs text-[var(--status-emerald-text)]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{pinNotice}</span>
                </div>
              )}
              {pinError && (
                <div
                  role="alert"
                  className="rounded-md border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-2 text-xs text-[var(--status-rose-text)]"
                >
                  {pinError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="own-pin-input">{t('opsRoutes.pin.newPinLabel')}</Label>
                <Input
                  id="own-pin-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={12}
                  value={newPin}
                  onChange={(e) => {
                    setPinError(null)
                    setNewPin(e.target.value.replace(/\D/g, '').slice(0, 12))
                  }}
                  placeholder={t('opsRoutes.pin.newPinPlaceholder')}
                />
              </div>

              <Button
                type="button"
                onClick={() => setOwnPinMutation.mutate()}
                disabled={newPin.length < 4 || setOwnPinMutation.isPending || !myData?.employeeId}
              >
                {setOwnPinMutation.isPending
                  ? t('opsRoutes.pin.savingPin')
                  : t('opsRoutes.pin.updatePinButton')}
              </Button>
            </CardContent>
          </Card>
        </div>

        {effectiveTerminalId && (
          <PinSwitchModal
            open={switchModalOpen}
            onOpenChange={setSwitchModalOpen}
            terminalId={effectiveTerminalId}
            terminalLabel={activeTerminal?.terminalCode}
            purpose="CASHIER_SWITCH"
            operators={operatorOptions}
            defaultEmployeeId={myData?.employeeId}
            onVerified={(res) => {
              setOperatorVerified({
                employeeId: res.employeeId,
                employeeName: res.employeeName,
                employeeNumber: res.employeeNumber,
                verifiedAt: res.verifiedAt,
              })
              void navigate({ to: '/pos' })
            }}
          />
        )}
      </div>
    </ScreenGuard>
  )
}

