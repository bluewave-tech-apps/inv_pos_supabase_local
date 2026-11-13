import React, { useState } from 'react'
import {
  ShieldAlert,
  Search,
  Filter,
  FileSpreadsheet,
  FileJson,
  Eye,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Calendar,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { SalesChannelAuditLogDto } from '../../types/sales-channels.types'
import { exportSalesChannelReportServerFn } from '../../api/sales-channels-reports.api'

interface ChannelAuditLogsTableProps {
  logs: SalesChannelAuditLogDto[]
  total: number
  page: number
  pageSize: number
  onPageChange: (newPage: number) => void
  onFilterChange: (filters: { action?: string; entityType?: string; search?: string }) => void
  channelId?: string
  isLoading?: boolean
}

export function ChannelAuditLogsTable({
  logs,
  total,
  page,
  pageSize,
  onPageChange,
  onFilterChange,
  channelId,
  isLoading,
}: ChannelAuditLogsTableProps) {
  const [selectedLog, setSelectedLog] = useState<SalesChannelAuditLogDto | null>(null)
  const [actionFilter, setActionFilter] = useState<string>('ALL')
  const [entityFilter, setEntityFilter] = useState<string>('ALL')
  const [isExporting, setIsExporting] = useState(false)

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  const handleActionChange = (val: string) => {
    setActionFilter(val)
    onFilterChange({
      action: val === 'ALL' ? undefined : val,
      entityType: entityFilter === 'ALL' ? undefined : entityFilter,
    })
  }

  const handleEntityChange = (val: string) => {
    setEntityFilter(val)
    onFilterChange({
      action: actionFilter === 'ALL' ? undefined : actionFilter,
      entityType: val === 'ALL' ? undefined : val,
    })
  }

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      setIsExporting(true)
      const res = await exportSalesChannelReportServerFn({
        data: {
          reportType: 'AUDIT_LOGS',
          format,
          salesChannelId: channelId,
        },
      })
      const blob = new Blob([res.content], { type: res.mimeType })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = res.filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Audit export failed:', err)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b">
        <div>
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            Immutable Audit Trail & Compliance Explorer
          </CardTitle>
          <CardDescription>
            Tamper-evident, secret-redacted compliance log tracking configuration changes, security denials, and state transitions
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={actionFilter} onValueChange={handleActionChange}>
            <SelectTrigger className="h-8 text-xs w-[130px]">
              <SelectValue placeholder="Action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Actions</SelectItem>
              <SelectItem value="CREATED">Created</SelectItem>
              <SelectItem value="UPDATED">Updated</SelectItem>
              <SelectItem value="ACTIVATED">Activated</SelectItem>
              <SelectItem value="SUSPENDED">Suspended</SelectItem>
              <SelectItem value="SETTINGS_UPDATED">Settings</SelectItem>
              <SelectItem value="ACCESS_DENIED">Access Denied</SelectItem>
            </SelectContent>
          </Select>

          <Select value={entityFilter} onValueChange={handleEntityChange}>
            <SelectTrigger className="h-8 text-xs w-[130px]">
              <SelectValue placeholder="Entity" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Entities</SelectItem>
              <SelectItem value="SALES_CHANNEL">Channel</SelectItem>
              <SelectItem value="SALES_CHANNEL_LISTING">Listing</SelectItem>
              <SelectItem value="SALES_CHANNEL_INTEGRATION">Integration</SelectItem>
              <SelectItem value="SALES_CHANNEL_RBAC">RBAC / Security</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport('csv')}
            disabled={isExporting}
            className="h-8 gap-1.5 text-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport('json')}
            disabled={isExporting}
            className="h-8 gap-1.5 text-xs"
          >
            <FileJson className="w-3.5 h-3.5 text-amber-600" />
            JSON
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/60 text-muted-foreground uppercase font-semibold text-[11px] border-b">
              <tr>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Actor</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Entity Type</th>
                <th className="py-2.5 px-3">Target ID</th>
                <th className="py-2.5 px-3">IP Address</th>
                <th className="py-2.5 px-3 text-center">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted-foreground">
                    No audit records found matching the current criteria.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const isDenied = log.action === 'ACCESS_DENIED'
                  return (
                    <tr key={log.id} className="hover:bg-muted/40 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap text-muted-foreground">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-foreground">
                        {log.actorName ?? 'System / Anonymous'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            isDenied
                              ? 'bg-destructive/15 text-destructive'
                              : 'bg-primary/10 text-primary'
                          }`}
                        >
                          {isDenied && <ShieldAlert className="w-3 h-3 mr-1" />}
                          {log.action}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">{log.entityType}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-muted-foreground max-w-[120px] truncate" title={log.entityId}>
                        {log.entityId}
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground">{log.ipAddress ?? '-'}</td>
                      <td className="py-2.5 px-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0"
                          onClick={() => setSelectedLog(log)}
                        >
                          <Eye className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground" />
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination controls */}
        <div className="flex items-center justify-between mt-4 text-xs text-muted-foreground">
          <div>
            Showing {(page - 1) * pageSize + (logs.length > 0 ? 1 : 0)} - {Math.min(page * pageSize, total)} of {total} records
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading}
              onClick={() => onPageChange(page - 1)}
              className="h-7 w-7 p-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isLoading}
              onClick={() => onPageChange(page + 1)}
              className="h-7 w-7 p-0"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </CardContent>

      {/* Audit Detail Modal */}
      {selectedLog && (
        <Dialog open={!!selectedLog} onOpenChange={() => setSelectedLog(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="w-5 h-5 text-primary" />
                Audit Record Details
              </DialogTitle>
              <DialogDescription>
                {selectedLog.action} on {selectedLog.entityType} ({selectedLog.entityId})
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 text-xs pt-2">
              <div className="grid grid-cols-2 gap-3 p-3 bg-muted/40 rounded-lg">
                <div>
                  <span className="text-muted-foreground">Timestamp:</span>
                  <p className="font-medium">{new Date(selectedLog.createdAt).toLocaleString()}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Actor:</span>
                  <p className="font-medium">{selectedLog.actorName ?? 'System'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">IP Address:</span>
                  <p className="font-medium">{selectedLog.ipAddress ?? 'N/A'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">User Agent:</span>
                  <p className="font-medium truncate" title={selectedLog.userAgent ?? ''}>
                    {selectedLog.userAgent ?? 'N/A'}
                  </p>
                </div>
              </div>

              {selectedLog.beforeState && (
                <div>
                  <span className="font-semibold block mb-1 text-muted-foreground uppercase text-[10px]">
                    Previous State (Redacted):
                  </span>
                  <pre className="p-3 bg-muted/60 rounded-md font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(selectedLog.beforeState, null, 2)}
                  </pre>
                </div>
              )}

              {selectedLog.afterState && (
                <div>
                  <span className="font-semibold block mb-1 text-muted-foreground uppercase text-[10px]">
                    New State (Redacted):
                  </span>
                  <pre className="p-3 bg-muted/60 rounded-md font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(selectedLog.afterState, null, 2)}
                  </pre>
                </div>
              )}

              {selectedLog.metadata && (
                <div>
                  <span className="font-semibold block mb-1 text-muted-foreground uppercase text-[10px]">
                    Metadata:
                  </span>
                  <pre className="p-3 bg-muted/60 rounded-md font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(selectedLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </Card>
  )
}
