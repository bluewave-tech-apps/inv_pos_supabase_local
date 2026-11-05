/**
 * Comprehensive 8-Tab Inventory Item Detail & Multi-Warehouse Governance Route
 * Feature: 006-inventory-items-tracking (T020, T027, T034, T041, T063, T070)
 */

import React, { useState } from 'react'
import { createFileRoute, Link, useParams } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  Package,
  Layers,
  ArrowLeft,
  Building2,
  TrendingDown,
  Thermometer,
  QrCode,
  Barcode,
  FileText,
  History,
  Archive,
  CheckCircle2,
  AlertTriangle,
  Info,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import {
  useInventoryItemQuery,
  useArchiveInventoryItemMutation,
  useUpdateInventoryItemMutation,
} from '@/modules/inventory/queries/useInventoryItems'
import { WarehouseAssignmentMatrix } from '@/modules/inventory/components/WarehouseAssignmentMatrix'
import { ReorderPolicyEditor } from '@/modules/inventory/components/ReorderPolicyEditor'
import { StorageConstraintModal } from '@/modules/inventory/components/StorageConstraintModal'
import { TrackingPolicySettings } from '@/modules/inventory/components/TrackingPolicySettings'
import { BatchRegistryTable } from '@/modules/inventory/components/BatchRegistryTable'
import { SerialRegistryTable } from '@/modules/inventory/components/SerialRegistryTable'
import { ComplianceDocumentList } from '@/modules/inventory/components/ComplianceDocumentList'
import { InventoryAuditHistoryTable } from '@/modules/inventory/components/InventoryAuditHistoryTable'
import type { InventoryItemStatus } from '@/modules/inventory/schemas/inventory-item.schema'

export const Route = createFileRoute('/inventory/$itemId')({
  component: InventoryItemDetailPage,
})

type ActiveTab =
  | 'general'
  | 'warehouses'
  | 'reorder'
  | 'storage'
  | 'tracking'
  | 'batches'
  | 'serials'
  | 'documents'
  | 'audit'

function InventoryItemDetailPage() {
  const { t } = useTranslation()
  const { itemId } = useParams({ from: '/inventory/$itemId' })
  const { data: item, isLoading, error } = useInventoryItemQuery(itemId)
  const [activeTab, setActiveTab] = useState<ActiveTab>('general')
  const [isEditingDescription, setIsEditingDescription] = useState(false)
  const [descriptionValue, setDescriptionValue] = useState('')

  const archiveMutation = useArchiveInventoryItemMutation()
  const updateMutation = useUpdateInventoryItemMutation()

  if (isLoading) {
    return (
      <div className="p-12 text-center text-sm text-slate-400">
        {t('inventory.loadingItem', { id: itemId })}
      </div>
    )
  }

  if (error || !item) {
    return (
      <div className="p-12 text-center space-y-4">
        <Package className="h-12 w-12 text-destructive mx-auto opacity-50" />
        <h2 className="text-lg font-bold text-white">{t('inventory.notFoundTitle')}</h2>
        <p className="text-sm text-slate-400">
          {t('inventory.notFoundDesc')}
        </p>
        <Link to="/inventory">
          <Button variant="outline" size="sm">
            {t('inventory.backToCatalog')}
          </Button>
        </Link>
      </div>
    )
  }

  const handleArchive = async () => {
    const reason = prompt(t('inventory.archivePrompt', { code: item.inventoryCode }))
    if (reason === null) return

    try {
      await archiveMutation.mutateAsync({
        id: item.id,
        changeReason: reason || 'Manual archive request',
      })
    } catch (err) {
      alert(err instanceof Error ? err.message : t('inventory.archiveAlert'))
    }
  }

  const handleSaveDescription = async () => {
    try {
      await updateMutation.mutateAsync({
        id: item.id,
        description: descriptionValue,
        changeReason: 'Updated item description',
      })
      setIsEditingDescription(false)
    } catch (err) {
      alert(err instanceof Error ? err.message : t('inventory.updateDescError'))
    }
  }

  const getStatusBadge = (status: InventoryItemStatus) => {
    switch (status) {
      case 'ACTIVE':
        return <Badge className="bg-emerald-600 text-white">ACTIVE</Badge>
      case 'INACTIVE':
        return <Badge variant="secondary">INACTIVE</Badge>
      case 'ARCHIVED':
        return <Badge variant="destructive">ARCHIVED</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#222d42] pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to="/inventory"
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('inventory.backToDirectory')}
            </Link>
            <span className="text-slate-600">&bull;</span>
            <span className="text-xs font-mono text-slate-400">ID: {item.id}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-white font-mono">
              {item.inventoryCode}
            </h1>
            <span className="text-slate-300 font-medium">{item.variantName}</span>
            <AirtableBadge variant="blue" dot={false}>
              SKU: {item.sku}
            </AirtableBadge>
            {getStatusBadge(item.status)}
          </div>

          <p className="text-xs text-slate-400 mt-1">
            Bound 1:1 to Catalog Product &bull; Stock UOM:{' '}
            <strong className="text-slate-200">{item.stockUomCode}</strong> ({item.stockUomName})
          </p>
        </div>

        <div className="flex items-center gap-2">
          {item.status !== 'ARCHIVED' && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleArchive}
              disabled={archiveMutation.isPending}
              className="border-rose-900/50 text-rose-400 hover:bg-rose-950/30 text-xs h-8"
            >
              <Archive className="h-3.5 w-3.5 mr-1" />
              {t('inventory.archiveItem')}
            </Button>
          )}
        </div>
      </div>

      {/* Decoupling Governance Alert Note */}
      <div className="rounded-md border border-sky-900/40 bg-sky-950/20 px-3.5 py-2 text-xs text-sky-300 flex items-center gap-2">
        <Info className="h-4 w-4 shrink-0 text-sky-400" />
        <span>
          {t('inventory.architecturalConstraint')}
        </span>
      </div>

      {/* 8-Tab Navigation Bar */}
      <div className="flex overflow-x-auto border-b border-[#222d42] text-xs font-medium gap-1">
        <button
          onClick={() => setActiveTab('general')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'general'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Package className="h-3.5 w-3.5" />
          {t('inventory.tabs.general')}
        </button>

        <button
          onClick={() => setActiveTab('warehouses')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'warehouses'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          {t('inventory.tabs.warehouses')}
        </button>

        <button
          onClick={() => setActiveTab('reorder')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'reorder'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <TrendingDown className="h-3.5 w-3.5" />
          {t('inventory.tabs.reorder')}
        </button>

        <button
          onClick={() => setActiveTab('storage')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'storage'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Thermometer className="h-3.5 w-3.5" />
          {t('inventory.tabs.storage')}
        </button>

        <button
          onClick={() => setActiveTab('tracking')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'tracking'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <QrCode className="h-3.5 w-3.5" />
          {t('inventory.tabs.tracking')}
        </button>

        <button
          onClick={() => setActiveTab('batches')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'batches'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          {t('inventory.tabs.batches')}
        </button>

        <button
          onClick={() => setActiveTab('serials')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'serials'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Barcode className="h-3.5 w-3.5" />
          {t('inventory.tabs.serials')}
        </button>

        <button
          onClick={() => setActiveTab('documents')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'documents'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          {t('inventory.tabs.documents')}
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-1.5 px-3 py-2 border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'audit'
              ? 'border-amber-400 text-amber-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          {t('inventory.tabs.audit')}
        </button>
      </div>

      {/* Tab Panels */}
      <div className="pt-2">
        {/* Tab 1: General Info */}
        {activeTab === 'general' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Card className="md:col-span-2">
              <CardContent className="p-5 space-y-4">
                <h3 className="text-sm font-semibold text-white">{t('inventory.details.masterDetails')}</h3>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-slate-400 block mb-1">{t('inventory.details.code')}</span>
                    <span className="font-mono text-slate-200 font-medium">
                      {item.inventoryCode}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-1">{t('inventory.details.variant')}</span>
                    <span className="text-slate-200 font-medium">
                      {item.variantName}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-1">{t('inventory.details.stockUom')}</span>
                    <span className="text-slate-200 font-medium">
                      {item.stockUomName} ({item.stockUomCode})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-1">{t('inventory.details.status')}</span>
                    {getStatusBadge(item.status)}
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-1">{t('inventory.details.createdAt')}</span>
                    <span className="text-slate-300">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-1">{t('inventory.details.updatedAt')}</span>
                    <span className="text-slate-300">
                      {new Date(item.updatedAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#222d42]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-300">
                      {t('inventory.details.notes')}
                    </span>
                    {!isEditingDescription ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-xs text-amber-400"
                        onClick={() => {
                          setDescriptionValue(item.description ?? '')
                          setIsEditingDescription(true)
                        }}
                      >
                        {t('inventory.details.editNotes')}
                      </Button>
                    ) : (
                      <div className="flex gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 text-xs"
                          onClick={() => setIsEditingDescription(false)}
                        >
                          {t('inventory.details.cancel')}
                        </Button>
                        <Button
                          size="sm"
                          className="h-6 text-xs bg-amber-400 text-slate-950 font-semibold"
                          onClick={handleSaveDescription}
                          disabled={updateMutation.isPending}
                        >
                          {t('inventory.details.save')}
                        </Button>
                      </div>
                    )}
                  </div>

                  {isEditingDescription ? (
                    <textarea
                      rows={3}
                      className="w-full rounded-md border border-[#222d42] bg-[#0b0e14] p-2 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                      value={descriptionValue}
                      onChange={(e) => setDescriptionValue(e.target.value)}
                    />
                  ) : (
                    <p className="text-xs text-slate-400">
                      {item.description || t('inventory.details.noNotes')}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Quick Status / Tracking Snapshot */}
            <Card>
              <CardContent className="p-5 space-y-4">
                <h3 className="text-sm font-semibold text-white">{t('inventory.details.traceabilityTitle')}</h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{t('inventory.details.batchTracking')}</span>
                    {item.trackingPolicy?.isBatchTracked ? (
                      <Badge className="bg-emerald-600 text-white">{t('inventory.details.enabled')}</Badge>
                    ) : (
                      <Badge variant="outline">{t('inventory.details.disabled')}</Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{t('inventory.details.serialTracking')}</span>
                    {item.trackingPolicy?.isSerialTracked ? (
                      <Badge className="bg-emerald-600 text-white">{t('inventory.details.enabled')}</Badge>
                    ) : (
                      <Badge variant="outline">{t('inventory.details.disabled')}</Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{t('inventory.details.expiryTracking')}</span>
                    {item.trackingPolicy?.isExpiryTracked ? (
                      <Badge className="bg-emerald-600 text-white">{t('inventory.details.enabled')}</Badge>
                    ) : (
                      <Badge variant="outline">{t('inventory.details.disabled')}</Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{t('inventory.details.issueStrategy')}</span>
                    <Badge variant="secondary">
                      {item.trackingPolicy?.issueStrategy ?? 'FIFO'}
                    </Badge>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#222d42]">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs"
                    onClick={() => setActiveTab('tracking')}
                  >
                    {t('inventory.details.configurePolicy')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Tab 2: Warehouses */}
        {activeTab === 'warehouses' && (
          <WarehouseAssignmentMatrix inventoryItemId={item.id} />
        )}

        {/* Tab 3: Reorder Policies */}
        {activeTab === 'reorder' && (
          <ReorderPolicyEditor inventoryItemId={item.id} />
        )}

        {/* Tab 4: Storage Constraints */}
        {activeTab === 'storage' && (
          <StorageConstraintModal inventoryItemId={item.id} />
        )}

        {/* Tab 5: Tracking Policy Settings */}
        {activeTab === 'tracking' && (
          <TrackingPolicySettings
            inventoryItemId={item.id}
            initialPolicy={item.trackingPolicy}
          />
        )}

        {/* Tab 6: Batches & Lots */}
        {activeTab === 'batches' && (
          <BatchRegistryTable inventoryItemId={item.id} />
        )}

        {/* Tab 7: Serial Numbers */}
        {activeTab === 'serials' && (
          <SerialRegistryTable inventoryItemId={item.id} />
        )}

        {/* Tab 8: Compliance Documents */}
        {activeTab === 'documents' && (
          <ComplianceDocumentList inventoryItemId={item.id} />
        )}

        {/* Tab 9: Audit Trail */}
        {activeTab === 'audit' && (
          <InventoryAuditHistoryTable
            entityType="InventoryItem"
            entityId={item.id}
          />
        )}
      </div>
    </div>
  )
}
