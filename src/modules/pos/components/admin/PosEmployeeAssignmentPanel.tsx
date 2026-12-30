import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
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
  const { t, i18n } = useTranslation('pos')
  const isAr = i18n.language.startsWith('ar')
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
      setSuccessMessage(t('adminCore.employees.assignedSuccess'))
      setSelectedEmployeeId('')
      setIsPrimary(false)
      setValidFrom('')
      setValidUntil('')
      setNotes('')
      await refreshQueries()
    },
    onError: (err) => {
      setSuccessMessage(null)
      setErrorMessage(err instanceof Error ? err.message : t('adminCore.employees.assignFailed'))
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (assignmentId: string) =>
      revokeTerminalEmployeeServerFn({
        data: { assignmentId, reason: t('adminCore.employees.revokedReason') },
      }),
    onSuccess: async () => {
      setErrorMessage(null)
      setSuccessMessage(t('adminCore.employees.revokedSuccess'))
      await refreshQueries()
    },
    onError: (err) => {
      setSuccessMessage(null)
      setErrorMessage(err instanceof Error ? err.message : t('adminCore.employees.revokeFailed'))
    },
  })

  const setPinMutation = useMutation({
    mutationFn: ({ employeeId, pin }: { employeeId: string; pin: string }) =>
      setEmployeePinServerFn({ data: { employeeId, pin } }),
    onSuccess: async () => {
      setErrorMessage(null)
      setSuccessMessage(t('adminCore.employees.pinUpdatedSuccess'))
      setPinModalTarget(null)
      setNewPinValue('')
      await refreshQueries()
    },
    onError: (err) => {
      setSuccessMessage(null)
      setErrorMessage(err instanceof Error ? err.message : t('adminCore.employees.setPinFailed'))
    },
  })

  const unlockMutation = useMutation({
    mutationFn: (employeeId: string) => unlockEmployeePinServerFn({ data: { employeeId } }),
    onSuccess: async () => {
      setErrorMessage(null)
      setSuccessMessage(t('adminCore.employees.pinUnlockedSuccess'))
      await refreshQueries()
    },
    onError: (err) => {
      setSuccessMessage(null)
      setErrorMessage(err instanceof Error ? err.message : t('adminCore.employees.unlockPinFailed'))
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
              {t('adminCore.employees.assignHeading', { code: terminalCode, name: terminalName })}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="assign-emp-select">{t('adminCore.employees.eligibleEmployeeLabel')}</Label>
                <select
                  id="assign-emp-select"
                  value={selectedEmployeeId}
                  onChange={(e) => setSelectedEmployeeId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="">{t('adminCore.employees.selectEmployeePlaceholder')}</option>
                  {eligibleEmployees.map((emp) => (
                    <option
                      key={emp.employeeId}
                      value={emp.employeeId}
                      disabled={activeAssignedIds.has(emp.employeeId)}
                    >
                      {emp.fullName} ({emp.employeeNumber}) —{' '}
                      {emp.jobTitle || emp.branchName || t('adminCore.employees.staffFallback')}
                      {activeAssignedIds.has(emp.employeeId)
                        ? ` ${t('adminCore.employees.alreadyAssignedSuffix')}`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assign-valid-from">{t('adminCore.employees.validFromLabel')}</Label>
                <Input
                  id="assign-valid-from"
                  type="datetime-local"
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assign-valid-until">{t('adminCore.employees.validUntilLabel')}</Label>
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
                  <Label className="text-xs">{t('adminCore.employees.primaryToggleLabel')}</Label>
                </div>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('adminCore.employees.notePlaceholder')}
                  className="max-w-sm"
                />
              </div>
              <Button
                type="button"
                onClick={() => assignMutation.mutate()}
                disabled={!selectedEmployeeId || assignMutation.isPending}
              >
                {assignMutation.isPending
                  ? t('adminCore.employees.assigning')
                  : t('adminCore.employees.assignButton')}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">
            {t('adminCore.employees.operatorsCount', { count: assignments.length })}
          </CardTitle>
          <div className="flex items-center gap-2">
            <Switch checked={includeInactive} onCheckedChange={setIncludeInactive} />
            <Label className="text-xs text-muted-foreground">
              {t('adminCore.employees.showRevokedHistory')}
            </Label>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {t('adminCore.employees.loading')}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('adminCore.employees.colEmployee')}</TableHead>
                  <TableHead>{t('adminCore.employees.colAssignment')}</TableHead>
                  <TableHead>{t('adminCore.employees.colValidityWindow')}</TableHead>
                  <TableHead>{t('adminCore.employees.colPinStatus')}</TableHead>
                  <TableHead className="text-end">{t('adminCore.employees.colActions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      {t('adminCore.employees.empty')}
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
                              {row.isActive
                                ? t('adminCore.employees.activeBadge')
                                : t('adminCore.employees.revokedBadge')}
                            </Badge>
                            {row.isPrimary && (
                              <Badge variant="outline" className="border-amber-500/40 text-amber-300">
                                {t('adminCore.employees.primaryBadge')}
                              </Badge>
                            )}
                            {row.employeeStatus !== 'ACTIVE' && (
                              <Badge variant="destructive">{row.employeeStatus}</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-[11px] text-muted-foreground">
                          <div>
                            {t('adminCore.employees.fromLabel')}{' '}
                            {new Date(row.validFrom).toLocaleString(isAr ? 'ar-EG' : 'en-US')}
                          </div>
                          <div>
                            {t('adminCore.employees.untilLabel')}{' '}
                            {row.validUntil
                              ? new Date(row.validUntil).toLocaleString(isAr ? 'ar-EG' : 'en-US')
                              : t('adminCore.employees.indefinite')}
                          </div>
                        </TableCell>
                        <TableCell>
                          {row.pinSummary.isConfigured ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                {isLocked ? (
                                  <Badge variant="destructive" className="gap-1">
                                    <ShieldAlert className="h-3 w-3" />
                                    {t('adminCore.employees.pinLockedBadge')}
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="border-emerald-500/40 text-emerald-300"
                                  >
                                    {t('adminCore.employees.pinConfigured', {
                                      digits: row.pinSummary.pinLength ?? 4,
                                    })}
                                  </Badge>
                                )}
                              </div>
                              {row.pinSummary.failedAttempts > 0 && (
                                <div className="text-[11px] text-amber-300">
                                  {t('adminCore.employees.failedAttempts', {
                                    count: row.pinSummary.failedAttempts,
                                  })}
                                </div>
                              )}
                            </div>
                          ) : (
                            <Badge variant="outline" className="text-muted-foreground">
                              {t('adminCore.employees.notConfigured')}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-end">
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
                                <KeyRound className="me-1 h-3.5 w-3.5" />
                                {row.pinSummary.isConfigured
                                  ? t('adminCore.employees.resetPin')
                                  : t('adminCore.employees.setPin')}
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
                                <LockOpen className="me-1 h-3.5 w-3.5" />
                                {t('adminCore.employees.unlock')}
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
                                <UserMinus className="me-1 h-3.5 w-3.5" />
                                {t('adminCore.employees.revoke')}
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
              {pinModalTarget?.pinSummary.isConfigured
                ? t('adminCore.employees.modalResetPinTitle')
                : t('adminCore.employees.modalSetPinTitle')}
            </DialogTitle>
            <DialogDescription>
              {t('adminCore.employees.modalPinDesc', {
                name: pinModalTarget?.employeeName ?? pinModalTarget?.employeeId ?? '',
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="admin-set-pin">{t('adminCore.employees.newNumericPinLabel')}</Label>
            <Input
              id="admin-set-pin"
              type="password"
              inputMode="numeric"
              maxLength={12}
              value={newPinValue}
              onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, '').slice(0, 12))}
              placeholder={t('adminCore.employees.pinPlaceholder')}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPinModalTarget(null)}>
              {t('adminCore.employees.cancel')}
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
              {setPinMutation.isPending
                ? t('adminCore.employees.saving')
                : t('adminCore.employees.savePin')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
