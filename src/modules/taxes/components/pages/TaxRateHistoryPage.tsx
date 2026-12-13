import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PermissionGate, ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  createTaxRateServerFn,
  listTaxesServerFn,
  listTaxRatesServerFn,
  updateTaxRateServerFn,
} from '@/modules/taxes/api/tax-management.server'
import { TaxStatusBadge } from '../ui/TaxStatusBadge'
import { TaxEmptyState, TaxErrorState, TaxLoadingState } from '../ui/TaxViewState'

export function TaxRateHistoryPage() {
  const { t } = useTranslation('taxes')
  const queryClient = useQueryClient()
  const [selectedTaxId, setSelectedTaxId] = useState<string>('all')
  const [newTaxId, setNewTaxId] = useState<string>('')
  const [rateValue, setRateValue] = useState('14')
  const [fixedAmount, setFixedAmount] = useState('')
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10))
  const [effectiveTo, setEffectiveTo] = useState('')
  const [notes, setNotes] = useState('')

  const taxesQuery = useQuery({
    queryKey: ['taxes', 'list', 'for-rates'],
    queryFn: () => listTaxesServerFn({ data: {} }),
  })

  const ratesQuery = useQuery({
    queryKey: ['taxes', 'rates', selectedTaxId],
    queryFn: () =>
      listTaxRatesServerFn({
        data: selectedTaxId === 'all' ? undefined : selectedTaxId,
      }),
  })

  const createRateMutation = useMutation({
    mutationFn: () =>
      createTaxRateServerFn({
        data: {
          taxId: newTaxId || taxesQuery.data?.[0]?.id || '',
          rate: rateValue || '0',
          fixedAmount: fixedAmount ? fixedAmount : null,
          effectiveFrom,
          effectiveTo: effectiveTo || null,
          notes: notes || null,
          isActive: true,
        },
      }),
    onSuccess: () => {
      toast.success('Tax rate added')
      setNotes('')
      queryClient.invalidateQueries({ queryKey: ['taxes'] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to create tax rate')
    },
  })

  const toggleMutation = useMutation({
    mutationFn: (params: { rateId: string; isActive: boolean }) =>
      updateTaxRateServerFn({
        data: { rateId: params.rateId, data: { isActive: params.isActive } },
      }),
    onSuccess: () => {
      toast.success('Tax rate updated')
      queryClient.invalidateQueries({ queryKey: ['taxes'] })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update rate')
    },
  })

  return (
    <ScreenGuard screenKey="taxes.rates">
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <CalendarClock className="h-6 w-6 text-primary" />
              {t('pages.ratesTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">
              Non-overlapping effective-dated percentage and fixed tax rate schedules
            </p>
          </div>
          <Select value={selectedTaxId} onValueChange={setSelectedTaxId}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Filter by tax" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Taxes</SelectItem>
              {taxesQuery.data?.map((tax) => (
                <SelectItem key={tax.id} value={tax.id}>
                  {tax.code} — {tax.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <PermissionGate permission="tax_rates.create">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('actions.addRate')}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="md:col-span-2 space-y-1">
                <Label>Tax</Label>
                <Select
                  value={newTaxId || taxesQuery.data?.[0]?.id || ''}
                  onValueChange={setNewTaxId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select tax" />
                  </SelectTrigger>
                  <SelectContent>
                    {taxesQuery.data?.map((tax) => (
                      <SelectItem key={tax.id} value={tax.id}>
                        {tax.code} ({tax.calculationMethod})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>{t('fields.rate')}</Label>
                <Input value={rateValue} onChange={(e) => setRateValue(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>{t('fields.fixedAmount')}</Label>
                <Input
                  value={fixedAmount}
                  onChange={(e) => setFixedAmount(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="space-y-1">
                <Label>{t('fields.effectiveFrom')}</Label>
                <Input
                  type="date"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>{t('fields.effectiveTo')}</Label>
                <Input
                  type="date"
                  value={effectiveTo}
                  onChange={(e) => setEffectiveTo(e.target.value)}
                />
              </div>
              <div className="md:col-span-5 space-y-1">
                <Label>Notes</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Statutory reference or change notes"
                />
              </div>
              <Button
                disabled={createRateMutation.isPending || !(newTaxId || taxesQuery.data?.[0]?.id)}
                onClick={() => createRateMutation.mutate()}
              >
                <Plus className="h-4 w-4 mr-1" />
                {t('actions.addRate')}
              </Button>
            </CardContent>
          </Card>
        </PermissionGate>

        <Card>
          <CardContent className="pt-6">
            {ratesQuery.isLoading ? (
              <TaxLoadingState />
            ) : ratesQuery.isError ? (
              <TaxErrorState
                message={ratesQuery.error instanceof Error ? ratesQuery.error.message : 'Failed to load rates'}
                onRetry={() => ratesQuery.refetch()}
              />
            ) : (ratesQuery.data?.length ?? 0) === 0 ? (
              <TaxEmptyState title={t('empty.rates')} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tax</TableHead>
                    <TableHead>{t('fields.method')}</TableHead>
                    <TableHead>{t('fields.rate')}</TableHead>
                    <TableHead>{t('fields.fixedAmount')}</TableHead>
                    <TableHead>{t('fields.effectiveFrom')}</TableHead>
                    <TableHead>{t('fields.effectiveTo')}</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ratesQuery.data?.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">
                        {r.taxCode} — {r.taxName}
                      </TableCell>
                      <TableCell>{r.calculationMethod}</TableCell>
                      <TableCell className="font-mono">{Number(r.rate).toFixed(4)}%</TableCell>
                      <TableCell className="font-mono">
                        {r.fixedAmount ? Number(r.fixedAmount).toFixed(4) : '—'}
                      </TableCell>
                      <TableCell>{r.effectiveFrom}</TableCell>
                      <TableCell>{r.effectiveTo ?? 'Open'}</TableCell>
                      <TableCell>
                        <TaxStatusBadge isActive={r.isActive} />
                      </TableCell>
                      <TableCell className="text-right">
                        <PermissionGate permission="tax_rates.update">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={toggleMutation.isPending}
                            onClick={() =>
                              toggleMutation.mutate({ rateId: r.id, isActive: !r.isActive })
                            }
                          >
                            {r.isActive ? t('actions.deactivate') : 'Activate'}
                          </Button>
                        </PermissionGate>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </ScreenGuard>
  )
}
