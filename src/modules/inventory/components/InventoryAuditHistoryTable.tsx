/**
 * Inventory Audit History Table & Before/After Snapshot Inspector
 * Feature: 006-inventory-items-tracking (US8 / T069)
 */

import React, { useState } from 'react'
import {
  History,
  ChevronDown,
  ChevronRight,
  FileCode,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useInventoryAuditLogsQuery } from '../queries/useInventoryAudit'
import type { InventoryAuditLogDto } from '../types/inventory-audit.types'

interface InventoryAuditHistoryTableProps {
  entityType?: string
  entityId?: string
}

export function InventoryAuditHistoryTable({
  entityType: initialEntityType,
  entityId: initialEntityId,
}: InventoryAuditHistoryTableProps) {
  const [selectedEntityType, setSelectedEntityType] = useState(initialEntityType || 'ALL')
  const [selectedEntityId] = useState(initialEntityId || '')
  const [actionFilter, setActionFilter] = useState('ALL')
  const [page, setPage] = useState(1)
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null)

  const { data, isLoading } = useInventoryAuditLogsQuery({
    entityType: selectedEntityType !== 'ALL' ? selectedEntityType : undefined,
    entityId: selectedEntityId || undefined,
    action: actionFilter !== 'ALL' ? actionFilter : undefined,
    page,
    pageSize: 30,
  })

  const logs = data?.logs ?? []

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'CREATE':
        return <Badge variant="success">CREATE</Badge>
      case 'UPDATE':
        return <Badge variant="info">UPDATE</Badge>
      case 'STATUS_CHANGE':
        return <Badge variant="warning">STATUS CHANGE</Badge>
      case 'ARCHIVE':
      case 'DELETE':
        return <Badge variant="destructive">{action}</Badge>
      default:
        return <Badge variant="outline">{action}</Badge>
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              Immutable Inventory Audit Trail
            </CardTitle>
            <CardDescription>
              Complete history of all catalog, tracking, warehouse setting, reorder threshold, and
              lot changes.
            </CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {!initialEntityType && (
              <div className="w-full sm:w-44">
                <Select
                  value={selectedEntityType}
                  onValueChange={(val) => {
                    setSelectedEntityType(val)
                    setPage(1)
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="All Entity Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Entity Types</SelectItem>
                    <SelectItem value="InventoryItem">InventoryItem</SelectItem>
                    <SelectItem value="TrackingPolicy">TrackingPolicy</SelectItem>
                    <SelectItem value="WarehouseSetting">WarehouseSetting</SelectItem>
                    <SelectItem value="ReorderPolicy">ReorderPolicy</SelectItem>
                    <SelectItem value="StorageConstraint">StorageConstraint</SelectItem>
                    <SelectItem value="Batch">Batch</SelectItem>
                    <SelectItem value="SerialNumber">SerialNumber</SelectItem>
                    <SelectItem value="Document">Document</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="w-full sm:w-40">
              <Select
                value={actionFilter}
                onValueChange={(val) => {
                  setActionFilter(val)
                  setPage(1)
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="All Actions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Actions</SelectItem>
                  <SelectItem value="CREATE">CREATE</SelectItem>
                  <SelectItem value="UPDATE">UPDATE</SelectItem>
                  <SelectItem value="STATUS_CHANGE">STATUS_CHANGE</SelectItem>
                  <SelectItem value="ARCHIVE">ARCHIVE</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-6 text-xs text-muted-foreground">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            No audit records matching query.
          </div>
        ) : (
          <div className="space-y-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8"></TableHead>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Actor Employee</TableHead>
                  <TableHead>Change Reason</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log: InventoryAuditLogDto) => {
                  const isExpanded = expandedLogId === log.id
                  return (
                    <React.Fragment key={log.id}>
                      <TableRow
                        className="cursor-pointer"
                        onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                      >
                        <TableCell className="text-center">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground inline" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground inline" />
                          )}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="font-semibold text-foreground mr-1.5">
                            {log.entityType}
                          </span>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            #{log.entityId}
                          </span>
                        </TableCell>
                        <TableCell>{getActionBadge(log.action)}</TableCell>
                        <TableCell className="text-xs">
                          {log.actorEmployeeName ?? 'System / Seed'}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                          {log.changeReason ?? '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={(e) => {
                              e.stopPropagation()
                              setExpandedLogId(isExpanded ? null : log.id)
                            }}
                          >
                            <FileCode className="h-3.5 w-3.5 mr-1" />
                            {isExpanded ? 'Hide' : 'Diff'}
                          </Button>
                        </TableCell>
                      </TableRow>
                      {isExpanded && (
                        <TableRow className="bg-muted/20 hover:bg-muted/20">
                          <TableCell colSpan={7} className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="rounded-md border border-border bg-background p-3 min-w-0">
                                <div className="text-xs font-semibold text-muted-foreground mb-1.5 flex items-center justify-between gap-2">
                                  <span>PREVIOUS VALUES (Snapshot Before)</span>
                                  <Badge variant="outline" className="text-[10px]">
                                    {log.previousData ? 'Modified' : 'Initial'}
                                  </Badge>
                                </div>
                                <pre className="text-xs font-mono bg-muted/40 p-2.5 rounded overflow-x-auto max-h-56">
                                  {log.previousData
                                    ? JSON.stringify(log.previousData, null, 2)
                                    : 'null (Created or Initial record)'}
                                </pre>
                              </div>

                              <div className="rounded-md border border-border bg-background p-3 min-w-0">
                                <div className="text-xs font-semibold text-muted-foreground mb-1.5 flex items-center justify-between gap-2">
                                  <span>NEW VALUES (Snapshot After)</span>
                                  <Badge variant="success" className="text-[10px]">
                                    Current
                                  </Badge>
                                </div>
                                <pre className="text-xs font-mono bg-muted/40 p-2.5 rounded overflow-x-auto max-h-56">
                                  {JSON.stringify(log.newData, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  )
                })}
              </TableBody>
            </Table>

            {/* Pagination Controls */}
            {data && data.totalPages > 1 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 pb-4 text-xs text-muted-foreground">
                <div>
                  Page {data.page} of {data.totalPages} ({data.total} total logs)
                </div>
                <div className="flex gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= data.totalPages}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
