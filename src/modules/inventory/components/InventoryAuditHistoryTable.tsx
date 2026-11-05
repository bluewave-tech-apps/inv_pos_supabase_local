/**
 * Inventory Audit History Table & Before/After Snapshot Inspector
 * Feature: 006-inventory-items-tracking (US8 / T069)
 */

import React, { useState } from 'react'
import {
  History,
  Search,
  Eye,
  ChevronDown,
  ChevronRight,
  Shield,
  FileCode,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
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
  const [selectedEntityType, setSelectedEntityType] = useState(initialEntityType || '')
  const [selectedEntityId, setSelectedEntityId] = useState(initialEntityId || '')
  const [actionFilter, setActionFilter] = useState('')
  const [page, setPage] = useState(1)
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null)

  const { data, isLoading } = useInventoryAuditLogsQuery({
    entityType: selectedEntityType || undefined,
    entityId: selectedEntityId || undefined,
    action: actionFilter || undefined,
    page,
    pageSize: 30,
  })

  const logs = data?.logs ?? []

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'CREATE':
        return <Badge className="bg-emerald-600 text-white">CREATE</Badge>
      case 'UPDATE':
        return <Badge className="bg-blue-600 text-white">UPDATE</Badge>
      case 'STATUS_CHANGE':
        return <Badge className="bg-amber-500 text-white">STATUS CHANGE</Badge>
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

          <div className="flex flex-wrap items-center gap-2">
            {!initialEntityType && (
              <select
                className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                value={selectedEntityType}
                onChange={(e) => {
                  setSelectedEntityType(e.target.value)
                  setPage(1)
                }}
              >
                <option value="">All Entity Types</option>
                <option value="InventoryItem">InventoryItem</option>
                <option value="TrackingPolicy">TrackingPolicy</option>
                <option value="WarehouseSetting">WarehouseSetting</option>
                <option value="ReorderPolicy">ReorderPolicy</option>
                <option value="StorageConstraint">StorageConstraint</option>
                <option value="Batch">Batch</option>
                <option value="SerialNumber">SerialNumber</option>
                <option value="Document">Document</option>
              </select>
            )}

            <select
              className="flex h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value)
                setPage(1)
              }}
            >
              <option value="">All Actions</option>
              <option value="CREATE">CREATE</option>
              <option value="UPDATE">UPDATE</option>
              <option value="STATUS_CHANGE">STATUS_CHANGE</option>
              <option value="ARCHIVE">ARCHIVE</option>
            </select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="py-6 text-sm text-muted-foreground">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground border rounded-md">
            No audit records matching query.
          </div>
        ) : (
          <div className="overflow-x-auto space-y-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 w-8"></th>
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Entity</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Actor Employee</th>
                  <th className="py-2 pr-4">Change Reason</th>
                  <th className="py-2 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.map((log: InventoryAuditLogDto) => {
                  const isExpanded = expandedLogId === log.id
                  return (
                    <React.Fragment key={log.id}>
                      <tr
                        className="hover:bg-muted/40 cursor-pointer"
                        onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                      >
                        <td className="py-2.5 text-center">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground inline" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground inline" />
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-xs font-mono text-muted-foreground whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className="font-semibold text-foreground mr-1.5">
                            {log.entityType}
                          </span>
                          <span className="text-xs font-mono text-muted-foreground">
                            #{log.entityId}
                          </span>
                        </td>
                        <td className="py-2.5 pr-4">{getActionBadge(log.action)}</td>
                        <td className="py-2.5 pr-4 text-xs">
                          {log.actorEmployeeName ?? 'System / Seed'}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-muted-foreground max-w-xs truncate">
                          {log.changeReason ?? '—'}
                        </td>
                        <td className="py-2.5 text-right">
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
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-muted/20">
                          <td colSpan={7} className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="rounded border bg-background p-3">
                                <div className="text-xs font-semibold text-muted-foreground mb-1.5 flex items-center justify-between">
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

                              <div className="rounded border bg-background p-3">
                                <div className="text-xs font-semibold text-muted-foreground mb-1.5 flex items-center justify-between">
                                  <span>NEW VALUES (Snapshot After)</span>
                                  <Badge className="bg-emerald-600 text-white text-[10px]">
                                    Current
                                  </Badge>
                                </div>
                                <pre className="text-xs font-mono bg-muted/40 p-2.5 rounded overflow-x-auto max-h-56">
                                  {JSON.stringify(log.newData, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>

            {/* Pagination Controls */}
            {data && data.totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 text-xs text-muted-foreground">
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
