import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { ArrowRight, KeyRound, Monitor, ShieldCheck, Store } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
      title: 'POS Terminal Selection & Operator Login',
      description: 'Select an assigned active POS terminal and authenticate with your operator PIN.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosTerminalLoginPage,
})

function PosTerminalLoginPage() {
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
              POS Terminal Login
            </h1>
            <p className="text-sm text-muted-foreground">
              Choose one of your actively assigned terminals to launch cashier operations.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {activeTerminal && (
              <Badge variant="outline" className="border-emerald-500/40 text-emerald-300">
                Active: {activeTerminal.terminalCode}
                {operatorName ? ` · ${operatorName}` : ''}
              </Badge>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link to="/pos/pin">
                <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                PIN Settings / Switch
              </Link>
            </Button>
          </div>
        </div>

        {error && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error instanceof Error ? error.message : 'Unable to load assigned terminals.'}
          </div>
        )}

        {isLoading ? (
          <div className="rounded-lg border border-border p-12 text-center text-sm text-muted-foreground">
            Loading your assigned POS terminals...
          </div>
        ) : !data || data.terminals.length === 0 ? (
          <Card>
            <CardContent className="space-y-3 py-12 text-center">
              <p className="text-sm font-medium text-foreground">
                No active POS terminal assignments found for your employee profile.
              </p>
              <p className="text-xs text-muted-foreground">
                Ask a POS Administrator or Manager to assign you to an active terminal first.
              </p>
              <Button variant="outline" size="sm" asChild>
                <Link to="/pos/admin/terminals">Open Terminal Administration</Link>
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
                      isCurrent ? 'border-amber-500 bg-amber-500/5' : 'hover:border-amber-500/50'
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
                          <Badge variant="outline">{term.terminalType}</Badge>
                          {term.isPrimary && (
                            <Badge className="bg-amber-500/20 text-amber-300">PRIMARY</Badge>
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
                          <div>Expires: {new Date(term.validUntil).toLocaleString()}</div>
                        )}
                      </div>

                      <Button
                        className="w-full"
                        onClick={() => handleSelectTerminal(term)}
                      >
                        {data.pinConfigured ? (
                          <>
                            <ShieldCheck className="mr-1.5 h-4 w-4" />
                            Unlock with PIN
                          </>
                        ) : (
                          <>
                            Enter Terminal
                            <ArrowRight className="ml-1.5 h-4 w-4" />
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

