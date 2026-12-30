import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { ArrowRight, KeyRound, Monitor, ShieldCheck, Store } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { listMyAssignedTerminalsServerFn } from '@/modules/pos/api/pos-employees.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PinSwitchModal } from '@/modules/pos/components/admin/PinSwitchModal'
import { usePosOperatorStore } from '@/modules/pos/stores/pos-operator.store'
import type { PosAssignedTerminalOptionDto } from '@/modules/pos/services/pos-employee.service'

export const Route = createFileRoute('/pos/login')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.loginTitle'),
      description: i18nInstance.t('pos:opsSeo.loginDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosTerminalLoginPage,
})

function PosTerminalLoginPage() {
  const { t, i18n } = useTranslation('pos')
  const locale = i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US'
  const navigate = useNavigate()
  const { activeTerminal, operatorName, setActiveTerminal, setOperatorVerified } =
    usePosOperatorStore()

  const [selectedForPin, setSelectedForPin] = useState<PosAssignedTerminalOptionDto | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['pos-my-assigned-terminals'],
    queryFn: () => listMyAssignedTerminalsServerFn(),
  })

  const handleSelectTerminal = (terminal: PosAssignedTerminalOptionDto) => {
    setActiveTerminal(terminal)
    if (data?.pinConfigured) {
      setSelectedForPin(terminal)
    } else {
      void navigate({ to: '/pos' })
    }
  }

  return (
    <ScreenGuard screenKey="pos.ops.login">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Monitor className="h-6 w-6 text-amber-400" />
              {t('opsRoutes.login.title')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('opsRoutes.login.subtitle')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {activeTerminal && (
              <Badge variant="outline" className="border-emerald-500/40 text-emerald-300">
                {t('opsRoutes.login.activeBadge', {
                  code: activeTerminal.terminalCode,
                  operator: operatorName ? ` · ${operatorName}` : '',
                })}
              </Badge>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link to="/pos/pin">
                <KeyRound className="me-1.5 h-3.5 w-3.5" />
                {t('opsRoutes.login.pinSettings')}
              </Link>
            </Button>
          </div>
        </div>

        {error && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error instanceof Error ? error.message : t('opsRoutes.login.loadError')}
          </div>
        )}

        {isLoading ? (
          <div className="rounded-lg border border-border p-12 text-center text-sm text-muted-foreground">
            {t('opsRoutes.login.loading')}
          </div>
        ) : !data || data.terminals.length === 0 ? (
          <Card>
            <CardContent className="space-y-3 py-12 text-center">
              <p className="text-sm font-medium text-foreground">
                {t('opsRoutes.login.emptyTitle')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('opsRoutes.login.emptySubtitle')}
              </p>
              <Button variant="outline" size="sm" asChild>
                <Link to="/pos/admin/terminals">{t('opsRoutes.login.openAdmin')}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.terminals.map((term, idx) => {
              const isCurrent = activeTerminal?.terminalId === term.terminalId
              return (
                <motion.div
                  key={term.terminalId}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.04 }}
                >
                  <Card
                    className={`h-full transition-colors ${
                      isCurrent ? 'border-amber-500 bg-amber-500/5' : 'hover:border-primary/50'
                    }`}
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base">{term.name}</CardTitle>
                          <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                            {term.terminalCode}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <Badge variant="outline">
                            {t(`opsRoutes.login.terminalTypes.${term.terminalType}`, {
                              defaultValue: term.terminalType,
                            })}
                          </Badge>
                          {term.isPrimary && (
                            <Badge className="bg-amber-500/20 text-amber-300">
                              {t('opsRoutes.login.primaryBadge')}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-1 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <Store className="h-3.5 w-3.5" />
                          <span>
                            {term.storeName} · {term.branchName}
                          </span>
                        </div>
                        {term.validUntil && (
                          <div>
                            {t('opsRoutes.login.expiresAt', {
                              date: new Date(term.validUntil).toLocaleString(locale),
                            })}
                          </div>
                        )}
                      </div>

                      <Button
                        className="w-full"
                        onClick={() => handleSelectTerminal(term)}
                      >
                        {data.pinConfigured ? (
                          <>
                            <ShieldCheck className="me-1.5 h-4 w-4" />
                            {t('opsRoutes.login.unlockWithPin')}
                          </>
                        ) : (
                          <>
                            {t('opsRoutes.login.enterTerminal')}
                            <ArrowRight className="ms-1.5 h-4 w-4 rtl:rotate-180" />
                          </>
                        )}
                      </Button>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </div>
        )}

        {selectedForPin && data && (
          <PinSwitchModal
            open={Boolean(selectedForPin)}
            onOpenChange={(open) => {
              if (!open) setSelectedForPin(null)
            }}
            terminalId={selectedForPin.terminalId}
            terminalLabel={`${selectedForPin.terminalCode} — ${selectedForPin.name}`}
            purpose="CASHIER_SWITCH"
            defaultEmployeeId={data.employeeId}
            onVerified={(res) => {
              setActiveTerminal(selectedForPin)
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

