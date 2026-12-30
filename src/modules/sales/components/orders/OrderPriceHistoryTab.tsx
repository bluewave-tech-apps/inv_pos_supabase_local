/**
 * Order & POS Invoice Price Change History Timeline/Table
 * Feature: 022-sales-pricing-channels (US6: T062)
 */

import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { History, Loader2, ShieldCheck, AlertTriangle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format'
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n'
import { listOrderPriceHistoryServerFn } from '@/modules/pricing/api/price-audit.api'
import type { PriceChangeAuditEntryDTO } from '@/modules/pricing/types/advanced-pricing.types'

interface OrderPriceHistoryTabProps {
  salesOrderId?: string
  salesInvoiceId?: string
  title?: string
}

export function OrderPriceHistoryTab({
  salesOrderId,
  salesInvoiceId,
  title,
}: OrderPriceHistoryTabProps) {
  const { t, i18n } = useTranslation('sales')
  const { data: logs = [], isLoading } = useQuery<PriceChangeAuditEntryDTO[]>({
    queryKey: ['price-change-audit', 'document', salesOrderId ?? null, salesInvoiceId ?? null],
    queryFn: () =>
      listOrderPriceHistoryServerFn({
        data: {
          ...(salesOrderId ? { salesOrderId } : {}),
          ...(salesInvoiceId ? { salesInvoiceId } : {}),
        },
      }),
    enabled: Boolean(salesOrderId || salesInvoiceId),
  })

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          {title ?? t('orders.priceHistory.defaultTitle')}
        </CardTitle>
        <CardDescription className="text-xs">
          {t('orders.priceHistory.description')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
            <Loader2 className="h-4 w-4 animate-spin" /> {t('orders.priceHistory.loading')}
          </div>
        ) : logs.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3">
            {t('orders.priceHistory.empty')}
          </p>
        ) : (
          <div className="border rounded-md overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">{t('orders.priceHistory.colTimestamp')}</TableHead>
                  <TableHead className="text-xs">{t('orders.priceHistory.colEvent')}</TableHead>
                  <TableHead className="text-xs">{t('orders.priceHistory.colProduct')}</TableHead>
                  <TableHead className="text-xs text-end">
                    {t('orders.priceHistory.colRefPrev')}
                  </TableHead>
                  <TableHead className="text-xs text-end">
                    {t('orders.priceHistory.colRequestedFinal')}
                  </TableHead>
                  <TableHead className="text-xs">
                    {t('orders.priceHistory.colActorApprover')}
                  </TableHead>
                  <TableHead className="text-xs">{t('orders.priceHistory.colReason')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((entry) => {
                  const refOrPrev = entry.originalReferencePrice ?? entry.previousPrice
                  const reqOrFinal = entry.finalPrice ?? entry.approvedPrice ?? entry.requestedPrice
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="text-[11px] font-mono whitespace-nowrap">
                        {formatLocaleDateTime(entry.createdAt, i18n.language)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            entry.eventType === 'MINIMUM_PRICE_VIOLATION' ||
                            entry.eventType === 'APPROVAL_REJECTED'
                              ? 'destructive'
                              : entry.eventType === 'APPROVAL_GRANTED'
                                ? 'default'
                                : 'outline'
                          }
                          className="text-[10px] gap-1"
                        >
                          {entry.eventType === 'MINIMUM_PRICE_VIOLATION' && (
                            <AlertTriangle className="h-2.5 w-2.5" />
                          )}
                          {entry.eventType === 'APPROVAL_GRANTED' && (
                            <ShieldCheck className="h-2.5 w-2.5" />
                          )}
                          {translateSalesEnum(t, 'priceAuditEventType', entry.eventType)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {entry.productName ||
                          (entry.productId
                            ? `#${entry.productId}`
                            : t('orders.priceHistory.orderLevel'))}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-end">
                        {refOrPrev !== null && refOrPrev !== undefined
                          ? formatLocaleNumber(refOrPrev, i18n.language, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })
                          : '—'}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-end font-semibold">
                        {reqOrFinal !== null && reqOrFinal !== undefined
                          ? formatLocaleNumber(reqOrFinal, i18n.language, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })
                          : '—'}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{entry.actorName}</div>
                        {entry.approverName && (
                          <div className="text-[11px] text-emerald-600">
                            {t('orders.priceHistory.approvedBy', { name: entry.approverName })}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[220px] truncate">
                        {entry.overrideReason || '—'}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
