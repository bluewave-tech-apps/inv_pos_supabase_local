/**
 * Store Details & Warehouse Routing Route
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState, useEffect } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  Store,
  Warehouse,
  ArrowLeft,
  Building2,
  Calendar,
  Phone,
  Mail,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Layers,
  History,
  Settings,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { useStore } from '@/modules/organization/hooks/useStores'
import {
  useStoreWarehouses,
  useAssignWarehouse,
  useUpdateAssignmentCapabilities,
  useDeactivateAssignment,
  useSetDefaultSources,
} from '@/modules/organization/hooks/useStoreWarehouses'
import { WarehouseAssignmentMatrix } from '@/modules/organization/components/WarehouseAssignmentMatrix'
import { DefaultSourcesSelector } from '@/modules/organization/components/DefaultSourcesSelector'
import { StoreAuditHistoryTab } from '@/modules/organization/components/StoreAuditHistoryTab'
import { listWarehousesServerFn } from '@/modules/warehouse/api/warehouse.server'
import type {
  AssignWarehouseInput,
  UpdateAssignmentCapabilitiesInput,
  SetDefaultSourcesInput,
} from '@/modules/organization/types/store-warehouse.types'

export const Route = createFileRoute('/lookups/organization/stores/$storeId')({
  component: StoreDetailPage,
})

function StoreDetailPage() {
  const { storeId } = Route.useParams()
  const navigate = useNavigate()

  const { data: store, isLoading: isStoreLoading, error: storeError } = useStore(storeId)
  const { data: assignments = [], isLoading: isWhLoading } = useStoreWarehouses(storeId)

  const [availableWarehouses, setAvailableWarehouses] = useState<
    Array<{
      id: string
      warehouseCode: string
      name: string
      isCentral: boolean
      branchName: string
    }>
  >([])

  const [activeTab, setActiveTab] = useState<
    'warehouses' | 'defaults' | 'info' | 'audit'
  >('warehouses')

  const assignMutation = useAssignWarehouse()
  const updateCapabilitiesMutation = useUpdateAssignmentCapabilities()
  const deactivateMutation = useDeactivateAssignment()
  const setDefaultSourcesMutation = useSetDefaultSources()

  useEffect(() => {
    // Load warehouses for assignment modal
    listWarehousesServerFn().then((res) => {
      if (Array.isArray(res)) {
        setAvailableWarehouses(
          res.map((w: any) => ({
            id: w.id.toString(),
            warehouseCode: w.warehouseCode,
            name: w.name,
            isCentral: Boolean(w.isCentral),
            branchName: w.branch?.name || 'Local Branch',
          }))
        )
      }
    }).catch(() => {})
  }, [])

  const handleAssign = async (data: AssignWarehouseInput) => {
    await assignMutation.mutateAsync(data)
  }

  const handleUpdateCapabilities = async (
    id: string,
    data: UpdateAssignmentCapabilitiesInput
  ) => {
    await updateCapabilitiesMutation.mutateAsync({ id, storeId, data })
  }

  const handleDeactivate = async (id: string) => {
    if (window.confirm('Are you sure you want to deactivate this warehouse link?')) {
      await deactivateMutation.mutateAsync({ id, storeId })
    }
  }

  const handleSetDefaults = async (data: SetDefaultSourcesInput) => {
    await setDefaultSourcesMutation.mutateAsync(data)
  }

  if (isStoreLoading) {
    return (
      <div className="p-8 text-center text-sm text-zinc-500">
        Loading store details...
      </div>
    )
  }

  if (storeError || !store) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-sm font-semibold text-red-600">
          Store not found or failed to load.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate({ to: '/lookups/organization/stores' })}
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to Stores
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      {/* Back button and Header */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: '/lookups/organization/stores' })}
          className="text-xs text-zinc-500 mb-2 -ml-2"
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
          Back to Stores Directory
        </Button>

        <LookupPageHeader
          title={`${store.name} (${store.storeCode})`}
          description={`Branch: ${store.branchCode} - ${store.branchName} • Type: ${store.storeType} • Base Currency: ${store.currencyCode}`}
          breadcrumbs={[
            { label: 'Lookups', href: '/lookups' },
            { label: 'Organization', href: '/lookups' },
            { label: 'Stores', href: '/lookups/organization/stores' },
            { label: store.storeCode },
          ]}
        />
      </div>

      {/* Store Quick Stats Card */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Operational Status
          </span>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                store.isActive
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              {store.isActive ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              {store.isActive ? 'Active Outlet' : 'Inactive Outlet'}
            </span>
            {store.isDefault && (
              <span className="text-[10px] px-2 py-0.5 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-semibold rounded">
                Branch Default
              </span>
            )}
          </div>
        </div>

        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Linked Facilities
          </span>
          <div className="mt-1 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              {assignments.length}
            </span>
            <span className="text-xs text-zinc-500">warehouses</span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Default Sales Source
          </span>
          <p className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {store.defaultSalesWarehouseName || (
              <span className="text-amber-500 text-xs">Not Configured</span>
            )}
          </p>
        </div>

        <div className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
          <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            Contact
          </span>
          <p className="mt-1 text-xs text-zinc-700 dark:text-zinc-300 truncate">
            {store.phone || store.email || 'No contact details'}
          </p>
        </div>
      </div>

      {/* Tabs Header */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-6 text-sm">
        <button
          onClick={() => setActiveTab('warehouses')}
          className={`pb-2.5 font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === 'warehouses'
              ? 'border-b-2 border-purple-600 text-purple-600 dark:text-purple-400'
              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
          }`}
        >
          <Layers className="h-4 w-4" />
          Warehouse Routing Matrix
        </button>
        <button
          onClick={() => setActiveTab('defaults')}
          className={`pb-2.5 font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === 'defaults'
              ? 'border-b-2 border-purple-600 text-purple-600 dark:text-purple-400'
              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
          }`}
        >
          <Building2 className="h-4 w-4" />
          Default Operational Sources
        </button>
        <button
          onClick={() => setActiveTab('info')}
          className={`pb-2.5 font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === 'info'
              ? 'border-b-2 border-purple-600 text-purple-600 dark:text-purple-400'
              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
          }`}
        >
          <Settings className="h-4 w-4" />
          Profile & Policies
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`pb-2.5 font-semibold transition-colors flex items-center gap-1.5 ${
            activeTab === 'audit'
              ? 'border-b-2 border-purple-600 text-purple-600 dark:text-purple-400'
              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300'
          }`}
        >
          <History className="h-4 w-4" />
          Audit History
        </button>
      </div>

      {/* Tab 1: Warehouse Matrix */}
      {activeTab === 'warehouses' && (
        <WarehouseAssignmentMatrix
          storeId={store.id}
          storeName={store.name}
          assignments={assignments}
          availableWarehouses={availableWarehouses}
          isLoading={isWhLoading}
          onAssign={handleAssign}
          onUpdateCapabilities={handleUpdateCapabilities}
          onDeactivate={handleDeactivate}
        />
      )}

      {/* Tab 2: Default Operational Sources */}
      {activeTab === 'defaults' && (
        <DefaultSourcesSelector
          storeId={store.id}
          assignments={assignments}
          onSaveDefaults={handleSetDefaults}
          isLoading={setDefaultSourcesMutation.isPending}
        />
      )}

      {/* Tab 2: Store Info & Policies */}
      {activeTab === 'info' && (
        <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-6 space-y-6">
          <div>
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
              Store Master Details
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-zinc-500">Store Code:</span>
                <p className="font-mono font-medium mt-0.5">{store.storeCode}</p>
              </div>
              <div>
                <span className="text-zinc-500">Legal Operating Branch:</span>
                <p className="font-medium mt-0.5">
                  {store.branchCode} - {store.branchName}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">Store Classification:</span>
                <p className="font-medium mt-0.5">{store.storeType}</p>
              </div>
              <div>
                <span className="text-zinc-500">Default Currency:</span>
                <p className="font-medium mt-0.5">{store.currencyCode}</p>
              </div>
              <div className="col-span-full">
                <span className="text-zinc-500">Description:</span>
                <p className="font-medium mt-0.5 text-zinc-700 dark:text-zinc-300">
                  {store.description || 'No description provided.'}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
              Operational Sales Flags
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-zinc-500">POS Checkout:</span>
                <p className="font-semibold text-emerald-600 mt-0.5">
                  {store.allowPosSales ? 'Enabled' : 'Disabled'}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">Online Orders:</span>
                <p className="font-semibold text-purple-600 mt-0.5">
                  {store.allowOnlineOrders ? 'Enabled' : 'Disabled'}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">Customer Returns:</span>
                <p className="font-semibold text-amber-600 mt-0.5">
                  {store.allowReturns ? 'Allowed' : 'Disabled'}
                </p>
              </div>
              <div>
                <span className="text-zinc-500">Negative Stock:</span>
                <p
                  className={`font-semibold mt-0.5 ${
                    store.allowNegativeStock ? 'text-red-500' : 'text-zinc-600'
                  }`}
                >
                  {store.allowNegativeStock ? 'Permitted' : 'Strict Zero-Floor'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Audit History */}
      {activeTab === 'audit' && (
        <StoreAuditHistoryTab storeId={store.id} />
      )}
    </div>
  )
}
