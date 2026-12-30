import React, { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Warehouse } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { Button } from '@/components/ui/button'
import {
  getAdminTerminalDetailServerFn,
  getTerminalAdminLookupsServerFn,
  setTerminalWarehousesServerFn,
} from '@/modules/pos/api/pos-terminals.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosWarehouseAssignmentPanel } from '@/modules/pos/components/admin/PosWarehouseAssignmentPanel'

export const Route = createFileRoute('/pos/admin/terminals/$terminalId/warehouses')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.terminalWarehousesTitle'),
      description: i18n.t('pos:adminSeo.terminalWarehousesDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: TerminalWarehousesPage,
})

function TerminalWarehousesPage() {
  const { t } = useTranslation('pos')
  const { terminalId } = Route.useParams()
  const queryClient = useQueryClient()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState(false)

  const { data: terminal, isLoading: loadingTerminal } = useQuery({
    queryKey: ['pos-admin-terminal', terminalId],
    queryFn: () => getAdminTerminalDetailServerFn({ data: { terminalId } }),
  })

  const { data: lookups, isLoading: loadingLookups } = useQuery({
    queryKey: ['pos-terminal-admin-lookups'],
    queryFn: () => getTerminalAdminLookupsServerFn(),
  })

  const eligibleWarehouses = useMemo(() => {
    if (!terminal || !lookups) return []
    const storeLinks = lookups.storeWarehouses.filter((sw) => sw.storeId === terminal.storeId)
    const serviceLinks = lookups.serviceBranches.filter(
      (sb) => sb.branchId === terminal.branchId
    )
    const allowedIds = new Set([
      ...storeLinks.map((sw) => sw.warehouseId),
      ...serviceLinks.map((sb) => sb.warehouseId),
    ])

    if (storeLinks.length > 0) {
      return lookups.warehouses.filter((w) => allowedIds.has(w.id))
    }
    return lookups.warehouses.filter(
      (w) => w.branchId === terminal.branchId || allowedIds.has(w.id)
    )
  }, [lookups, terminal])

  const saveMutation = useMutation({
    mutationFn: (
      warehouses: Array<{
        warehouseId: string
        isDefault: boolean
        canSell: boolean
        canReturn: boolean
        priority: number
        isActive: boolean
      }>
    ) =>
      setTerminalWarehousesServerFn({
        data: { terminalId, warehouses },
      }),
    onSuccess: async () => {
      setSavedNotice(true)
      setErrorMessage(null)
      await queryClient.invalidateQueries({ queryKey: ['pos-admin-terminal', terminalId] })
    },
    onError: (err) => {
      setSavedNotice(false)
      setErrorMessage(
        err instanceof Error
          ? err.message
          : t('adminRoutes.terminals.warehousesSaveErrorFallback')
      )
    },
  })

  return (
    <ScreenGuard screenKey="pos.admin.terminals.warehouses">
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/pos/admin/terminals/$terminalId" params={{ terminalId }}>
              <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
              {t('adminRoutes.common.terminalDetail')}
            </Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Warehouse className="h-5 w-5 text-amber-400" />
              {terminal
                ? t('adminRoutes.terminals.warehousesTitleWithCode', {
                    code: terminal.terminalCode,
                  })
                : t('adminRoutes.terminals.warehousesTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t('adminRoutes.terminals.warehousesSubtitle')}
            </p>
          </div>
        </div>

        {savedNotice && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
            {t('adminRoutes.terminals.warehousesSaved')}
          </div>
        )}

        {loadingTerminal || loadingLookups || !terminal ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            {t('adminRoutes.terminals.loadingWarehouses')}
          </div>
        ) : (
          <PosWarehouseAssignmentPanel
            terminal={terminal}
            eligibleWarehouses={eligibleWarehouses}
            isSaving={saveMutation.isPending}
            errorMessage={errorMessage}
            onSave={async (rows) => {
              await saveMutation.mutateAsync(rows)
            }}
          />
        )}
      </div>
    </ScreenGuard>
  )
}

