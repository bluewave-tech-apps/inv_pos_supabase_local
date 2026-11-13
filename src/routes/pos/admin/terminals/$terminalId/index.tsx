import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Edit, Warehouse, Users, Power } from 'lucide-react'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  getAdminTerminalDetailServerFn,
  getTerminalActivityHistoryServerFn,
  transitionTerminalStatusServerFn,
} from '@/modules/pos/api/pos-terminals.api'
import { PosRouteErrorFallback, PosStatusBadge } from '@/modules/pos/components/PosErrorBoundary'
import { PosTerminalStatusDialog } from '@/modules/pos/components/admin/PosTerminalStatusDialog'
import { PosTerminalActivityTimeline } from '@/modules/pos/components/admin/PosTerminalActivityTimeline'
import type { PosTerminalStatus } from '@/modules/pos/types/pos.types'

export const Route = createFileRoute('/pos/admin/terminals/$terminalId/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Terminal Details',
      description: 'Inspect terminal configuration, warehouse rules, assigned staff, and audit timeline.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosTerminalDetailPage,
})

function PosTerminalDetailPage() {
  const { terminalId } = Route.useParams()
  const queryClient = useQueryClient()
  const [statusOpen, setStatusOpen] = useState(false)

  const { data: terminal, isLoading } = useQuery({
    queryKey: ['pos-admin-terminal', terminalId],
    queryFn: () => getAdminTerminalDetailServerFn({ data: { terminalId } }),
  })

  const { data: activity } = useQuery({
    queryKey: ['pos-admin-terminal-activity', terminalId],
    queryFn: () =>
      getTerminalActivityHistoryServerFn({ data: { terminalId, limit: 50, offset: 0 } }),
  })

  const statusMutation = useMutation({
    mutationFn: ({ targetStatus, reason }: { targetStatus: PosTerminalStatus; reason: string }) =>
      transitionTerminalStatusServerFn({
        data: { terminalId, targetStatus, reason: reason || undefined },
      }),
    onSuccess: async () => {
      setStatusOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminal', terminalId] })
      await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminal-activity', terminalId] })
    },
  })

  return (
    <ScreenGuard screenKey="pos.admin.terminals.detail">
      <div className="space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Terminals
              </Link>
            </Button>
            {terminal && (
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold">
                    {terminal.name} ({terminal.terminalCode})
                  </h1>
                  <PosStatusBadge status={terminal.status} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {terminal.storeName} &middot; {terminal.branchName} &middot; {terminal.terminalType}
                </p>
              </div>
            )}
          </div>

          {terminal && (
            <div className="flex flex-wrap items-center gap-2">
              <PermissionGate permission="pos.terminal.warehouses.view">
                <Button variant="outline" size="sm" asChild>
                  <Link
                    to="/pos/admin/terminals/$terminalId/warehouses"
                    params={{ terminalId: terminal.id }}
                  >
                    <Warehouse className="mr-1.5 h-4 w-4" />
                    Warehouses ({terminal.warehouses?.filter((w) => w.isActive).length ?? 0})
                  </Link>
                </Button>
              </PermissionGate>
              <PermissionGate permission="pos.employee.view">
                <Button variant="outline" size="sm" asChild>
                  <Link
                    to="/pos/admin/terminals/$terminalId/employees"
                    params={{ terminalId: terminal.id }}
                  >
                    <Users className="mr-1.5 h-4 w-4" />
                    Employees ({terminal.employees?.length ?? 0})
                  </Link>
                </Button>
              </PermissionGate>
              <PermissionGate permission="pos.terminal.update">
                {terminal.status !== 'DECOMMISSIONED' && (
                  <>
                    <Button variant="outline" size="sm" asChild>
                      <Link
                        to="/pos/admin/terminals/$terminalId/edit"
                        params={{ terminalId: terminal.id }}
                      >
                        <Edit className="mr-1.5 h-4 w-4" />
                        Edit
                      </Link>
                    </Button>
                    <Button size="sm" onClick={() => setStatusOpen(true)}>
                      <Power className="mr-1.5 h-4 w-4" />
                      Change Status
                    </Button>
                  </>
                )}
              </PermissionGate>
            </div>
          )}
        </div>

        {isLoading || !terminal ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            Loading terminal configuration...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Operational Policies</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Default Warehouse</span>
                  <span className="font-medium">
                    {terminal.assignedWarehouseName || terminal.assignedWarehouseId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Warehouse Policy</span>
                  <span className="font-medium">{terminal.warehouseSelectionPolicy}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shortage Policy</span>
                  <span className="font-medium">{terminal.inventoryAvailabilityPolicy}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Return Warehouse Policy</span>
                  <span className="font-medium">{terminal.returnWarehousePolicy}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Offline Queueing</span>
                  <span className="font-medium">
                    {terminal.allowOfflineSales ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Paired Registers &amp; Hardware</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cash Registers</span>
                  <span className="font-medium">
                    {terminal.registers && terminal.registers.length > 0
                      ? terminal.registers.map((r) => r.registerName || r.registerCode).join(', ')
                      : 'Flexible / Unpaired'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Registered Devices</span>
                  <span className="font-medium">{terminal.devices?.length ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Configured Printers</span>
                  <span className="font-medium">{terminal.printers?.length ?? 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Static IP Address</span>
                  <span className="font-mono text-xs">{terminal.ipAddress || 'Any'}</span>
                </div>
              </CardContent>
            </Card>

            <div className="lg:col-span-2">
              <PosTerminalActivityTimeline entries={activity?.logs ?? []} />
            </div>
          </div>
        )}

        <PosTerminalStatusDialog
          terminal={terminal ?? null}
          open={statusOpen}
          onOpenChange={setStatusOpen}
          isSubmitting={statusMutation.isPending}
          onConfirm={async (_id, targetStatus, reason) => {
            await statusMutation.mutateAsync({ targetStatus, reason })
          }}
        />
      </div>
    </ScreenGuard>
  )
}

