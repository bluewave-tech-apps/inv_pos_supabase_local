import React, { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Calculator, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { closeRegisterSessionServerFn } from '../api/pos-registers.api'
import type { PosRegisterSessionDto } from '../types/pos.types'

const COMMON_DENOMINATIONS = ['100', '50', '20', '10', '5', '1', '0.25', '0.10', '0.05']

export interface CloseRegisterFormProps {
  session: PosRegisterSessionDto
  allowViewExpectedCash?: boolean
  onClosed?: (closedSession: PosRegisterSessionDto) => void
}

export function CloseRegisterForm({
  session,
  allowViewExpectedCash = false,
  onClosed,
}: CloseRegisterFormProps) {
  const { t } = useTranslation('pos')
  const queryClient = useQueryClient()
  const [useDenominations, setUseDenominations] = useState(false)
  const [actualCash, setActualCash] = useState('')
  const [denoms, setDenoms] = useState<Record<string, number>>({})
  const [closingNotes, setClosingNotes] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const denominationTotal = useMemo(() => {
    let sum = 0
    for (const [k, qty] of Object.entries(denoms)) {
      sum += Number(k) * (qty || 0)
    }
    return sum.toFixed(2)
  }, [denoms])

  const computedActualCash = useDenominations ? denominationTotal : actualCash

  const closeMutation = useMutation({
    mutationFn: () =>
      closeRegisterSessionServerFn({
        data: {
          registerSessionId: session.id,
          actualCash: computedActualCash || '0',
          closingNotes: closingNotes.trim() || null,
          ...(useDenominations ? { denominations: denoms } : {}),
        },
      }),
    onSuccess: async (closed) => {
      setErrorMessage(null)
      await queryClient.invalidateQueries({ queryKey: ['pos-cash-registers'] })
      await queryClient.invalidateQueries({ queryKey: ['pos-register-sessions'] })
      onClosed?.(closed)
    },
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : t('registerOps.closeRegister.closeFailed')),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Lock className="h-4 w-4 text-amber-400" />
          {t('registerOps.closeRegister.title', {
            sessionId: session.id,
            register: session.registerCode ?? session.cashRegisterId,
          })}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMessage && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {errorMessage}
          </div>
        )}

        {allowViewExpectedCash ? (
          <div className="grid grid-cols-3 gap-3 rounded-md border border-border bg-muted/20 p-3 text-xs">
            <div>
              <div className="text-muted-foreground">{t('registerOps.closeRegister.openingFloat')}</div>
              <div className="font-mono font-semibold">{session.openingBalance.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-muted-foreground">{t('registerOps.closeRegister.cashSalesIn')}</div>
              <div className="font-mono font-semibold">
                +{(session.cashSalesTotal + session.cashInTotal).toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">{t('registerOps.closeRegister.expectedCash')}</div>
              <div className="font-mono font-semibold text-amber-300">
                {session.expectedCash.toFixed(2)}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {t('registerOps.closeRegister.blindCountNotice')}
          </div>
        )}

        <div className="flex items-center justify-between rounded-md border border-border p-3">
          <div className="flex items-center gap-2 text-xs font-medium">
            <Calculator className="h-4 w-4 text-muted-foreground" />
            {t('registerOps.closeRegister.countByDenominations')}
          </div>
          <Switch checked={useDenominations} onCheckedChange={setUseDenominations} />
        </div>

        {useDenominations ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {COMMON_DENOMINATIONS.map((face) => (
                <div key={face} className="space-y-1">
                  <Label className="text-[11px] font-mono">${face}</Label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={denoms[face] ?? ''}
                    onChange={(e) =>
                      setDenoms((prev) => ({
                        ...prev,
                        [face]: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                      }))
                    }
                    placeholder="0"
                  />
                </div>
              ))}
            </div>
            <div className="text-end text-sm font-semibold">
              {t('registerOps.closeRegister.countedTotal')}{' '}
              <span className="font-mono text-amber-300">{denominationTotal}</span>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="actual-cash-input">{t('registerOps.closeRegister.actualCashLabel')}</Label>
            <Input
              id="actual-cash-input"
              type="number"
              min="0"
              step="0.01"
              value={actualCash}
              onChange={(e) => setActualCash(e.target.value)}
              placeholder="0.00"
              required
            />
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="close-reg-notes">{t('registerOps.closeRegister.closingNotesLabel')}</Label>
          <Textarea
            id="close-reg-notes"
            value={closingNotes}
            onChange={(e) => setClosingNotes(e.target.value)}
            placeholder={t('registerOps.closeRegister.closingNotesPlaceholder')}
            rows={2}
          />
        </div>

        <Button
          type="button"
          className="w-full"
          disabled={closeMutation.isPending || (!useDenominations && actualCash.trim() === '')}
          onClick={() => closeMutation.mutate()}
        >
          {closeMutation.isPending
            ? t('registerOps.closeRegister.closingButton')
            : t('registerOps.closeRegister.closeButton')}
        </Button>
      </CardContent>
    </Card>
  )
}

