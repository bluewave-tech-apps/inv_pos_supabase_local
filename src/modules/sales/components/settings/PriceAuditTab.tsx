import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Download, History, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n'
import {
  exportPriceAuditCsvServerFn,
  listPriceAuditLogsServerFn,
} from '@/modules/pricing/api/price-audit.api'
import type { PriceChangeAuditEntryDTO } from '@/modules/pricing/types/advanced-pricing.types'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function PriceAuditTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const { t, i18n } = useTranslation('sales')
  const [eventType, setEventType] = useState<string>('ALL')
  const [salesChannelId, setSalesChannelId] = useState<string>('ALL')
  const [salesOrderId, setSalesOrderId] = useState<string>('')

  const filters = {
    ...(eventType !== 'ALL' ? { eventType: eventType as any } : {}),
    ...(salesChannelId !== 'ALL' ? { salesChannelId } : {}),
    ...(salesOrderId.trim() ? { salesOrderId: salesOrderId.trim() } : {}),
    page: 1,
    pageSize: 50,
  }

  const { data, isLoading } = useQuery<{ items: PriceChangeAuditEntryDTO[]; total: number }>({
    queryKey: ['price-change-audit', 'list', filters],
    queryFn: () => listPriceAuditLogsServerFn({ data: filters }) as Promise<{ items: PriceChangeAuditEntryDTO[]; total: number }>,
  })

  const exportMutation = useMutation({
    mutationFn: () => exportPriceAuditCsvServerFn({ data: filters }),
    onSuccess: (res) => {
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', res.filename)
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      toast.success(t('settings.priceAuditTab.toastExported', { count: res.count }))
    },
    onError: (err: any) =>
      toast.error(err?.message || t('settings.priceAuditTab.toastExportError')),
  })

  const items = data?.items ?? []

  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            {t('settings.priceAuditTab.title', {
              count: formatLocaleNumber(data?.total ?? hub.recentAuditCount, i18n.language) as unknown as number,
            })}
          </CardTitle>
          <CardDescription>
            {t('settings.priceAuditTab.description')}
          </CardDescription>
        </div>

        <PermissionGate permission="sales.pricing.audit.export">
          <Button
            size="sm"
            variant="outline"
            disabled={exportMutation.isPending}
            onClick={() => exportMutation.mutate()}
          >
            {exportMutation.isPending ? (
              <Loader2 className="h-4 w-4 me-1.5 animate-spin" />
            ) : (
              <Download className="h-4 w-4 me-1.5" />
            )}
            {t('settings.priceAuditTab.exportCsvButton')}
          </Button>
        </PermissionGate>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Select value={eventType} onValueChange={setEventType}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder={t('settings.priceAuditTab.allEventsPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('settings.priceAuditTab.allEventTypesOption')}</SelectItem>
              <SelectItem value="MANUAL_PRICE_DECREASE">
                {translateSalesEnum(t, 'priceAuditEventType', 'MANUAL_PRICE_DECREASE')}
              </SelectItem>
              <SelectItem value="MANUAL_PRICE_INCREASE">
                {translateSalesEnum(t, 'priceAuditEventType', 'MANUAL_PRICE_INCREASE')}
              </SelectItem>
              <SelectItem value="DISCOUNT_OVERRIDE">
                {translateSalesEnum(t, 'priceAuditEventType', 'DISCOUNT_OVERRIDE')}
              </SelectItem>
              <SelectItem value="MINIMUM_PRICE_VIOLATION">
                {translateSalesEnum(t, 'priceAuditEventType', 'MINIMUM_PRICE_VIOLATION')}
              </SelectItem>
              <SelectItem value="APPROVAL_REQUESTED">
                {translateSalesEnum(t, 'priceAuditEventType', 'APPROVAL_REQUESTED')}
              </SelectItem>
              <SelectItem value="APPROVAL_GRANTED">
                {translateSalesEnum(t, 'priceAuditEventType', 'APPROVAL_GRANTED')}
              </SelectItem>
              <SelectItem value="APPROVAL_REJECTED">
                {translateSalesEnum(t, 'priceAuditEventType', 'APPROVAL_REJECTED')}
              </SelectItem>
              <SelectItem value="PRICE_RECALCULATION">
                {translateSalesEnum(t, 'priceAuditEventType', 'PRICE_RECALCULATION')}
              </SelectItem>
              <SelectItem value="CUSTOMER_PRICING_APPLIED">
                {translateSalesEnum(t, 'priceAuditEventType', 'CUSTOMER_PRICING_APPLIED')}
              </SelectItem>
              <SelectItem value="PROMOTION_APPLIED">
                {translateSalesEnum(t, 'priceAuditEventType', 'PROMOTION_APPLIED')}
              </SelectItem>
              <SelectItem value="PROMOTION_REMOVED">
                {translateSalesEnum(t, 'priceAuditEventType', 'PROMOTION_REMOVED')}
              </SelectItem>
              <SelectItem value="PRICING_RULE_CHANGED">
                {translateSalesEnum(t, 'priceAuditEventType', 'PRICING_RULE_CHANGED')}
              </SelectItem>
            </SelectContent>
          </Select>

          <Select value={salesChannelId} onValueChange={setSalesChannelId}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder={t('settings.priceAuditTab.allChannelsPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t('settings.priceAuditTab.allChannelsOption')}</SelectItem>
              {hub.salesChannels.map((ch) => (
                <SelectItem key={ch.id} value={ch.id}>
                  {ch.code} — {ch.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            placeholder={t('settings.priceAuditTab.filterOrderPlaceholder')}
            value={salesOrderId}
            onChange={(e) => setSalesOrderId(e.target.value)}
            className="h-8 text-xs font-mono"
          />
        </div>

        <PermissionGate
          permission="sales.pricing.audit.view"
          fallback={
            <p className="text-xs text-destructive py-4">
              {t('settings.priceAuditTab.noPermission')}
            </p>
          }
        >
          {isLoading ? (
            <div className="text-xs text-muted-foreground py-4">
              {t('settings.priceAuditTab.loading')}
            </div>
          ) : (
            <div className="border rounded-md overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">{t('settings.priceAuditTab.colTimestamp')}</TableHead>
                    <TableHead className="text-xs">{t('settings.priceAuditTab.colEvent')}</TableHead>
                    <TableHead className="text-xs">{t('settings.priceAuditTab.colChannel')}</TableHead>
                    <TableHead className="text-xs">{t('settings.priceAuditTab.colDocument')}</TableHead>
                    <TableHead className="text-xs text-end">{t('settings.priceAuditTab.colRefFinal')}</TableHead>
                    <TableHead className="text-xs">{t('settings.priceAuditTab.colActorApprover')}</TableHead>
                    <TableHead className="text-xs">{t('settings.priceAuditTab.colReason')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-xs text-muted-foreground h-20">
                        {t('settings.priceAuditTab.empty')}
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="text-[11px] font-mono whitespace-nowrap">
                          {formatLocaleDateTime(row.createdAt, i18n.language)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {translateSalesEnum(t, 'priceAuditEventType', row.eventType)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{row.salesChannelCode ?? '—'}</TableCell>
                        <TableCell className="text-xs font-mono">
                          {row.salesOrderNumber ||
                            row.salesInvoiceNumber ||
                            t('settings.priceAuditTab.configFallback')}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-end">
                          {row.originalReferencePrice !== null && row.originalReferencePrice !== undefined
                            ? formatLocaleNumber(row.originalReferencePrice, i18n.language, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : '—'}{' '}
                          →{' '}
                          {row.finalPrice ?? row.requestedPrice
                            ? formatLocaleNumber(
                                row.finalPrice ?? row.requestedPrice,
                                i18n.language,
                                { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                              )
                            : '—'}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{row.actorName}</div>
                          {row.approverName && (
                            <div className="text-[11px] text-emerald-600">✓ {row.approverName}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                          {row.overrideReason || '—'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
