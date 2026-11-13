import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Save } from 'lucide-react'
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
      setSavedNotice(`Saved ${res.paymentMethod} configuration for terminal.`)
      qc.invalidateQueries({ queryKey: ['pos-payment-methods', effectiveTerminalId] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Save failed.'),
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
            Configure Terminal Payment Method & Limits
          </CardTitle>
          <CardDescription>
            Control accepted payment methods, refund permissions, reference enforcement, and min/max tender thresholds per terminal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Target POS Terminal</Label>
              <Select value={effectiveTerminalId} onValueChange={setSelectedTerminalId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select terminal" />
                </SelectTrigger>
                <SelectContent>
                  {(hierarchy?.terminals ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.code} - {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((pm) => (
                    <SelectItem key={pm} value={pm}>
                      {pm}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Gateway Provider (Optional)</Label>
              <Input
                placeholder="stripe / paymob / reference"
                value={gatewayProvider}
                onChange={(e) => setGatewayProvider(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Minimum Tender Amount</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="No minimum"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Maximum Tender Amount</Label>
              <Input
                type="number"
                step="0.01"
                placeholder="No maximum"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Display Order</Label>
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
                Enabled for Checkout
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Switch checked={allowRefund} onCheckedChange={setAllowRefund} />
                Allow Refunds
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Switch checked={requiresReference} onCheckedChange={setRequiresReference} />
                Require Auth Reference
              </label>
            </div>

            <Button
              disabled={!effectiveTerminalId || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <Save className="mr-1.5 h-4 w-4" />
              Save Payment Method Rule
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Active Method Matrix ({configuredMethods.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Method</TableHead>
                <TableHead>Enabled</TableHead>
                <TableHead>Refunds</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Min / Max</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead className="text-right">Order</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {configuredMethods.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    No explicit payment overrides configured; terminal uses system defaults.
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
                    <TableCell className="font-mono font-semibold">{m.paymentMethod}</TableCell>
                    <TableCell>
                      <Badge variant={m.isEnabled ? 'default' : 'secondary'}>
                        {m.isEnabled ? 'ENABLED' : 'DISABLED'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{m.allowRefund ? 'Allowed' : 'Blocked'}</TableCell>
                    <TableCell className="text-xs">
                      {m.requiresReference ? 'Mandatory' : 'Optional'}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {m.minAmount ?? '-'} / {m.maxAmount ?? '-'}
                    </TableCell>
                    <TableCell className="text-xs">{m.gatewayProvider ?? '-'}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{m.displayOrder}</TableCell>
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
