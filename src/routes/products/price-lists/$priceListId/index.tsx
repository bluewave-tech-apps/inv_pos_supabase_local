/**
 * Price List Details & Version Management Route
 * Route: /products/price-lists/$priceListId/
 * Feature: 012-price-list-engine
 */

import React, { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { formatLocaleDateTime } from '@/lib/i18n/format'
import {
  Archive,
  ArrowLeft,
  BadgePercent,
  Layers,
  FileSpreadsheet,
  History,
  Power,
  PowerOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import {
  PriceListToggleStatusModal,
  type PriceListLifecycleAction,
} from '@/modules/pricing/components/PriceListToggleStatusModal'
import { VersionManagerDrawer } from '@/modules/pricing/components/VersionManagerDrawer'
import { ScreenGuard, PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  activatePriceListServerFn,
  archivePriceListServerFn,
  deactivatePriceListServerFn,
  getPriceListByIdServerFn,
} from '@/modules/pricing/api/price-lists.api'
import {
  listVersionsByPriceListServerFn,
  createDraftVersionServerFn,
  cloneVersionServerFn,
  submitVersionForApprovalServerFn,
  approveVersionServerFn,
  rejectVersionServerFn,
  publishVersionServerFn,
  retireVersionServerFn,
  getVersionHistoryServerFn,
} from '@/modules/pricing/api/price-versions.api'
import type {
  PriceListDTO,
  PriceListVersionDTO,
  PriceListVersionHistoryDTO,
} from '@/modules/pricing/types/pricing.types'

export const Route = createFileRoute('/products/price-lists/$priceListId/')({
  component: PriceListDetailsRouteComponent,
})

function PriceListDetailsRouteComponent() {
  return (
    <ScreenGuard screenKey="products.price_lists.details">
      <PriceListDetailsContent />
    </ScreenGuard>
  )
}

function PriceListDetailsContent() {
  const { t, i18n } = useTranslation('pricing')
  const { priceListId } = Route.useParams()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [priceList, setPriceList] = useState<PriceListDTO | null>(null)
  const [versions, setVersions] = useState<PriceListVersionDTO[]>([])
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)
  const [history, setHistory] = useState<PriceListVersionHistoryDTO[]>([])
  const [activeTab, setActiveTab] = useState<'VERSIONS' | 'HISTORY'>('VERSIONS')
  const [isLoading, setIsLoading] = useState(true)
  const [lifecycleAction, setLifecycleAction] = useState<PriceListLifecycleAction | null>(null)
  const [isLifecyclePending, setIsLifecyclePending] = useState(false)
  const [lifecycleError, setLifecycleError] = useState<string | null>(null)

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [pl, vList, hist] = await Promise.all([
        getPriceListByIdServerFn({ data: { id: priceListId } }),
        listVersionsByPriceListServerFn({ data: { priceListId } }),
        getVersionHistoryServerFn({ data: { priceListId } }),
      ])
      setPriceList(pl)
      setVersions(vList)
      setHistory(hist)
      if (vList.length > 0 && !selectedVersionId) {
        setSelectedVersionId(vList[0].id)
      }
    } catch (err) {
      console.error('Failed to load price list details:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [priceListId])

  const handleCreateDraft = async (data: { effectiveFrom: string; notes?: string }) => {
    await createDraftVersionServerFn({
      data: {
        priceListId,
        currencyId: 1,
        effectiveFrom: data.effectiveFrom,
        notes: data.notes,
        taxInclusive: false,
      },
    })
    await loadData()
  }

  const handleCloneVersion = async (sourceVersionId: string, notes?: string) => {
    await cloneVersionServerFn({
      data: {
        priceListId,
        sourceVersionId,
        notes,
      },
    })
    await loadData()
  }

  const handleSubmitVersion = async (versionId: string, notes: string) => {
    await submitVersionForApprovalServerFn({
      data: { versionId, notes },
    })
    await loadData()
  }

  const handleApproveVersion = async (versionId: string, notes?: string) => {
    await approveVersionServerFn({
      data: { versionId, approvalNotes: notes },
    })
    await loadData()
  }

  const handleRejectVersion = async (versionId: string, reason: string) => {
    await rejectVersionServerFn({
      data: { versionId, rejectionReason: reason },
    })
    await loadData()
  }

  const handlePublishVersion = async (versionId: string) => {
    await publishVersionServerFn({
      data: { versionId },
    })
    await loadData()
  }

  const handleRetireVersion = async (versionId: string) => {
    await retireVersionServerFn({
      data: { versionId },
    })
    await loadData()
  }

  const handleConfirmLifecycleAction = async () => {
    if (!priceList || !lifecycleAction) return
    setLifecycleError(null)
    setIsLifecyclePending(true)
    try {
      if (lifecycleAction === 'enable') {
        await activatePriceListServerFn({ data: { id: priceList.id } })
        toast({
          title: t('routes.details.enabledToastTitle'),
          description: t('routes.details.enabledToastDesc', {
            name: priceList.name,
            code: priceList.code,
          }),
        })
      } else if (lifecycleAction === 'disable') {
        await deactivatePriceListServerFn({ data: { id: priceList.id } })
        toast({
          title: t('routes.details.disabledToastTitle'),
          description: t('routes.details.disabledToastDesc', {
            name: priceList.name,
            code: priceList.code,
          }),
        })
      } else {
        await archivePriceListServerFn({ data: { id: priceList.id } })
        toast({
          title: t('routes.details.archivedToastTitle'),
          description: t('routes.details.archivedToastDesc', {
            name: priceList.name,
            code: priceList.code,
          }),
        })
      }
      queryClient.invalidateQueries({ queryKey: ['pricing'] })
      queryClient.invalidateQueries({ queryKey: ['sales-channels'] })
      setLifecycleAction(null)
      await loadData()
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('routes.details.operationFailed')
      setLifecycleError(msg)
      toast({
        title: t('routes.details.updateFailedTitle'),
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setIsLifecyclePending(false)
    }
  }

  if (isLoading || !priceList) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        {t('routes.details.loading')}
      </div>
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Navigation */}
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs">
          <Link to="/products/price-lists">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /> {t('routes.details.backToLists')}
          </Link>
        </Button>
      </div>

      {/* Price List Header Card */}
      <Card>
        <CardHeader className="p-6 pb-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <CardTitle className="text-2xl font-bold flex items-center gap-2">
                  <BadgePercent className="h-6 w-6 text-primary" />
                  {priceList.name}
                </CardTitle>
                <Badge variant="outline" className="font-mono text-xs">
                  {priceList.code}
                </Badge>
                <Badge variant="secondary" className="text-xs">
                  {t(`types.${priceList.type}`, { defaultValue: priceList.type })}
                </Badge>
                {priceList.status === 'ACTIVE' ? (
                  <Badge className="bg-emerald-600 text-white text-xs">
                    {t('routes.details.statusActive')}
                  </Badge>
                ) : priceList.status === 'ARCHIVED' ? (
                  <Badge variant="secondary" className="text-xs">
                    {t('routes.details.statusArchived')}
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="text-xs border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                  >
                    {t('routes.details.statusDisabled')}
                  </Badge>
                )}
                {priceList.currencyCode && (
                  <Badge variant="outline" className="font-mono text-xs">
                    {priceList.currencyCode}
                  </Badge>
                )}
              </div>
              {priceList.description && (
                <p className="text-sm text-muted-foreground mt-1">{priceList.description}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {priceList.status === 'ACTIVE' ? (
                <PermissionGate permission="products.price_list.deactivate">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-amber-700 dark:text-amber-300 border-amber-300/70 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                    onClick={() => {
                      setLifecycleError(null)
                      setLifecycleAction('disable')
                    }}
                  >
                    <PowerOff className="h-4 w-4" />
                    {t('routes.details.disableBtn')}
                  </Button>
                </PermissionGate>
              ) : (
                <PermissionGate permission="products.price_list.activate">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-emerald-700 dark:text-emerald-300 border-emerald-300/70 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    onClick={() => {
                      setLifecycleError(null)
                      setLifecycleAction('enable')
                    }}
                  >
                    <Power className="h-4 w-4" />
                    {t('routes.details.enableBtn')}
                  </Button>
                </PermissionGate>
              )}

              {priceList.status !== 'ARCHIVED' && (
                <PermissionGate permission="products.price_list.archive">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-rose-600 dark:text-rose-400"
                    onClick={() => {
                      setLifecycleError(null)
                      setLifecycleAction('archive')
                    }}
                  >
                    <Archive className="h-4 w-4" />
                    {t('routes.details.archiveBtn')}
                  </Button>
                </PermissionGate>
              )}

              <PermissionGate permission="products.price_list.items.view">
                <Link
                  to="/products/price-lists/$priceListId/items"
                  params={{ priceListId: priceList.id }}
                >
                  <Button className="gap-1.5">
                    <FileSpreadsheet className="h-4 w-4" />
                    {t('routes.details.manageItemsBtn')}
                  </Button>
                </Link>
              </PermissionGate>
            </div>
          </div>
        </CardHeader>
        <CardContent className="px-6 pb-4">
          <div className="flex gap-4 border-b text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('VERSIONS')}
              className={`pb-2 flex items-center gap-1.5 transition-colors ${
                activeTab === 'VERSIONS'
                  ? 'border-b-2 border-primary text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Layers className="h-4 w-4" /> {t('routes.details.tabVersions', { count: versions.length })}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('HISTORY')}
              className={`pb-2 flex items-center gap-1.5 transition-colors ${
                activeTab === 'HISTORY'
                  ? 'border-b-2 border-primary text-primary font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <History className="h-4 w-4" /> {t('routes.details.tabHistory', { count: history.length })}
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Tab Contents */}
      {activeTab === 'VERSIONS' ? (
        <VersionManagerDrawer
          priceListId={priceList.id}
          priceListName={priceList.name}
          versions={versions}
          selectedVersionId={selectedVersionId}
          onSelectVersion={setSelectedVersionId}
          onCreateDraft={handleCreateDraft}
          onCloneVersion={handleCloneVersion}
          onSubmitVersion={handleSubmitVersion}
          onApproveVersion={handleApproveVersion}
          onRejectVersion={handleRejectVersion}
          onPublishVersion={handlePublishVersion}
          onRetireVersion={handleRetireVersion}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              {t('routes.details.historyTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                {t('routes.details.historyEmpty')}
              </p>
            ) : (
              <div className="space-y-3">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 rounded-lg border bg-muted/30 flex items-start justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-semibold">
                        <Badge variant="outline" className="text-[10px]">
                          {t(`auditActions.${h.action}`, { defaultValue: h.action })}
                        </Badge>
                        {h.notes || t('common.actionRecorded')}
                      </div>
                      {h.actorEmployeeName && (
                        <p className="text-muted-foreground text-[11px] mt-0.5">
                          {t('common.byPrefix', { name: h.actorEmployeeName })}
                        </p>
                      )}
                    </div>
                    <div className="text-muted-foreground font-mono text-[11px] shrink-0">
                      {formatLocaleDateTime(h.createdAt, i18n.language)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <PriceListToggleStatusModal
        open={Boolean(lifecycleAction)}
        priceList={priceList}
        action={lifecycleAction}
        isPending={isLifecyclePending}
        errorMessage={lifecycleError}
        onClose={() => setLifecycleAction(null)}
        onConfirm={handleConfirmLifecycleAction}
      />
    </div>
  )
}
