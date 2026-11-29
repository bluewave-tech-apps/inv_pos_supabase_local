import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Coins,
  Edit,
  ExternalLink,
  FileText,
  Monitor,
  Power,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Tag,
  Users,
  Warehouse,
  XCircle,
} from 'lucide-react'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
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
      description:
        'Inspect terminal configuration, active price list, warehouse rules, assigned staff, and audit timeline.',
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
      await queryClient.invalidateQueries({ queryKey: ['pos-terminals'] })
    },
  })

  const priceListInfo = terminal?.defaultPriceListInfo
  const activeWarehouseCount = terminal?.warehouses?.filter((w) => w.isActive).length ?? 0

  return (
    <ScreenGuard screenKey="pos.admin.terminals.detail">
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        {/* Breadcrumb & Header */}
        <div className="space-y-3 border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Link to="/pos/admin/terminals" className="hover:text-foreground transition-colors">
              POS Terminals
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-mono text-foreground font-medium">
              {terminal?.terminalCode || terminalId}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" asChild>
                <Link to="/pos/admin/terminals">
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Terminals
                </Link>
              </Button>
              {terminal && (
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl sm:text-2xl font-bold">
                      {terminal.name}{' '}
                      <span className="font-mono text-lg text-muted-foreground">
                        ({terminal.terminalCode})
                      </span>
                    </h1>
                    <PosStatusBadge status={terminal.status} />
                  </div>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                    {terminal.storeName} &middot; {terminal.branchName} &middot;{' '}
                    {terminal.terminalType} &middot; Channel: {terminal.salesChannel}
                  </p>
                </div>
              )}
            </div>

            {terminal && (
              <div className="flex flex-wrap items-center gap-2">
                {terminal.status === 'ACTIVE' && (
                  <Button variant="secondary" size="sm" asChild>
                    <Link to="/pos/terminal/$terminalId" params={{ terminalId: terminal.id }}>
                      <Monitor className="mr-1.5 h-4 w-4 text-emerald-400" />
                      Open POS
                    </Link>
                  </Button>
                )}
                <PermissionGate permission="pos.terminal.warehouses.view">
                  <Button variant="outline" size="sm" asChild>
                    <Link
                      to="/pos/admin/terminals/$terminalId/warehouses"
                      params={{ terminalId: terminal.id }}
                    >
                      <Warehouse className="mr-1.5 h-4 w-4" />
                      Warehouses ({activeWarehouseCount})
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
                          Edit Terminal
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
        </div>

        {isLoading || !terminal ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="h-28 animate-pulse bg-muted/30" />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="h-52 animate-pulse bg-muted/30" />
              <Card className="h-52 animate-pulse bg-muted/30" />
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 4-Card Overview KPI Strip */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Store &amp; Channel</span>
                    <Store className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className="font-semibold text-sm truncate">{terminal.storeName}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {terminal.branchName} · Channel {terminal.salesChannel}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Default Warehouse</span>
                    <Warehouse className="h-4 w-4 text-sky-400" />
                  </div>
                  <div className="font-semibold text-sm truncate">
                    {terminal.assignedWarehouseName || terminal.assignedWarehouseId}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {activeWarehouseCount} authorized warehouse{activeWarehouseCount === 1 ? '' : 's'}
                  </div>
                </CardContent>
              </Card>

              <Card className={priceListInfo ? 'border-emerald-500/30' : undefined}>
                <CardContent className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Default Price List</span>
                    <Tag className="h-4 w-4 text-emerald-400" />
                  </div>
                  {priceListInfo ? (
                    <>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-sm truncate">
                          {priceListInfo.name}
                        </span>
                        {priceListInfo.isEffectiveActive ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="font-mono truncate">
                          {priceListInfo.code} · v{priceListInfo.activeVersionNumber ?? '-'} ·{' '}
                          {priceListInfo.currencyCode ?? 'N/A'}
                        </span>
                        <Link
                          to="/products/price-lists/$priceListId/items"
                          params={{ priceListId: priceListInfo.id }}
                          className="text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
                        >
                          Items <ExternalLink className="h-2.5 w-2.5" />
                        </Link>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-semibold text-sm">Company Standard</div>
                      <div className="text-xs text-muted-foreground">
                        Auto-resolved via scope rules
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Hardware &amp; Registers</span>
                    <Printer className="h-4 w-4 text-violet-400" />
                  </div>
                  <div className="font-semibold text-sm truncate">
                    {terminal.registers && terminal.registers.length > 0
                      ? terminal.registers.map((r) => r.registerName || r.registerCode).join(', ')
                      : 'Flexible / Unpaired'}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {terminal.devices?.length ?? 0} device(s) · {terminal.printers?.length ?? 0}{' '}
                    printer(s)
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Detailed Configuration Cards */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-sky-400" />
                    Operational &amp; Inventory Policies
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Warehouse Selection</span>
                    <Badge variant="outline">
                      {terminal.warehouseSelectionPolicy.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Alternative Warehouse</span>
                    <Badge variant="outline">
                      {terminal.alternativeWarehousePolicy.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Stock Shortage Policy</span>
                    <Badge
                      variant={
                        terminal.inventoryAvailabilityPolicy === 'BLOCK' ? 'secondary' : 'outline'
                      }
                    >
                      {terminal.inventoryAvailabilityPolicy.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Return Destination</span>
                    <Badge variant="outline">
                      {terminal.returnWarehousePolicy.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Assigned Static IP</span>
                    <span className="font-mono text-xs">{terminal.ipAddress || 'Any'}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Terminal Capabilities Matrix
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  {(
                    [
                      ['Cash Tender Sales', terminal.allowCashSales],
                      ['Card & Terminal Sales', terminal.allowCardSales],
                      ['Returns & Exchanges', terminal.allowReturns],
                      ['Manual Discounts', terminal.allowDiscounts],
                      ['Offline Sales Queue', terminal.allowOfflineSales],
                    ] as const
                  ).map(([label, enabled]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-md border border-border/60 bg-muted/20 px-3 py-2"
                    >
                      <span className="text-foreground">{label}</span>
                      {enabled ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/40 bg-emerald-500/10 text-emerald-400 gap-1"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Enabled
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-zinc-500/40 bg-zinc-500/10 text-zinc-400 gap-1"
                        >
                          <XCircle className="h-3 w-3" /> Disabled
                        </Badge>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <FileText className="h-4 w-4 text-violet-400" />
                    Pricing, Currency &amp; Receipt Configuration
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3 text-sm">
                  <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/20 p-3">
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Coins className="h-3.5 w-3.5" /> Currency &amp; Template
                    </div>
                    <div className="font-medium">
                      Currency: <span className="font-mono">{terminal.defaultCurrencyCode || 'Inherit'}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Template: {terminal.receiptTemplateName || 'Company Default Layout'}
                    </div>
                    {priceListInfo && (
                      <div className="text-xs text-muted-foreground pt-1">
                        List Tax Mode:{' '}
                        <span className="text-foreground">
                          {priceListInfo.taxInclusive ? 'Tax Inclusive' : 'Tax Exclusive'}
                        </span>{' '}
                        ({priceListInfo.pricedItemsCount} items)
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/20 p-3">
                    <div className="text-xs text-muted-foreground">Receipt Header Note</div>
                    <p className="text-xs whitespace-pre-wrap text-foreground">
                      {terminal.receiptHeader?.trim() || 'No custom header note configured.'}
                    </p>
                  </div>

                  <div className="space-y-1.5 rounded-lg border border-border/60 bg-muted/20 p-3">
                    <div className="text-xs text-muted-foreground">Receipt Footer Note</div>
                    <p className="text-xs whitespace-pre-wrap text-foreground">
                      {terminal.receiptFooter?.trim() || 'No custom footer note configured.'}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <div className="lg:col-span-2">
                <PosTerminalActivityTimeline entries={activity?.logs ?? []} />
              </div>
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
