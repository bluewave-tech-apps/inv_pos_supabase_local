import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Save } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
  configureTerminalPaymentMethodServerFn,
  getPosSettingsHierarchyOptionsServerFn,
  listTerminalPaymentMethodsServerFn,
} from '../../api/pos-settings.api'
import type { PaymentMethod } from '../../types/pos.types'

const PAYMENT_METHODS: PaymentMethod[] = [
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'MOBILE_WALLET',
  'STORE_CREDIT',
  'GIFT_CARD',
  'OTHER',
]

export const PosPaymentMethodsPanel: React.FC = () => {
  const { t } = useTranslation('pos')
  const qc = useQueryClient()
  const [selectedTerminalId, setSelectedTerminalId] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('CARD')
  const [isEnabled, setIsEnabled] = useState(true)
  const [allowRefund, setAllowRefund] = useState(true)
  const [requiresReference, setRequiresReference] = useState(false)
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [gatewayProvider, setGatewayProvider] = useState('')
  const [displayOrder, setDisplayOrder] = useState('1')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const { data: hierarchy } = useQuery({
    queryKey: ['pos-settings-hierarchy'],
    queryFn: () => getPosSettingsHierarchyOptionsServerFn(),
  })

  const effectiveTerminalId = selectedTerminalId || hierarchy?.terminals[0]?.id || ''

  const { data: configuredMethods = [] } = useQuery({
    queryKey: ['pos-payment-methods', effectiveTerminalId],
    enabled: Boolean(effectiveTerminalId),
    queryFn: () => listTerminalPaymentMethodsServerFn({ data: { terminalId: effectiveTerminalId } }),
  })

  const saveMutation = useMutation({
    mutationFn: () =>
      configureTerminalPaymentMethodServerFn({
        data: {
          posTerminalId: effectiveTerminalId,
          paymentMethod: method,
          isEnabled,
          allowRefund,
          requiresReference,
          minAmount: minAmount.trim() || null,
          maxAmount: maxAmount.trim() || null,
          gatewayProvider: gatewayProvider.trim() || null,
          displayOrder: Number(displayOrder || 0),
        },
      }),
    onSuccess: (res) => {
      setErrorMsg(null)
      setSavedNotice(t('adminExt.paymentMethods.savedNotice', { method: t(`adminExt.paymentMethodNames.${res.paymentMethod}`, { defaultValue: res.paymentMethod }) }))
      qc.invalidateQueries({ queryKey: ['pos-payment-methods', effectiveTerminalId] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : t('adminExt.paymentMethods.saveFailed')),
  })

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {savedNotice}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CreditCard className="h-4 w-4 text-primary" />
            {t('adminExt.paymentMethods.title')}
          </CardTitle>
          <CardDescription>
            {t('adminExt.paymentMethods.description')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label>{t('adminExt.paymentMethods.targetTerminal')}</Label>
              <Select value={effectiveTerminalId} onValueChange={setSelectedTerminalId}>
                <SelectTrigger>
                  <SelectValue placeholder={t('adminExt.paymentMethods.selectTerminal')} />
                </SelectTrigger>
                <SelectContent>
                  {(hierarchy?.terminals ?? []).map((term) => (
                    <SelectItem key={term.id} value={term.id}>
                      {term.code} - {term.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminExt.paymentMethods.paymentMethod')}</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((pm) => (
                    <SelectItem key={pm} value={pm}>
                      {t(`adminExt.paymentMethodNames.${pm}`, { defaultValue: pm })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminExt.paymentMethods.gatewayProvider')}</Label>
              <Input
                placeholder={t('adminExt.paymentMethods.gatewayPlaceholder')}
                value={gatewayProvider}
                onChange={(e) => setGatewayProvider(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminExt.paymentMethods.minAmount')}</Label>
              <Input
                type="number"
                step="0.01"
                placeholder={t('adminExt.paymentMethods.minPlaceholder')}
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminExt.paymentMethods.maxAmount')}</Label>
              <Input
                type="number"
                step="0.01"
                placeholder={t('adminExt.paymentMethods.maxPlaceholder')}
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('adminExt.paymentMethods.displayOrder')}</Label>
              <Input
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
            <div className="flex flex-wrap items-center gap-6">
              <label className="flex items-center gap-2 text-xs font-medium">
                <Switch checked={isEnabled} onCheckedChange={setIsEnabled} />
                {t('adminExt.paymentMethods.enabledForCheckout')}
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Switch checked={allowRefund} onCheckedChange={setAllowRefund} />
                {t('adminExt.paymentMethods.allowRefunds')}
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Switch checked={requiresReference} onCheckedChange={setRequiresReference} />
                {t('adminExt.paymentMethods.requireAuthRef')}
              </label>
            </div>

            <Button
              disabled={!effectiveTerminalId || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <Save className="me-1.5 h-4 w-4" />
              {t('adminExt.paymentMethods.saveRule')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t('adminExt.paymentMethods.activeMatrixTitle', { count: configuredMethods.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('adminExt.paymentMethods.colMethod')}</TableHead>
                <TableHead>{t('adminExt.paymentMethods.colEnabled')}</TableHead>
                <TableHead>{t('adminExt.paymentMethods.colRefunds')}</TableHead>
                <TableHead>{t('adminExt.paymentMethods.colReference')}</TableHead>
                <TableHead>{t('adminExt.paymentMethods.colMinMax')}</TableHead>
                <TableHead>{t('adminExt.paymentMethods.colProvider')}</TableHead>
                <TableHead className="text-end">{t('adminExt.paymentMethods.colOrder')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {configuredMethods.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    {t('adminExt.paymentMethods.emptyMatrix')}
                  </TableCell>
                </TableRow>
              ) : (
                configuredMethods.map((m) => (
                  <TableRow
                    key={m.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => {
                      setMethod(m.paymentMethod)
                      setIsEnabled(m.isEnabled)
                      setAllowRefund(m.allowRefund)
                      setRequiresReference(m.requiresReference)
                      setMinAmount(m.minAmount !== null && m.minAmount !== undefined ? String(m.minAmount) : '')
                      setMaxAmount(m.maxAmount !== null && m.maxAmount !== undefined ? String(m.maxAmount) : '')
                      setGatewayProvider(m.gatewayProvider ?? '')
                      setDisplayOrder(String(m.displayOrder))
                    }}
                  >
                    <TableCell className="font-mono font-semibold">
                      {t(`adminExt.paymentMethodNames.${m.paymentMethod}`, { defaultValue: m.paymentMethod })}
                    </TableCell>
                    <TableCell>
                      <Badge variant={m.isEnabled ? 'default' : 'secondary'}>
                        {m.isEnabled ? t('adminExt.paymentMethods.enabledBadge') : t('adminExt.paymentMethods.disabledBadge')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {m.allowRefund ? t('adminExt.paymentMethods.allowed') : t('adminExt.paymentMethods.blocked')}
                    </TableCell>
                    <TableCell className="text-xs">
                      {m.requiresReference ? t('adminExt.paymentMethods.mandatory') : t('adminExt.paymentMethods.optional')}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {m.minAmount ?? '-'} / {m.maxAmount ?? '-'}
                    </TableCell>
                    <TableCell className="text-xs">{m.gatewayProvider ?? '-'}</TableCell>
                    <TableCell className="text-end font-mono text-xs">{m.displayOrder}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
