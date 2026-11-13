import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, LockOpen, ShieldAlert, UserMinus, UserPlus } from 'lucide-react'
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
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  assignTerminalEmployeeServerFn,
  listEligiblePosEmployeesServerFn,
  listTerminalEmployeesServerFn,
  revokeTerminalEmployeeServerFn,
  setEmployeePinServerFn,
  unlockEmployeePinServerFn,
} from '../../api/pos-employees.api'
import type { PosTerminalEmployeeWithPinDto } from '../../services/pos-employee.service'

export interface PosEmployeeAssignmentPanelProps {
  terminalId: string
  terminalCode: string
  terminalName: string
  canManageAssignments?: boolean
  canResetPins?: boolean
  canUnlockPins?: boolean
}

export function PosEmployeeAssignmentPanel({
  terminalId,
  terminalCode,
  terminalName,
  canManageAssignments = true,
  canResetPins = true,
  canUnlockPins = true,
}: PosEmployeeAssignmentPanelProps) {
  const queryClient = useQueryClient()
  const [includeInactive, setIncludeInactive] = useState(false)
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('')
  const [isPrimary, setIsPrimary] = useState(false)
  const [validFrom, setValidFrom] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [notes, setNotes] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const [pinModalTarget, setPinModalTarget] = useState<PosTerminalEmployeeWithPinDto | null>(null)
  const [newPinValue, setNewPinValue] = useState('')

  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ['pos-terminal-employees', terminalId, includeInactive],
    queryFn: () =>
      listTerminalEmployeesServerFn({
        data: { terminalId, includeInactive },
      }),
  })

  const { data: eligibleEmployees = [] } = useQuery({
    queryKey: ['pos-eligible-employees'],
    queryFn: () => listEligiblePosEmployeesServerFn({ data: {} }),
  })

  const activeAssignedIds = useMemo(
    () => new Set(assignments.filter((a) => a.isActive).map((a) => a.employeeId)),
    [assignments]
  )

  const refreshQueries = async () => {
    await queryClient.invalidateQueries({ queryKey: ['pos-terminal-employees', terminalId] })
    await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminal', terminalId] })
  }

  const assignMutation = useMutation({
    mutationFn: () =>
      assignTerminalEmployeeServerFn({
        data: {
          terminalId,
          employeeId: selectedEmployeeId,
          isPrimary,
          validFrom: validFrom ? new Date(validFrom).toISOString() : undefined,
          validUntil: validUntil ? new Date(validUntil).toISOString() : null,
          notes: notes.trim() || null,
        },
      }),
    onSuccess: async () => {
      setErrorMessage(null)
      setSuccessMessage('Employee assigned to terminal.')
      setSelectedEmployeeId('')
      setIsPrimary(false)
      setValidFrom('')
      setValidUntil('')
      setNotes('')
      await refreshQueries()
    },
    onError: (err) => {
      setSuccessMessage(null)
      setErrorMessage(err instanceof Error ? err.message : 'Failed to assign employee.')
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (assignmentId: string) =>
      revokeTerminalEmployeeServerFn({
        data: { assignmentId, reason: 'Revoked from POS Terminal Administration' },
      }),
    onSuccess: async () => {
      setErrorMessage(null)
      setSuccessMessage('Assignment revoked; audit history preserved.')
      await refreshQueries()
    },
    onError: (err) => {
      setSuccessMessage(null)
      setErrorMessage(err instanceof Error ? err.message : 'Failed to revoke assignment.')
    },
  })

  const setPinMutation = useMutation({
    mutationFn: ({ employeeId, pin }: { employeeId: string; pin: string }) =>
      setEmployeePinServerFn({ data: { employeeId, pin } }),
    onSuccess: async () => {
      setErrorMessage(null)
      setSuccessMessage('Operator PIN updated securely.')
      setPinModalTarget(null)
      setNewPinValue('')
      await refreshQueries()
    },
    onError: (err) => {
      setSuccessMessage(null)
      setErrorMessage(err instanceof Error ? err.message : 'Failed to set PIN.')
    },
  })

  const unlockMutation = useMutation({
    mutationFn: (employeeId: string) => unlockEmployeePinServerFn({ data: { employeeId } }),
    onSuccess: async () => {
      setErrorMessage(null)
      setSuccessMessage('Operator PIN unlocked.')
      await refreshQueries()
    },
    onError: (err) => {
      setSuccessMessage(null)
      setErrorMessage(err instanceof Error ? err.message : 'Failed to unlock PIN.')
    },
  })

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {successMessage}
        </div>
      )}

      {canManageAssignments && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="h-4 w-4 text-amber-400" />
              Assign Operator to {terminalCode} ({terminalName})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="assign-emp-select">Eligible Active Employee</Label>
                <select
                  id="assign-emp-select"
                  value={selectedEmployeeId}
                  onChange={(e) => setSelectedEmployeeId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="">Select an employee...</option>
                  {eligibleEmployees.map((emp) => (
                    <option
                      key={emp.employeeId}
                      value={emp.employeeId}
                      disabled={activeAssignedIds.has(emp.employeeId)}
                    >
                      {emp.fullName} ({emp.employeeNumber}) —{' '}
                      {emp.jobTitle || emp.branchName || 'Staff'}
                      {activeAssignedIds.has(emp.employeeId) ? ' [Already Assigned]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assign-valid-from">Valid From (Optional)</Label>
                <Input
                  id="assign-valid-from"
                  type="datetime-local"
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assign-valid-until">Valid Until (Time-Bounded)</Label>
                <Input
                  id="assign-valid-until"
                  type="datetime-local"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-1 items-center gap-4">
                <div className="flex items-center gap-2">
                  <Switch checked={isPrimary} onCheckedChange={setIsPrimary} />
                  <Label className="text-xs">Set as Primary Terminal for Operator</Label>
                </div>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Assignment note (optional)..."
                  className="max-w-sm"
                />
              </div>
              <Button
                type="button"
                onClick={() => assignMutation.mutate()}
                disabled={!selectedEmployeeId || assignMutation.isPending}
              >
                {assignMutation.isPending ? 'Assigning...' : 'Assign Employee'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">
            Terminal Operators ({assignments.length})
          </CardTitle>
          <div className="flex items-center gap-2">
            <Switch checked={includeInactive} onCheckedChange={setIncludeInactive} />
            <Label className="text-xs text-muted-foreground">Show revoked history</Label>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Loading terminal assignments...
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Assignment</TableHead>
                  <TableHead>Validity Window</TableHead>
                  <TableHead>Operator PIN Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      No operators assigned to this terminal yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  assignments.map((row) => {
                    const isLocked =
                      Boolean(row.pinSummary.lockedUntil) &&
                      new Date(row.pinSummary.lockedUntil!).getTime() > Date.now()

                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          <div className="font-semibold text-foreground">
                            {row.employeeName ?? `#${row.employeeId}`}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {row.employeeCode ?? row.employeeId}
                            {row.jobTitle ? ` · ${row.jobTitle}` : ''}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={row.isActive ? 'default' : 'secondary'}>
                              {row.isActive ? 'ACTIVE' : 'REVOKED'}
                            </Badge>
                            {row.isPrimary && (
                              <Badge variant="outline" className="border-amber-500/40 text-amber-300">
                                PRIMARY
                              </Badge>
                            )}
                            {row.employeeStatus !== 'ACTIVE' && (
                              <Badge variant="destructive">{row.employeeStatus}</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-[11px] text-muted-foreground">
                          <div>From: {new Date(row.validFrom).toLocaleString()}</div>
                          <div>
                            Until:{' '}
                            {row.validUntil ? new Date(row.validUntil).toLocaleString() : 'Indefinite'}
                          </div>
                        </TableCell>
                        <TableCell>
                          {row.pinSummary.isConfigured ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                {isLocked ? (
                                  <Badge variant="destructive" className="gap-1">
                                    <ShieldAlert className="h-3 w-3" />
                                    PIN LOCKED
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="border-emerald-500/40 text-emerald-300"
                                  >
                                    Configured ({row.pinSummary.pinLength ?? 4}+ digits)
                                  </Badge>
                                )}
                              </div>
                              {row.pinSummary.failedAttempts > 0 && (
                                <div className="text-[11px] text-amber-300">
                                  Failed attempts: {row.pinSummary.failedAttempts}/5
                                </div>
                              )}
                            </div>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground">
                              Not Configured
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            {canResetPins && row.isActive && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setPinModalTarget(row)
                                  setNewPinValue('')
                                }}
                              >
                                <KeyRound className="mr-1 h-3.5 w-3.5" />
                                {row.pinSummary.isConfigured ? 'Reset PIN' : 'Set PIN'}
                              </Button>
                            )}
                            {canUnlockPins && isLocked && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => unlockMutation.mutate(row.employeeId)}
                                disabled={unlockMutation.isPending}
                              >
                                <LockOpen className="mr-1 h-3.5 w-3.5" />
                                Unlock
                              </Button>
                            )}
                            {canManageAssignments && row.isActive && (
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() => revokeMutation.mutate(row.id)}
                                disabled={revokeMutation.isPending}
                              >
                                <UserMinus className="mr-1 h-3.5 w-3.5" />
                                Revoke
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
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(pinModalTarget)}
        onOpenChange={(open) => {
          if (!open) setPinModalTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {pinModalTarget?.pinSummary.isConfigured ? 'Reset Operator PIN' : 'Set Operator PIN'}
            </DialogTitle>
            <DialogDescription>
              Assign a non-trivial 4–12 digit numeric PIN for{' '}
              {pinModalTarget?.employeeName ?? pinModalTarget?.employeeId}. Sequences like 1234 or
              1111 are blocked.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="admin-set-pin">New Numeric PIN</Label>
            <Input
              id="admin-set-pin"
              type="password"
              inputMode="numeric"
              maxLength={12}
              value={newPinValue}
              onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, '').slice(0, 12))}
              placeholder="e.g. 4829"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPinModalTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!pinModalTarget || newPinValue.length < 4 || setPinMutation.isPending}
              onClick={() => {
                if (pinModalTarget) {
                  setPinMutation.mutate({
                    employeeId: pinModalTarget.employeeId,
                    pin: newPinValue,
                  })
                }
              }}
            >
              {setPinMutation.isPending ? 'Saving...' : 'Save PIN'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
