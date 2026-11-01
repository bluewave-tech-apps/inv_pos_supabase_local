import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Thermometer,
  Droplets,
  Sliders,
  Settings2,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import {
  listStorageConditionsServerFn,
  createStorageConditionServerFn,
  listWarehousesServerFn,
  listWarehouseStorageConditionsServerFn,
  configureStorageConditionServerFn,
} from '@/modules/warehouse/api/warehouse.server'

export const Route = createFileRoute('/lookups/warehouse/storage-conditions')({
  component: StorageConditionsPage,
})

interface StorageConditionRecord {
  id: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
}

function StorageConditionsPage() {
  const [data, setData] = useState<StorageConditionRecord[]>([])
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('')
  const [facilityConditions, setFacilityConditions] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState<'standards' | 'thresholds'>('standards')
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Standard condition create form
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    isActive: true,
  })

  // Facility condition configure form
  const [isConfigDialogOpen, setIsConfigDialogOpen] = useState(false)
  const [configForm, setConfigForm] = useState({
    storageConditionId: 1,
    minTemperature: '',
    maxTemperature: '',
    minHumidity: '',
    maxHumidity: '',
    notes: '',
  })

  const loadData = async (wId?: string) => {
    setIsLoading(true)
    try {
      const [conditions, whList] = await Promise.all([
        listStorageConditionsServerFn({}),
        listWarehousesServerFn({}),
      ])

      setData(conditions)
      setWarehouses(whList)

      const targetWhId = wId || (whList.length > 0 ? whList[0].id : '')
      setSelectedWarehouseId(targetWhId)

      if (targetWhId) {
        const facConds = await listWarehouseStorageConditionsServerFn({ data: targetWhId })
        setFacilityConditions(facConds)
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

  const handleWarehouseChange = async (wId: string) => {
    setSelectedWarehouseId(wId)
    setIsLoading(true)
    try {
      const facConds = await listWarehouseStorageConditionsServerFn({ data: wId })
      setFacilityConditions(facConds)
    } catch (err) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleOpenCreateStandard = () => {
    setFormData({ code: '', name: '', description: '', isActive: true })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmitStandard = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createStorageConditionServerFn({
        data: {
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          description: formData.description ? formData.description.trim() : null,
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData(selectedWarehouseId)
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create storage condition')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleOpenConfig = (condId?: number) => {
    const existing = facilityConditions.find((c) => c.storageConditionId === condId)
    setConfigForm({
      storageConditionId: condId || (data.length > 0 ? data[0].id : 1),
      minTemperature: existing?.minTemperature != null ? String(existing.minTemperature) : '',
      maxTemperature: existing?.maxTemperature != null ? String(existing.maxTemperature) : '',
      minHumidity: existing?.minHumidity != null ? String(existing.minHumidity) : '',
      maxHumidity: existing?.maxHumidity != null ? String(existing.maxHumidity) : '',
      notes: existing?.notes || '',
    })
    setFormError(null)
    setIsConfigDialogOpen(true)
  }

  const handleSubmitConfig = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      const minT = configForm.minTemperature ? Number(configForm.minTemperature) : null
      const maxT = configForm.maxTemperature ? Number(configForm.maxTemperature) : null
      const minH = configForm.minHumidity ? Number(configForm.minHumidity) : null
      const maxH = configForm.maxHumidity ? Number(configForm.maxHumidity) : null

      if (minT != null && maxT != null && minT > maxT) {
        throw new Error('Minimum temperature cannot exceed maximum temperature')
      }
      if (minH != null && maxH != null && minH > maxH) {
        throw new Error('Minimum humidity cannot exceed maximum humidity')
      }

      await configureStorageConditionServerFn({
        data: {
          warehouseId: selectedWarehouseId,
          storageConditionId: Number(configForm.storageConditionId),
          minTemperature: minT,
          maxTemperature: maxT,
          minHumidity: minH,
          maxHumidity: maxH,
          notes: configForm.notes ? configForm.notes.trim() : null,
        },
      })
      setIsConfigDialogOpen(false)
      loadData(selectedWarehouseId)
    } catch (err: any) {
      setFormError(err?.message || 'Failed to configure warehouse limits')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<StorageConditionRecord>[] = [
    {
      header: 'Code',
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: 'Standard Environment Name',
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: 'Description',
      accessorKey: 'description',
      cell: (item) => item.description || <span className="text-slate-400">—</span>,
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
        title="Environmental Storage Conditions"
        description="Standard environmental profiles and facility-specific temperature / humidity operating ranges."
        breadcrumbs={[
          { label: 'Lookups', href: '/lookups' },
          { label: 'Warehouse' },
          { label: 'Storage Conditions' },
        ]}
        actionLabel={activeTab === 'standards' ? 'New Standard' : 'Configure Facility Thresholds'}
        onAction={activeTab === 'standards' ? handleOpenCreateStandard : () => handleOpenConfig()}
      >
        <div className="flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-[#161d2c] text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('standards')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded font-medium transition-colors ${
              activeTab === 'standards'
                ? 'bg-white dark:bg-[#20293a] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Standard Profiles
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('thresholds')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded font-medium transition-colors ${
              activeTab === 'thresholds'
                ? 'bg-white dark:bg-[#20293a] text-amber-600 dark:text-amber-400 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Facility Thresholds
          </button>
        </div>
      </LookupPageHeader>

      {activeTab === 'standards' ? (
        <LookupDataTable
          columns={columns}
          data={data}
          isLoading={isLoading}
          searchPlaceholder="Search conditions by code or name..."
          searchFields={['code', 'name', 'description']}
          onCreateNew={handleOpenCreateStandard}
          createButtonLabel="Add Standard Profile"
        />
      ) : (
        <div className="space-y-4">
          {/* Warehouse Selector */}
          <div className="flex items-center justify-between bg-white dark:bg-[#121824] p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Facility:
              </label>
              <select
                value={selectedWarehouseId}
                onChange={(e) => handleWarehouseChange(e.target.value)}
                className="flex h-8 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs min-w-56"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.warehouseCode})
                  </option>
                ))}
              </select>
            </div>

            <Button
              size="sm"
              onClick={() => handleOpenConfig()}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-medium text-xs shadow-xs"
            >
              Configure Condition Limit
            </Button>
          </div>

          {/* Environmental Threshold Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {facilityConditions.length === 0 ? (
              <div className="col-span-full py-12 text-center text-xs text-slate-400 bg-white dark:bg-[#121824] rounded-xl border border-slate-200 dark:border-slate-800">
                No storage condition limits configured for this facility. Click "Configure Condition Limit" to set thresholds.
              </div>
            ) : (
              facilityConditions.map((fc) => (
                <div
                  key={fc.storageConditionId}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">
                        {fc.storageConditionCode}
                      </span>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {fc.storageConditionName}
                      </h4>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenConfig(fc.storageConditionId)}
                      className="h-6 text-[10px]"
                    >
                      Edit Limits
                    </Button>
                  </div>

                  <div className="space-y-2 pt-1 font-mono text-xs">
                    <div className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-[#161d2c] border border-slate-100 dark:border-slate-800">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <Thermometer className="h-3.5 w-3.5 text-rose-500" />
                        Temperature:
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {fc.minTemperature != null && fc.maxTemperature != null
                          ? `${fc.minTemperature}°C to ${fc.maxTemperature}°C`
                          : fc.minTemperature != null
                          ? `&ge; ${fc.minTemperature}°C`
                          : fc.maxTemperature != null
                          ? `&le; ${fc.maxTemperature}°C`
                          : 'Unrestricted'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-[#161d2c] border border-slate-100 dark:border-slate-800">
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <Droplets className="h-3.5 w-3.5 text-sky-500" />
                        Relative Humidity:
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {fc.minHumidity != null && fc.maxHumidity != null
                          ? `${fc.minHumidity}% to ${fc.maxHumidity}%`
                          : fc.minHumidity != null
                          ? `&ge; ${fc.minHumidity}%`
                          : fc.maxHumidity != null
                          ? `&le; ${fc.maxHumidity}%`
                          : 'Unrestricted'}
                      </span>
                    </div>
                  </div>

                  {fc.notes && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                      "{fc.notes}"
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal: Create Standard Storage Condition */}
      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title="Create Standard Storage Condition"
        description="Establish an environmental condition category across enterprise operations."
        onSubmit={handleSubmitStandard}
        isSubmitting={isSubmitting}
        submitLabel="Create Standard"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Condition Code <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. ULTRA_LOW_FREEZER"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Display Name <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Ultra-Low Deep Freeze (-80°C)"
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
              placeholder="Pharmaceutical, vaccine, or cryogenic requirements..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="sc-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="sc-active" className="text-xs text-slate-700 dark:text-slate-300">
              Active environmental standard
            </label>
          </div>
        </div>
      </LookupFormDialog>

      {/* Modal: Configure Facility Environmental Limits */}
      <LookupFormDialog
        open={isConfigDialogOpen}
        onOpenChange={setIsConfigDialogOpen}
        title="Configure Warehouse Thresholds"
        description="Set verified physical temperature and humidity bounds for the selected warehouse facility."
        onSubmit={handleSubmitConfig}
        isSubmitting={isSubmitting}
        submitLabel="Save Facility Limits"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Environmental Profile <span className="text-rose-500">*</span>
            </label>
            <select
              value={configForm.storageConditionId}
              onChange={(e) => setConfigForm({ ...configForm, storageConditionId: Number(e.target.value) })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Min Temperature (°C)
              </label>
              <Input
                type="number"
                step="0.1"
                placeholder="e.g. 2.0"
                value={configForm.minTemperature}
                onChange={(e) => setConfigForm({ ...configForm, minTemperature: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Max Temperature (°C)
              </label>
              <Input
                type="number"
                step="0.1"
                placeholder="e.g. 8.0"
                value={configForm.maxTemperature}
                onChange={(e) => setConfigForm({ ...configForm, maxTemperature: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Min Humidity (%)
              </label>
              <Input
                type="number"
                step="1"
                min="0"
                max="100"
                placeholder="e.g. 35"
                value={configForm.minHumidity}
                onChange={(e) => setConfigForm({ ...configForm, minHumidity: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Max Humidity (%)
              </label>
              <Input
                type="number"
                step="1"
                min="0"
                max="100"
                placeholder="e.g. 65"
                value={configForm.maxHumidity}
                onChange={(e) => setConfigForm({ ...configForm, maxHumidity: e.target.value })}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Operational Handling Notes
            </label>
            <Input
              type="text"
              placeholder="e.g. Calibrated cold-chain sensors log telemetry every 5 minutes"
              value={configForm.notes}
              onChange={(e) => setConfigForm({ ...configForm, notes: e.target.value })}
              className="text-xs"
            />
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}

