import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Delete, KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import { verifyEmployeePinServerFn } from '../../api/pos-employees.api'

export interface PinOperatorOption {
  employeeId: string
  employeeName: string
  employeeCode?: string | null
}

export interface PinSwitchModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  terminalId: string
  terminalLabel?: string
  purpose?: 'CASHIER_SWITCH' | 'SENSITIVE_REAUTH' | 'SUPERVISOR_OVERRIDE'
  operators?: PinOperatorOption[]
  defaultEmployeeId?: string
  title?: string
  description?: string
  onVerified: (result: {
    verified: boolean
    employeeId: string
    employeeName: string
    employeeNumber: string | null
    purpose: string
    verifiedAt: string
  }) => void | Promise<void>
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'BACK']

export function PinSwitchModal({
  open,
  onOpenChange,
  terminalId,
  terminalLabel,
  purpose = 'CASHIER_SWITCH',
  operators = [],
  defaultEmployeeId = '',
  title,
  description,
  onVerified,
}: PinSwitchModalProps) {
  const { t } = useTranslation('pos')
  const [employeeId, setEmployeeId] = useState(
    defaultEmployeeId || operators[0]?.employeeId || ''
  )
  const [pin, setPin] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const effectiveEmployeeId = employeeId || defaultEmployeeId || operators[0]?.employeeId || ''

  const handleKeyPress = (key: string) => {
    setErrorMessage(null)
    if (key === 'CLEAR') {
      setPin('')
      return
    }
    if (key === 'BACK') {
      setPin((prev) => prev.slice(0, -1))
      return
    }
    setPin((prev) => (prev.length < 12 ? `${prev}${key}` : prev))
  }

  const handleVerify = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!effectiveEmployeeId) {
      setErrorMessage(t('adminCore.pinSwitch.employeeRequired'))
      return
    }
    if (!/^\d{4,12}$/.test(pin)) {
      setErrorMessage(t('adminCore.pinSwitch.pinFormatError'))
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      const res = await verifyEmployeePinServerFn({
        data: {
          terminalId,
          employeeId: effectiveEmployeeId,
          pin,
          purpose,
        },
      })
      setPin('')
      await onVerified(res)
      onOpenChange(false)
    } catch (err) {
      setPin('')
      setErrorMessage(err instanceof Error ? err.message : t('adminCore.pinSwitch.verifyFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const isSupervisor = purpose === 'SUPERVISOR_OVERRIDE'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isSupervisor ? (
              <ShieldCheck className="h-5 w-5 text-[var(--status-amber-text)]" aria-hidden="true" />
            ) : (
              <KeyRound className="h-5 w-5 text-[var(--status-amber-text)]" aria-hidden="true" />
            )}
            {title ??
              (isSupervisor
                ? t('adminCore.pinSwitch.supervisorTitle')
                : t('adminCore.pinSwitch.operatorTitle'))}
          </DialogTitle>
          <DialogDescription>
            {description ??
              (terminalLabel
                ? t('adminCore.pinSwitch.descriptionForTerminal', { terminal: terminalLabel })
                : t('adminCore.pinSwitch.descriptionDefault'))}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
          {operators.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="pin-operator-select">{t('adminCore.pinSwitch.operatorLabel')}</Label>
              <select
                id="pin-operator-select"
                value={effectiveEmployeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                {operators.map((op) => (
                  <option key={op.employeeId} value={op.employeeId}>
                    {op.employeeName} {op.employeeCode ? `(${op.employeeCode})` : `#${op.employeeId}`}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="pin-employee-id">{t('adminCore.pinSwitch.employeeIdLabel')}</Label>
              <Input
                id="pin-employee-id"
                value={effectiveEmployeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                placeholder={t('adminCore.pinSwitch.employeeIdPlaceholder')}
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pin-code-input" className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-muted-foreground" />
              {t('adminCore.pinSwitch.pinCodeLabel')}
            </Label>
            <Input
              id="pin-code-input"
              type="password"
              inputMode="numeric"
              maxLength={12}
              value={pin}
              onChange={(e) => {
                setErrorMessage(null)
                setPin(e.target.value.replace(/\D/g, '').slice(0, 12))
              }}
              placeholder="••••"
              className="text-center font-mono text-lg tracking-[0.4em]"
              autoFocus
            />
          </div>

          <div dir="ltr" className="grid grid-cols-3 gap-2">
            {KEYPAD_KEYS.map((key) => (
              <Button
                key={key}
                type="button"
                variant={key === 'CLEAR' || key === 'BACK' ? 'outline' : 'secondary'}
                className="h-11 text-sm font-semibold"
                aria-label={key === 'BACK' ? t('common.actions.back', 'Backspace') : undefined}
                onClick={() => handleKeyPress(key)}
                disabled={isSubmitting}
              >
                {key === 'BACK' ? (
                  <Delete className="h-4 w-4" aria-hidden="true" />
                ) : key === 'CLEAR' ? (
                  t('adminCore.pinSwitch.clearKey')
                ) : (
                  key
                )}
              </Button>
            ))}
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-2 text-xs text-[var(--status-rose-text)]"
            >
              {errorMessage}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              {t('adminCore.pinSwitch.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting || pin.length < 4}>
              {isSubmitting ? t('adminCore.pinSwitch.verifying') : t('adminCore.pinSwitch.verifyPin')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
