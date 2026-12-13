import { useMemo, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  Building2,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  Eye,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatLocaleDate } from '@/lib/i18n/format'
import { requirePlatformAdmin } from '@/modules/rbac/utils/route-guards'
import {
  getPlatformTenantsOverviewServerFn,
  startTenantSupportSessionServerFn,
  type PlatformTenantRow,
} from '@/modules/tenant-context/api/tenant-context.server'
import { TENANT_CONTEXT_QUERY_KEY } from '@/modules/tenant-context/hooks/useTenantContext'

export const Route = createFileRoute('/platform/tenants')({
  beforeLoad: () => requirePlatformAdmin('/platform/tenants'),
  component: PlatformTenantsPage,
})

function PlatformTenantsPage() {
  const { t, i18n } = useTranslation('tenant')
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [selectedTenant, setSelectedTenant] = useState<PlatformTenantRow | null>(null)
  const [supportReason, setSupportReason] = useState('')
  const [accessLevel, setAccessLevel] = useState<'read_only' | 'support_write'>('read_only')
  const [submitting, setSubmitting] = useState(false)

  const overviewQ = useQuery({
    queryKey: ['platform-tenants-overview'],
    queryFn: () => getPlatformTenantsOverviewServerFn(),
  })

  const columns = useMemo<ColumnDef<PlatformTenantRow>[]>(
    () => [
      {
        accessorKey: 'tenantCode',
        header: () => t('platformAdmin.tenantCode'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.tenantCode}</span>
        ),
      },
      {
        accessorKey: 'companyName',
        header: () => t('platformAdmin.company'),
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-foreground">{row.original.companyName}</p>
            {row.original.ownerEmail && (
              <p className="font-mono text-[10px] text-muted-foreground">
                {row.original.ownerEmail}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'accountStatus',
        header: () => t('platformAdmin.accountStatus'),
        cell: ({ row }) => (
          <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium uppercase">
            {row.original.accountStatus}
          </span>
        ),
      },
      {
        accessorKey: 'deploymentMode',
        header: () => t('platformAdmin.deployment'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.deploymentMode}</span>
        ),
      },
      {
        accessorKey: 'schemaName',
        header: () => t('platformAdmin.schemaName'),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.schemaName ?? '—'}
          </span>
        ),
      },
      {
        accessorKey: 'provisionStatus',
        header: () => t('platformAdmin.provisioning'),
        cell: ({ row }) => (
          <span className="text-xs uppercase">{row.original.provisionStatus}</span>
        ),
      },
      {
        accessorKey: 'planName',
        header: () => t('platformAdmin.plan'),
        cell: ({ row }) => <span>{row.original.planName ?? '—'}</span>,
      },
      {
        accessorKey: 'subscriptionStatus',
        header: () => t('platformAdmin.subscription'),
        cell: ({ row }) => (
          <span className="text-xs uppercase">
            {row.original.subscriptionStatus ?? 'none'}
          </span>
        ),
      },
      {
        accessorKey: 'remainingDays',
        header: () => t('platformAdmin.remainingDays'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.remainingDays !== null ? `${row.original.remainingDays}d` : '—'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => t('platformAdmin.actions'),
        cell: ({ row }) => (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSelectedTenant(row.original)
              setSupportReason('')
              setAccessLevel('read_only')
            }}
            className="h-7 gap-1 text-xs"
          >
            <Eye className="h-3 w-3" />
            <span>{t('platformAdmin.inspectTenant')}</span>
          </Button>
        ),
      },
    ],
    [t],
  )

  const tableData = overviewQ.data?.tenants ?? []
  const table = useReactTable({
    data: tableData,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const handleStartSupportSession = async () => {
    if (!selectedTenant || supportReason.trim().length < 5) return
    setSubmitting(true)
    try {
      const res = await startTenantSupportSessionServerFn({
        data: {
          targetTenantId: selectedTenant.id,
          reason: supportReason.trim(),
          accessLevel,
        },
      })
      if (!res.success) {
        toast.error(res.message || 'Unable to start support session')
        return
      }
      setSelectedTenant(null)
      await queryClient.invalidateQueries({ queryKey: TENANT_CONTEXT_QUERY_KEY })
      void navigate({ to: '/' })
    } finally {
      setSubmitting(false)
    }
  }

  if (overviewQ.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary-text" />
      </div>
    )
  }

  if (!overviewQ.data?.authorized) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Card className="rounded-[18px] border-border bg-card shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-[var(--status-rose-text)]" />
              <span>{t('platformAdmin.unauthorized')}</span>
            </CardTitle>
          </CardHeader>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary-text" />
            <h1 className="apple-display text-2xl font-semibold text-foreground">
              {t('platformAdmin.title')}
            </h1>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('platformAdmin.subtitle')}
          </p>
        </div>
      </div>

      <Tabs defaultValue="tenants" className="space-y-4">
        <TabsList>
          <TabsTrigger value="tenants" className="gap-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5" />
            <span>
              {t('platformAdmin.tenantsTab')} ({tableData.length})
            </span>
          </TabsTrigger>
          <TabsTrigger value="registrations" className="text-xs">
            {t('platformAdmin.registrationsTab')} (
            {overviewQ.data.pendingRegistrations.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tenants">
          <Card className="rounded-[18px] border-border bg-card shadow-none">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    {table.getHeaderGroups().map((headerGroup) => (
                      <tr key={headerGroup.id} className="border-b border-border text-muted-foreground">
                        {headerGroup.headers.map((header) => (
                          <th key={header.id} className="px-4 py-3 text-start font-medium">
                            {header.isPlaceholder
                              ? null
                              : flexRender(
                                  header.column.columnDef.header,
                                  header.getContext(),
                                )}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody>
                    {table.getRowModel().rows.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-border/50 hover:bg-secondary/30"
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-4 py-3">
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="registrations">
          <Card className="rounded-[18px] border-border bg-card shadow-none">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-4 py-3 text-start font-medium">{t('platformAdmin.requestCode')}</th>
                      <th className="px-4 py-3 text-start font-medium">{t('platformAdmin.company')}</th>
                      <th className="px-4 py-3 text-start font-medium">{t('platformAdmin.contact')}</th>
                      <th className="px-4 py-3 text-start font-medium">{t('platformAdmin.email')}</th>
                      <th className="px-4 py-3 text-start font-medium">{t('platformAdmin.accountStatus')}</th>
                      <th className="px-4 py-3 text-start font-medium">{t('platformAdmin.requestedAt')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overviewQ.data.pendingRegistrations.map((req) => (
                      <tr key={req.id} className="border-b border-border/50">
                        <td className="px-4 py-3 font-mono">{req.requestCode}</td>
                        <td className="px-4 py-3 font-semibold">{req.companyName}</td>
                        <td className="px-4 py-3">{req.contactName}</td>
                        <td className="px-4 py-3 font-mono">{req.email}</td>
                        <td className="px-4 py-3 uppercase">{req.status}</td>
                        <td className="px-4 py-3">
                          {formatLocaleDate(req.createdAt, i18n.language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog
        open={Boolean(selectedTenant)}
        onOpenChange={(open) => !open && setSelectedTenant(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('platformAdmin.supportModalTitle')}</DialogTitle>
            <DialogDescription>
              {selectedTenant?.companyName} — {t('platformAdmin.supportModalDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <label
                htmlFor="support-reason-input"
                className="text-xs font-medium text-foreground"
              >
                {t('platformAdmin.supportReasonLabel')}
              </label>
              <Input
                id="support-reason-input"
                value={supportReason}
                onChange={(e) => setSupportReason(e.target.value)}
                placeholder={t('platformAdmin.supportReasonPlaceholder')}
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-foreground">
                {t('platformAdmin.supportAccessLevel')}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={accessLevel === 'read_only' ? 'default' : 'outline'}
                  onClick={() => setAccessLevel('read_only')}
                >
                  {t('platformAdmin.readOnly')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={accessLevel === 'support_write' ? 'default' : 'outline'}
                  onClick={() => setAccessLevel('support_write')}
                >
                  {t('platformAdmin.supportWrite')}
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedTenant(null)}
            >
              {t('platformAdmin.cancel')}
            </Button>
            <Button
              size="sm"
              disabled={submitting || supportReason.trim().length < 5}
              onClick={handleStartSupportSession}
            >
              {submitting && <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />}
              <span>{t('platformAdmin.startSession')}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
