import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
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
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  exportPriceAuditCsvServerFn,
  listPriceAuditLogsServerFn,
} from '@/modules/pricing/api/price-audit.api'
import type { PriceChangeAuditEntryDTO } from '@/modules/pricing/types/advanced-pricing.types'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function PriceAuditTab({ hub }: { hub: SalesSettingsHubPayload }) {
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
      toast.success(`Exported ${res.count} audit records.`)
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to export audit logs'),
  })

  const items = data?.items ?? []

  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            Immutable Price Change Audit Logs ({data?.total ?? hub.recentAuditCount})
          </CardTitle>
          <CardDescription>
            Append-only log protected against UPDATE and DELETE at the PostgreSQL trigger level.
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
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Download className="h-4 w-4 mr-1.5" />
            )}
            Export CSV
          </Button>
        </PermissionGate>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Select value={eventType} onValueChange={setEventType}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="All Events" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Event Types</SelectItem>
              <SelectItem value="MANUAL_PRICE_DECREASE">Manual Price Decrease</SelectItem>
              <SelectItem value="MANUAL_PRICE_INCREASE">Manual Price Increase</SelectItem>
              <SelectItem value="MINIMUM_PRICE_VIOLATION">Minimum Price Violation</SelectItem>
              <SelectItem value="APPROVAL_REQUESTED">Approval Requested</SelectItem>
              <SelectItem value="APPROVAL_GRANTED">Approval Granted</SelectItem>
              <SelectItem value="APPROVAL_REJECTED">Approval Rejected</SelectItem>
              <SelectItem value="PRICE_RECALCULATION">Price Recalculation</SelectItem>
              <SelectItem value="PRICING_RULE_CHANGED">Pricing Rule Changed</SelectItem>
            </SelectContent>
          </Select>

          <Select value={salesChannelId} onValueChange={setSalesChannelId}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="All Channels" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Sales Channels</SelectItem>
              {hub.salesChannels.map((ch) => (
                <SelectItem key={ch.id} value={ch.id}>
                  {ch.code} — {ch.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            placeholder="Filter by Sales Order ID..."
            value={salesOrderId}
            onChange={(e) => setSalesOrderId(e.target.value)}
            className="h-8 text-xs font-mono"
          />
        </div>

        <PermissionGate
          permission="sales.pricing.audit.view"
          fallback={
            <p className="text-xs text-destructive py-4">
              You lack `sales.pricing.audit.view` permission to view price audit records.
            </p>
          }
        >
          {isLoading ? (
            <div className="text-xs text-muted-foreground py-4">Loading audit records...</div>
          ) : (
            <div className="border rounded-md overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Timestamp</TableHead>
                    <TableHead className="text-xs">Event</TableHead>
                    <TableHead className="text-xs">Channel</TableHead>
                    <TableHead className="text-xs">Document</TableHead>
                    <TableHead className="text-xs text-right">Ref / Final</TableHead>
                    <TableHead className="text-xs">Actor / Approver</TableHead>
                    <TableHead className="text-xs">Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-xs text-muted-foreground h-20">
                        No audit entries match current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="text-[11px] font-mono whitespace-nowrap">
                          {new Date(row.createdAt).toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {row.eventType}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">{row.salesChannelCode ?? '—'}</TableCell>
                        <TableCell className="text-xs font-mono">
                          {row.salesOrderNumber || row.salesInvoiceNumber || 'Config'}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-right">
                          {row.originalReferencePrice ?? '—'} → {row.finalPrice ?? row.requestedPrice ?? '—'}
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
