import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2, KeyRound, Lock, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
      title: 'Operator PIN Lock & Switch',
      description: 'Lock terminal, switch active cashier with PIN, or update your personal POS PIN.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosPinOperationsPage,
})

function PosPinOperationsPage() {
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
      if (!myData?.employeeId) throw new Error('Employee context not loaded.')
      return setEmployeePinServerFn({
        data: { employeeId: myData.employeeId, pin: newPin },
      })
    },
    onSuccess: async () => {
      setPinError(null)
      setPinNotice('Your POS operator PIN has been updated.')
      setNewPin('')
      await queryClient.invalidateQueries({ queryKey: ['pos-my-assigned-terminals'] })
    },
    onError: (err) => {
      setPinNotice(null)
      setPinError(err instanceof Error ? err.message : 'Unable to save PIN.')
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
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Back to POS
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <KeyRound className="h-5 w-5 text-amber-400" />
                Operator PIN &amp; Fast Cashier Switch
              </h1>
              <p className="text-sm text-muted-foreground">
                Quick-switch cashier on shared terminals or configure your personal numeric PIN.
              </p>
            </div>
          </div>
          {isLocked ? (
            <Badge variant="destructive">TERMINAL LOCKED</Badge>
          ) : (
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-300">
              UNLOCKED
            </Badge>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Active Terminal Operator</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="rounded-md border border-border bg-muted/20 p-3 text-xs space-y-1">
                <div>
                  <span className="text-muted-foreground">Terminal:</span>{' '}
                  <span className="font-medium">
                    {activeTerminal
                      ? `${activeTerminal.terminalCode} — ${activeTerminal.name}`
                      : 'Not selected (go to Terminal Login)'}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Current Operator:</span>{' '}
                  <span className="font-medium">
                    {operatorName ?? 'Authenticated Session User'}
                    {operatorNumber ? ` (${operatorNumber})` : ''}
                  </span>
                </div>
                {pinVerifiedAt && (
                  <div>
                    <span className="text-muted-foreground">PIN Verified:</span>{' '}
                    {new Date(pinVerifiedAt).toLocaleString()}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() => setSwitchModalOpen(true)}
                  disabled={!effectiveTerminalId}
                >
                  <RefreshCw className="mr-1.5 h-4 w-4" />
                  Switch / Verify Operator PIN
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
                  <Lock className="mr-1.5 h-4 w-4" />
                  Lock Screen
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Set / Update My Operator PIN</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">
                Choose a 4–12 digit PIN for shared terminal switching and sensitive confirmations.
                Trivial sequences (e.g. 1234, 1111) are rejected.
              </p>

              {pinNotice && (
                <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {pinNotice}
                </div>
              )}
              {pinError && (
                <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {pinError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="own-pin-input">New Personal PIN</Label>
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
                  placeholder="Enter 4–12 numeric digits"
                />
              </div>

              <Button
                type="button"
                onClick={() => setOwnPinMutation.mutate()}
                disabled={newPin.length < 4 || setOwnPinMutation.isPending || !myData?.employeeId}
              >
                {setOwnPinMutation.isPending ? 'Saving PIN...' : 'Update My PIN'}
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

