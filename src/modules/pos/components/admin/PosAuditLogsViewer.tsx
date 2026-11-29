import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { Eye, FileText, Printer, RefreshCw, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
import { queryPosAuditLogsServerFn } from '../../api/pos-reports.api'
import type { PosAuditLogEntryDto } from '../../services/pos-reports.service'
import { printWithPageSize } from '../../utils/pos-print'
import { PosPrintableReportLayout } from '../reports/PosPrintableReportLayout'

export const PosAuditLogsViewer: React.FC = () => {
  const [eventType, setEventType] = useState('')
  const [targetEntityType, setTargetEntityType] = useState('ALL')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [selectedLog, setSelectedLog] = useState<PosAuditLogEntryDto | null>(null)

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['pos-audit-logs', eventType, targetEntityType, fromDate, toDate],
    queryFn: () =>
      queryPosAuditLogsServerFn({
        data: {
          eventType: eventType.trim() || undefined,
          targetEntityType: targetEntityType !== 'ALL' ? targetEntityType : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          limit: 100,
        },
      }),
  })

  const columns = React.useMemo<ColumnDef<PosAuditLogEntryDto>[]>(
    () => [
      {
        accessorKey: 'createdAt',
        header: 'Timestamp',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{new Date(row.original.createdAt).toLocaleString()}</span>
        ),
      },
      {
        accessorKey: 'eventType',
        header: 'Event',
        cell: ({ row }) => <Badge variant="outline">{row.original.eventType}</Badge>,
      },
      {
        accessorKey: 'targetEntityType',
        header: 'Target Entity',
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium">{row.original.targetEntityType}</div>
            <div className="font-mono text-muted-foreground">{row.original.targetEntityId}</div>
          </div>
        ),
      },
      {
        accessorKey: 'actorName',
        header: 'Actor',
        cell: ({ row }) => (
          <span className="text-sm">
            {row.original.actorName || (row.original.actorEmployeeId ? `#${row.original.actorEmployeeId}` : 'System')}
          </span>
        ),
      },
      {
        accessorKey: 'reason',
        header: 'Notes / Reason',
        cell: ({ row }) => (
          <span className="max-w-xs truncate text-xs text-muted-foreground">
            {row.original.reason || '—'}
          </span>
        ),
      },
      {
        id: 'inspect',
        header: () => <span className="print:hidden" />,
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="ghost"
            className="print:hidden"
            onClick={() => setSelectedLog(row.original)}
          >
            <Eye className="h-4 w-4" />
          </Button>
        ),
      },
    ],
    []
  )

  const table = useReactTable({
    data: data?.logs ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  return (
    <div className="space-y-6">
      <Card className="print:hidden">
        <CardContent className="grid grid-cols-1 gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-6">
          <Input
            placeholder="Filter Event Type (e.g. POS_DEVICE...)"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
          />
          <Select value={targetEntityType} onValueChange={setTargetEntityType}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All POS Entities</SelectItem>
              <SelectItem value="POS_TERMINAL">POS_TERMINAL</SelectItem>
              <SelectItem value="POS_REGISTER_SESSION">POS_REGISTER_SESSION</SelectItem>
              <SelectItem value="POS_SESSION">POS_SESSION</SelectItem>
              <SelectItem value="POS_APPROVAL">POS_APPROVAL</SelectItem>
              <SelectItem value="POS_DEVICE">POS_DEVICE</SelectItem>
              <SelectItem value="POS_SETTINGS">POS_SETTINGS</SelectItem>
              <SelectItem value="POS_OFFLINE">POS_OFFLINE</SelectItem>
            </SelectContent>
          </Select>
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <Button variant="outline" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh Logs
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              printWithPageSize(
                'A4_LANDSCAPE',
                `POS-Audit-Trail-${new Date().toISOString().slice(0, 10)}`
              )
            }
          >
            <Printer className="mr-1.5 h-4 w-4" />
            Print / Save PDF
          </Button>
        </CardContent>
      </Card>

      <PosPrintableReportLayout
        reportTitle="Immutable POS Security & Action Audit Trail"
        reportSubtitle={`Read-only append-only log (${data?.total ?? 0} total matching events)`}
        filtersSummary={[
          { label: 'Entity', value: targetEntityType },
          ...(eventType.trim() ? [{ label: 'Event', value: eventType.trim() }] : []),
          ...(fromDate ? [{ label: 'From', value: fromDate }] : []),
          ...(toDate ? [{ label: 'To', value: toDate }] : []),
        ]}
      >
        <Card className="print:border-0 print:shadow-none">
          <CardHeader className="print:hidden">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-primary" />
              Immutable POS Security & Action Audit Trail
            </CardTitle>
            <CardDescription>
              Read-only database-enforced append-only log ({data?.total ?? 0} total matching events).
            </CardDescription>
          </CardHeader>
          <CardContent className="print:p-0">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => (
                      <TableHead key={h.id}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="text-center text-muted-foreground">
                      No POS audit events recorded for filter criteria.
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((r) => (
                    <TableRow key={r.id}>
                      {r.getVisibleCells().map((c) => (
                        <TableCell key={c.id}>
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </PosPrintableReportLayout>

      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              {selectedLog?.eventType} ({selectedLog?.targetEntityId})
            </DialogTitle>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded bg-muted/40 p-3">
                <div>
                  <span className="text-muted-foreground">Actor: </span>
                  <span className="font-medium">{selectedLog.actorName ?? 'System'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Timestamp: </span>
                  <span className="font-mono">{selectedLog.createdAt}</span>
                </div>
              </div>
              {selectedLog.oldValues && (
                <div>
                  <div className="mb-1 font-semibold">Previous Values</div>
                  <pre className="max-h-40 overflow-auto rounded bg-muted p-3 font-mono text-[11px]">
                    {JSON.stringify(selectedLog.oldValues, null, 2)}
                  </pre>
                </div>
              )}
              {selectedLog.newValues && (
                <div>
                  <div className="mb-1 font-semibold">Recorded Payload / New Values</div>
                  <pre className="max-h-56 overflow-auto rounded bg-muted p-3 font-mono text-[11px]">
                    {JSON.stringify(selectedLog.newValues, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
