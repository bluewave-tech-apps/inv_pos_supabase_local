import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import {
  listWarehousesServerFn,
  listWarehouseZonesServerFn,
  listWarehouseZoneTypesServerFn,
  createWarehouseZoneServerFn,
} from '@/modules/warehouse/api/warehouse.server'

export const Route = createFileRoute('/lookups/warehouse/zones')({
  component: WarehouseZonesPage,
})

interface ZoneRecord {
  id: string
  warehouseId: string
  warehouseName: string
  zoneTypeId: number
  zoneTypeName: string
  code: string
  name: string
  description?: string | null
  isActive: boolean
}

function WarehouseZonesPage() {
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('')
  const [zoneTypes, setZoneTypes] = useState<any[]>([])
  const [data, setData] = useState<ZoneRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    warehouseId: '',
    zoneTypeId: 1,
    code: '',
    name: '',
    description: '',
    isActive: true,
  })

  const loadData = async (warehouseId?: string) => {
    setIsLoading(true)
    try {
      const [whList, types] = await Promise.all([
        listWarehousesServerFn({}),
        listWarehouseZoneTypesServerFn({ data: true }),
      ])

      setWarehouses(whList)
      setZoneTypes(types)

      const wId = warehouseId || (whList.length > 0 ? whList[0].id : '')
      setSelectedWarehouseId(wId)

      if (wId) {
        const zones = await listWarehouseZonesServerFn({ data: wId })
        setData(zones)
      } else {
        setData([])
      }
    } catch (err: any) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleWarehouseFilterChange = async (wId: string) => {
    setSelectedWarehouseId(wId)
    setIsLoading(true)
    try {
      const zones = await listWarehouseZonesServerFn({ data: wId })
      setData(zones)
    } catch (err) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleOpenCreate = () => {
    setFormData({
      warehouseId: selectedWarehouseId,
      zoneTypeId: zoneTypes[0]?.id ?? 1,
      code: '',
      name: '',
      description: '',
      isActive: true,
    })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createWarehouseZoneServerFn({
        data: {
          warehouseId: formData.warehouseId,
          zoneTypeId: Number(formData.zoneTypeId),
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          description: formData.description ? formData.description.trim() : null,
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData(formData.warehouseId)
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create warehouse zone')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<ZoneRecord>[] = [
    {
      header: 'Zone Code',
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: 'Zone Name',
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: 'Facility',
      accessorKey: 'warehouseName',
      sortable: true,
    },
    {
      header: 'Functional Type',
      accessorKey: 'zoneTypeName',
      sortable: true,
      cell: (item) => (
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {item.zoneTypeName}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title="Warehouse Zones"
        description="Functional operational sections established inside physical warehouse facilities."
        breadcrumbs={[
          { label: 'Lookups', href: '/lookups' },
          { label: 'Warehouse' },
          { label: 'Warehouse Zones' },
        ]}
        actionLabel="New Zone"
        onAction={handleOpenCreate}
      />

      {/* Warehouse Selector Filter */}
      <div className="flex items-center gap-3 bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Filter by Warehouse Facility:
        </label>
        <select
          value={selectedWarehouseId}
          onChange={(e) => handleWarehouseFilterChange(e.target.value)}
          className="flex h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs min-w-56"
        >
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.warehouseCode})
            </option>
          ))}
        </select>
      </div>

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder="Search zones by code, name, or functional type..."
        searchFields={['code', 'name', 'zoneTypeName']}
        onCreateNew={handleOpenCreate}
        createButtonLabel="Add Zone"
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title="Create Warehouse Zone"
        description="Establish an operational zone strictly isolated within the target warehouse facility."
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Create Zone"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Warehouse Facility <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.warehouseId}
              onChange={(e) => setFormData({ ...formData, warehouseId: e.target.value })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.warehouseCode})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Zone Code <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. ZN-RECEIVE-01"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                required
                className="font-mono text-xs uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Functional Zone Type <span className="text-rose-500">*</span>
              </label>
              <select
                value={formData.zoneTypeId}
                onChange={(e) => setFormData({ ...formData, zoneTypeId: Number(e.target.value) })}
                className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
              >
                {zoneTypes.map((zt) => (
                  <option key={zt.id} value={zt.id}>
                    {zt.name} ({zt.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Zone Name <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Inbound Dock & QA Receiving Bay"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <Input
              type="text"
              placeholder="Operational capacity, temperature range, or staging limits..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="zone-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="zone-active" className="text-xs text-slate-700 dark:text-slate-300">
              Active operational zone
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

