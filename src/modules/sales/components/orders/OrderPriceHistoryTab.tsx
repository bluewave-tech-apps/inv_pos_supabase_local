/**
 * Order & POS Invoice Price Change History Timeline/Table
 * Feature: 022-sales-pricing-channels (US6: T062)
 */

import React from 'react'
import { useQuery } from '@tanstack/react-query'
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
  title = 'Immutable Price Change History',
}: OrderPriceHistoryTabProps) {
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
          {title}
        </CardTitle>
        <CardDescription className="text-xs">
          Append-only audit trail of reference prices, overrides, minimum-price checks, and approvals.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading price audit history...
          </div>
        ) : logs.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3">
            No manual price overrides, minimum-price exceptions, or approval events recorded for this document.
          </p>
        ) : (
          <div className="border rounded-md overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Timestamp</TableHead>
                  <TableHead className="text-xs">Event</TableHead>
                  <TableHead className="text-xs">Product</TableHead>
                  <TableHead className="text-xs text-right">Ref / Prev</TableHead>
                  <TableHead className="text-xs text-right">Requested / Final</TableHead>
                  <TableHead className="text-xs">Actor &amp; Approver</TableHead>
                  <TableHead className="text-xs">Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="text-[11px] font-mono whitespace-nowrap">
                      {new Date(entry.createdAt).toLocaleString()}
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
                        {entry.eventType}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">
                      {entry.productName || (entry.productId ? `#${entry.productId}` : 'Order Level')}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right">
                      {entry.originalReferencePrice ?? entry.previousPrice ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs font-mono text-right font-semibold">
                      {entry.finalPrice ?? entry.approvedPrice ?? entry.requestedPrice ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{entry.actorName}</div>
                      {entry.approverName && (
                        <div className="text-[11px] text-emerald-600">
                          Approved by: {entry.approverName}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[220px] truncate">
                      {entry.overrideReason || '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
