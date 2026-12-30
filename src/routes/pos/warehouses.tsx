import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Warehouse, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'
import { usePosOperatorStore } from '@/modules/pos/stores/pos-operator.store'
import { listPOSTerminalsServerFn } from '@/modules/pos/api/pos-checkout.api'
import { getAdminTerminalDetailServerFn } from '@/modules/pos/api/pos-terminals.api'

export const Route = createFileRoute('/pos/warehouses')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.warehousesTitle'),
      description: i18nInstance.t('pos:opsSeo.warehousesDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosWarehousesSwitchPage,
})

function PosWarehousesSwitchPage() {
  const { t } = useTranslation('pos')
  const {
    selectedTerminalId,
    selectedSessionId,
    selectedWarehouseId,
    setTerminalSession,
  } = usePOSCartStore()
  const { setActiveWarehouseId } = usePosOperatorStore()

  const { data: terminals = [] } = useQuery({
    queryKey: ['pos-terminals-wh'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
  })

  const activeTerminalSummary =
    terminals.find((term) => term.id === selectedTerminalId) ?? terminals[0] ?? null
  const terminalId = selectedTerminalId || activeTerminalSummary?.id || ''

  const { data: terminalDetail, isLoading } = useQuery({
    queryKey: ['pos-terminal-detail-wh', terminalId],
    enabled: Boolean(terminalId),
    queryFn: () => getAdminTerminalDetailServerFn({ data: { terminalId } }),
  })

  const currentWhId =
    selectedWarehouseId || terminalDetail?.assignedWarehouseId || ''

  const handleSelectWarehouse = (whId: string) => {
    setTerminalSession({
      terminalId,
      sessionId: selectedSessionId || activeTerminalSummary?.activeSessionId || null,
      warehouseId: whId,
    })
    setActiveWarehouseId(whId)
  }

  return (
    <ScreenGuard screenKey="pos.ops.warehouses">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('opsRoutes.nav.terminal')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Warehouse className="h-5 w-5 text-primary" />
                {t('opsRoutes.warehouses.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.warehouses.policySummary', {
                  warehousePolicy: terminalDetail?.warehouseSelectionPolicy || 'DEFAULT_ONLY',
                  stockPolicy: terminalDetail?.inventoryAvailabilityPolicy || 'BLOCK',
                })}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/catalog">{t('opsRoutes.warehouses.openCatalog')}</Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
            {t('opsRoutes.warehouses.loading')}
          </div>
        ) : !terminalDetail ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            {t('opsRoutes.warehouses.noTerminal')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {((terminalDetail.warehouses ?? []).length > 0
              ? (terminalDetail.warehouses ?? [])
              : [
                  {
                    id: 'default',
                    warehouseId: terminalDetail.assignedWarehouseId,
                    warehouseName: terminalDetail.assignedWarehouseName || t('opsRoutes.warehouses.defaultWarehouse'),
                    warehouseCode: '',
                    isDefault: true,
                    canSell: true,
                    canReturn: true,
                    priority: 1,
                    isActive: true,
                  },
                ]
            ).map((wh) => {
              const isSelected = currentWhId === wh.warehouseId
              return (
                <Card key={wh.warehouseId} className={isSelected ? 'border-primary' : ''}>
                  <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-base">{wh.warehouseName}</CardTitle>
                    <div className="flex gap-1.5">
                      {wh.isDefault && <Badge>{t('opsRoutes.warehouses.defaultBadge')}</Badge>}
                      {isSelected && (
                        <Badge variant="outline" className="border-emerald-500 text-emerald-600">
                          <CheckCircle2 className="h-3 w-3 me-1" /> {t('opsRoutes.warehouses.activeBadge')}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      {t('opsRoutes.warehouses.capabilities', {
                        priority: wh.priority,
                        canSell: wh.canSell ? t('opsRoutes.warehouses.yes') : t('opsRoutes.warehouses.no'),
                        canReturn: wh.canReturn ? t('opsRoutes.warehouses.yes') : t('opsRoutes.warehouses.no'),
                      })}
                    </p>
                    <Button
                      size="sm"
                      variant={isSelected ? 'secondary' : 'default'}
                      disabled={!wh.canSell || isSelected}
                      onClick={() => handleSelectWarehouse(wh.warehouseId)}
                    >
                      {isSelected
                        ? t('opsRoutes.warehouses.activeButton')
                        : t('opsRoutes.warehouses.switchButton')}
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </ScreenGuard>
  )
}
