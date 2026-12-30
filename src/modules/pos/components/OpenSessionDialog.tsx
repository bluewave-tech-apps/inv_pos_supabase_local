/**
 * Open POS Drawer Session Dialog
 * Feature: 010-transactions-management (US3: T032)
 */

import { useQuery } from '@tanstack/react-query'
import Decimal from 'decimal.js'
import { AlertCircle, AlertTriangle, Banknote, Info, Loader2, Play, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { getPreviousClosedPOSSessionServerFn } from '../api/pos-sessions.api'
import {
  evaluateOpeningFloatOverride,
  MIN_OVERRIDE_REASON_LENGTH,
  type PreviousClosedSessionCarryover,
} from '../utils/pos-opening-float'

interface OpenSessionDialogProps {
  isOpen: boolean
  terminals: Array<{
    id: string
    code: string
    name: string
    defaultCurrencySymbol?: string | null
  }>
  isSubmitting: boolean
  onClose: () => void
  onConfirmOpen: (payload: {
    posTerminalId: string
    openingFloat: string
    notes?: string
    confirmFloatOverride?: boolean
  }) => Promise<void>
  defaultTerminalId?: string | null
  lockTerminalSelection?: boolean
  currencySymbol?: string
  errorMessage?: string | null
}

export function OpenSessionDialog({
  isOpen,
  terminals,
  isSubmitting,
  onClose,
  onConfirmOpen,
  defaultTerminalId,
  lockTerminalSelection = false,
  currencySymbol = '$',
  errorMessage = null,
}: OpenSessionDialogProps) {
  const { t } = useTranslation('pos')
  const [terminalId, setTerminalId] = useState(defaultTerminalId || terminals[0]?.id || '')
  const [openingFloat, setOpeningFloat] = useState('0.00')
  const [notes, setNotes] = useState('')
  const [overrideAcknowledged, setOverrideAcknowledged] = useState(false)

  const openCycleRef = useRef(0)
  const hydratedKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    openCycleRef.current += 1
    hydratedKeyRef.current = null
    const preferred = defaultTerminalId || terminals[0]?.id || ''
    if (preferred) {
      setTerminalId(preferred)
    }
    setOpeningFloat('0.00')
    setNotes('')
    setOverrideAcknowledged(false)
  }, [isOpen, defaultTerminalId, terminals])

  const {
    data: previousClosed = null,
    isFetching: isFetchingPrevious,
    isError: isPreviousError,
    refetch: refetchPreviousClosed,
  } = useQuery<PreviousClosedSessionCarryover | null>({
    queryKey: ['pos-previous-closed-session', terminalId],
    queryFn: () => getPreviousClosedPOSSessionServerFn({ data: { terminalId } }),
    enabled: isOpen && Boolean(terminalId),
    staleTime: 0,
  })

  useEffect(() => {
    if (!isOpen || !terminalId || isFetchingPrevious || isPreviousError) {
      return
    }
    const hydrationKey = `${openCycleRef.current}:${terminalId}`
    if (hydratedKeyRef.current !== hydrationKey) {
      hydratedKeyRef.current = hydrationKey
      const carried = previousClosed
        ? new Decimal(previousClosed.carriedOverAmount).toFixed(2)
        : '0.00'
      setOpeningFloat(carried)
      setOverrideAcknowledged(false)
    }
  }, [isOpen, terminalId, isFetchingPrevious, isPreviousError, previousClosed])

  const effectivePrevious = isPreviousError ? null : previousClosed

  const evaluation = useMemo(
    () =>
      evaluateOpeningFloatOverride({
        openingFloatInput: openingFloat,
        previousClosed: effectivePrevious,
        notes,
        overrideAcknowledged,
      }),
    [openingFloat, effectivePrevious, notes, overrideAcknowledged],
  )

  useEffect(() => {
    if (!evaluation.isOverridden && overrideAcknowledged) {
      setOverrideAcknowledged(false)
    }
  }, [evaluation.isOverridden, overrideAcknowledged])

  const selectedTerminal = terminals.find((term) => term.id === terminalId)
  const effectiveCurrency =
    (selectedTerminal?.defaultCurrencySymbol || currencySymbol || '$').trim() || '$'

  const handleTerminalChange = (nextTerminalId: string) => {
    setTerminalId(nextTerminalId)
    setOverrideAcknowledged(false)
  }

  const handleResetToPrevious = () => {
    setOpeningFloat(evaluation.carriedOverDisplay)
    setOverrideAcknowledged(false)
  }

  const differenceSign = evaluation.varianceDirection === 'over' ? '+' : '-'
  const differenceBadge =
    evaluation.varianceDirection === 'over'
      ? t('registerOps.openSession.differenceSurplus')
      : t('registerOps.openSession.differenceShortage')

  return (
    <Dialog open={isOpen} onOpenChange={(nextOpen) => { if (!nextOpen && !isSubmitting) onClose() }}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md max-h-[90dvh] overflow-y-auto p-5">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle id="open-pos-session-title" className="text-base flex items-center gap-2">
            <Banknote className="w-5 h-5 text-primary-text" aria-hidden="true" />
            <span>{t('registerOps.openSession.title')}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t('registerOps.openSession.terminalLabel')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {errorMessage && (
            <div
              role="alert"
              className="p-2.5 rounded-md border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)] text-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label htmlFor="open-pos-session-terminal" className="text-xs font-medium block mb-1">
              {t('registerOps.openSession.terminalLabel')}
            </label>
            <select
              id="open-pos-session-terminal"
              value={terminalId}
              disabled={lockTerminalSelection || isSubmitting}
              onChange={(e) => handleTerminalChange(e.target.value)}
              className="w-full h-9 rounded-md border bg-background px-3 text-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <option value="">{t('registerOps.openSession.selectTerminal')}</option>
              {terminals.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.code} — {term.name}
                </option>
              ))}
            </select>
          </div>

          {terminalId && (
            <div>
              {isFetchingPrevious ? (
                <div className="p-2.5 rounded-md border bg-muted/40 text-xs text-muted-foreground flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{t('registerOps.openSession.checkingPrevious')}</span>
                </div>
              ) : isPreviousError ? (
                <Alert variant="warning" className="py-2.5">
                  <AlertTriangle className="w-4 h-4" />
                  <AlertDescription className="flex items-center justify-between gap-2">
                    <span>{t('registerOps.openSession.previousFetchError')}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-[11px] shrink-0"
                      onClick={() => void refetchPreviousClosed()}
                    >
                      {t('registerOps.openSession.retryPrevious')}
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : effectivePrevious ? (
                <div className="p-2.5 rounded-md border bg-muted/40 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      {t('registerOps.openSession.previousClosedSummary', {
                        sessionId: effectivePrevious.previousSessionId,
                        status: t(`opsRoutes.sessions.statusLabels.${effectivePrevious.status}`, {
                          defaultValue: effectivePrevious.status,
                        }),
                      })}
                    </span>
                    <span className="font-mono font-semibold text-foreground">
                      {effectiveCurrency}
                      {evaluation.carriedOverDisplay}
                    </span>
                  </div>
                  {effectivePrevious.closedAt && (
                    <div className="text-[11px] text-muted-foreground">
                      {new Date(effectivePrevious.closedAt).toLocaleString()}
                    </div>
                  )}
                  {effectivePrevious.usedExpectedFallback && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                      {t('registerOps.openSession.previousClosedFallbackNote')}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-2.5 rounded-md border bg-muted/30 text-xs text-muted-foreground flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {t('registerOps.openSession.noPreviousSessionHint', {
                      currency: effectiveCurrency,
                    })}
                  </span>
                </div>
              )}
            </div>
          )}

          <div>
            <label htmlFor="open-pos-session-float" className="text-xs font-medium block mb-1">
              {t('registerOps.openSession.openingFloatLabel', {
                currency: effectiveCurrency,
              })}
            </label>
            <Input
              id="open-pos-session-float"
              type="number"
              min="0"
              step="0.01"
              disabled={isSubmitting || isFetchingPrevious}
              value={openingFloat}
              onChange={(e) => setOpeningFloat(e.target.value)}
              className={`h-9 text-xs font-mono ${
                evaluation.isOverridden ? 'border-amber-500 focus-visible:ring-amber-500' : ''
              }`}
            />
          </div>

          {!isFetchingPrevious && evaluation.isOverridden && effectivePrevious && (
            <Alert variant="warning">
              <AlertTriangle className="w-4 h-4" />
              <AlertTitle>{t('registerOps.openSession.overrideWarningTitle')}</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>{t('registerOps.openSession.overrideWarningDesc')}</p>
                <div className="rounded-md bg-background/60 border border-amber-500/30 p-2 space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-muted-foreground">
                      {t('registerOps.openSession.previousAmountLabel')}
                    </span>
                    <span>
                      {effectiveCurrency}
                      {evaluation.carriedOverDisplay}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-sans text-muted-foreground">
                      {t('registerOps.openSession.enteredAmountLabel')}
                    </span>
                    <span>
                      {effectiveCurrency}
                      {evaluation.enteredDisplay}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 font-semibold border-t border-amber-500/20 pt-1">
                    <span className="font-sans">
                      {t('registerOps.openSession.differenceLabel')}
                    </span>
                    <span>
                      {differenceSign}
                      {effectiveCurrency}
                      {evaluation.absVarianceFormatted} ({differenceBadge})
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={handleResetToPrevious}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <RotateCcw className="w-3.5 h-3.5 me-1" />
                  {t('registerOps.openSession.resetToPrevious')}
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <div>
            <label htmlFor="open-pos-session-notes" className="text-xs font-medium block mb-1">
              {evaluation.isOverridden
                ? t('registerOps.openSession.overrideReasonLabel')
                : t('registerOps.openSession.notesLabel')}
            </label>
            <Input
              id="open-pos-session-notes"
              disabled={isSubmitting}
              placeholder={
                evaluation.isOverridden
                  ? t('registerOps.openSession.overrideReasonPlaceholder')
                  : t('registerOps.openSession.notesPlaceholder')
              }
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`h-9 text-xs ${
                evaluation.isOverridden && !evaluation.isReasonValid
                  ? 'border-amber-500 focus-visible:ring-amber-500'
                  : ''
              }`}
            />
            {evaluation.isOverridden && !evaluation.isReasonValid && (
              <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                {t('registerOps.openSession.overrideReasonRequiredHint', {
                  min: MIN_OVERRIDE_REASON_LENGTH,
                })}
              </p>
            )}
          </div>

          {!isFetchingPrevious && evaluation.isOverridden && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5">
              <Checkbox
                id="confirm-opening-float-override"
                checked={overrideAcknowledged}
                onCheckedChange={(checked) => setOverrideAcknowledged(Boolean(checked))}
                disabled={isSubmitting}
                className="mt-0.5"
              />
              <label
                htmlFor="confirm-opening-float-override"
                className="text-xs leading-snug cursor-pointer select-none"
              >
                {t('registerOps.openSession.overrideConfirmLabel')}
              </label>
            </div>
          )}

          <DialogFooter className="pt-3 border-t border-border">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('registerOps.openSession.cancel')}
            </Button>
            <Button
              disabled={isSubmitting || !terminalId || isFetchingPrevious || !evaluation.canSubmit}
              onClick={() =>
                onConfirmOpen({
                  posTerminalId: terminalId,
                  openingFloat,
                  notes: notes.trim() || undefined,
                  confirmFloatOverride: evaluation.isOverridden ? overrideAcknowledged : undefined,
                })
              }
            >
              <Play className="w-4 h-4 me-1.5" aria-hidden="true" />
              {isSubmitting
                ? t('registerOps.openSession.openingButton')
                : t('registerOps.openSession.openButton')}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
