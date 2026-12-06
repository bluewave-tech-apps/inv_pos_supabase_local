import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { DollarSign, Vault } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { openRegisterSessionServerFn } from '../api/pos-registers.api'
import type { CashRegisterRowDto } from './admin/CashRegisterTable'
import type { PosRegisterSessionDto } from '../types/pos.types'

export interface OpenRegisterFormProps {
  registers: CashRegisterRowDto[]
  defaultTerminalId?: string | null
  onOpened?: (session: PosRegisterSessionDto) => void
}

export function OpenRegisterForm({
  registers,
  defaultTerminalId,
  onOpened,
}: OpenRegisterFormProps) {
  const { t } = useTranslation('pos')
  const queryClient = useQueryClient()
  const availableRegisters = registers.filter((r) => r.isActive && r.status === 'ACTIVE' && !r.activeSession)

  const [cashRegisterId, setCashRegisterId] = useState(availableRegisters[0]?.id ?? '')
  const [openingBalance, setOpeningBalance] = useState('100.00')
  const [notes, setNotes] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const effectiveRegisterId = cashRegisterId || availableRegisters[0]?.id || ''

  const openMutation = useMutation({
    mutationFn: () =>
      openRegisterSessionServerFn({
        data: {
          cashRegisterId: effectiveRegisterId,
          posTerminalId: defaultTerminalId ?? null,
          openingBalance,
          notes: notes.trim() || null,
        },
      }),
    onSuccess: async (session) => {
      setErrorMessage(null)
      await queryClient.invalidateQueries({ queryKey: ['pos-cash-registers'] })
      await queryClient.invalidateQueries({ queryKey: ['pos-register-sessions'] })
      onOpened?.(session)
    },
    onError: (err) => setErrorMessage(err instanceof Error ? err.message : t('registerOps.openRegister.openFailed')),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Vault className="h-4 w-4 text-amber-400" />
          {t('registerOps.openRegister.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMessage && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {errorMessage}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="open-reg-select">{t('registerOps.openRegister.availableLabel')}</Label>
          <select
            id="open-reg-select"
            value={effectiveRegisterId}
            onChange={(e) => setCashRegisterId(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
          >
            {availableRegisters.length === 0 ? (
              <option value="">{t('registerOps.openRegister.noneAvailable')}</option>
            ) : (
              availableRegisters.map((reg) => (
                <option key={reg.id} value={reg.id}>
                  {reg.registerCode} — {reg.name} ({reg.storeName} · {reg.currencyCode})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="opening-float-input" className="flex items-center gap-1.5">
            <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
            {t('registerOps.openRegister.openingFloatLabel')}
          </Label>
          <Input
            id="opening-float-input"
            type="number"
            min="0"
            step="0.01"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="open-reg-notes">{t('registerOps.openRegister.notesLabel')}</Label>
          <Textarea
            id="open-reg-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('registerOps.openRegister.notesPlaceholder')}
            rows={2}
          />
        </div>

        <Button
          type="button"
          className="w-full"
          disabled={!effectiveRegisterId || openMutation.isPending}
          onClick={() => openMutation.mutate()}
        >
          {openMutation.isPending
            ? t('registerOps.openRegister.openingButton')
            : t('registerOps.openRegister.openButton')}
        </Button>
      </CardContent>
    </Card>
  )
}

