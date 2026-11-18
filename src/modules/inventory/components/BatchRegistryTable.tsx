/**
 * Batch/Lot Registry Table, Expiry Alerts & Status Transition Controls
 * Feature: 006-inventory-items-tracking (US5 / T048)
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Layers,
  Plus,
  ShieldAlert,
  CheckCircle2,
  Ban,
  AlertTriangle,
  Search,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  useBatchesQuery,
  useCreateBatchMutation,
  useUpdateBatchStatusMutation,
} from '../queries/useInventoryBatches'
import type { BatchStatus } from '../schemas/inventory-tracking.schema'

interface BatchRegistryTableProps {
  inventoryItemId?: string
  canManageBatches?: boolean
}

export function BatchRegistryTable({
  inventoryItemId,
  canManageBatches = true,
}: BatchRegistryTableProps) {
  const { t } = useTranslation('inventory')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<BatchStatus | ''>('')
  const { data: batches = [], isLoading } = useBatchesQuery({
    inventoryItemId,
    status: statusFilter || undefined,
    search: search.trim() || undefined,
  })

  const createBatchMutation = useCreateBatchMutation()
  const updateStatusMutation = useUpdateBatchStatusMutation()

  // New batch form state (when inventoryItemId is provided)
  const [batchNumber, setBatchNumber] = useState('')
  const [supplierBatchNumber, setSupplierBatchNumber] = useState('')
  const [manufactureDate, setManufactureDate] = useState('')
  const [expiryDate, setExpiryDate] = useState('')
  const [retestDate, setRetestDate] = useState('')
  const [qualityNotes, setQualityNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inventoryItemId) return
    setFormError(null)

    try {
      await createBatchMutation.mutateAsync({
        inventoryItemId,
        batchNumber: batchNumber.trim(),
        supplierBatchNumber: supplierBatchNumber.trim() || null,
        manufactureDate: manufactureDate || null,
        expiryDate: expiryDate || null,
        retestDate: retestDate || null,
        qualityNotes: qualityNotes.trim() || null,
      })
      setBatchNumber('')
      setSupplierBatchNumber('')
      setManufactureDate('')
      setExpiryDate('')
      setRetestDate('')
      setQualityNotes('')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register batch')
    }
  }

  const getStatusBadge = (status: BatchStatus) => {
    switch (status) {
      case 'ACTIVE':
        return <Badge className="bg-emerald-600 text-white">ACTIVE</Badge>
      case 'QUARANTINED':
        return <Badge className="bg-amber-500 text-white">QUARANTINED</Badge>
      case 'EXPIRED':
        return <Badge variant="destructive">EXPIRED</Badge>
      case 'RECALLED':
        return <Badge className="bg-rose-700 text-white">RECALLED</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  return (
    <div className="space-y-6">
      {inventoryItemId && canManageBatches && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              {t('batchesPage.registerBatch', 'Register New Production / Supplier Batch')}
            </CardTitle>
            <CardDescription>
              {t('batchesPage.registerBatchDesc', 'Create a master lot identity with manufacture, expiration, and retest governance dates.')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateBatch} className="space-y-4">
              {formError && (
                <div className="rounded-md bg-destructive/10 border border-destructive/30 px-3 py-2 text-sm text-destructive flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>{t('batchesPage.batchNumber', 'Batch / Lot Number *')}</Label>
                  <Input
                    required
                    placeholder="e.g. LOT-2026-001"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('batchesPage.supplierBatch', 'Supplier Batch Reference')}</Label>
                  <Input
                    placeholder="e.g. VENDOR-LOT-992"
                    value={supplierBatchNumber}
                    onChange={(e) => setSupplierBatchNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('batchesPage.qualityNotes', 'Quality / Inspection Notes')}</Label>
                  <Input
                    placeholder="e.g. COA verified on arrival"
                    value={qualityNotes}
                    onChange={(e) => setQualityNotes(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>{t('batchesPage.manufactureDate', 'Manufacture Date')}</Label>
                  <DatePicker
                    value={manufactureDate}
                    onChange={setManufactureDate}
                    allowClear
                    className="h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('batchesPage.expiryDate', 'Expiration Date')}</Label>
                  <DatePicker
                    value={expiryDate}
                    onChange={setExpiryDate}
                    allowClear
                    className="h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t('batchesPage.retestDate', 'Retest Date')}</Label>
                  <DatePicker
                    value={retestDate}
                    onChange={setRetestDate}
                    allowClear
                    className="h-9"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={createBatchMutation.isPending}>
                  {createBatchMutation.isPending ? 'Registering...' : 'Register Batch'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                Batch & Lot Master Registry
              </CardTitle>
              <CardDescription>
                Zero physical stock quantities stored in master records — governs lot status,
                shelf-life, and issue eligibility.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-56">
                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search batch number..."
                  className="pl-8 h-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as BatchStatus | '')}
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="QUARANTINED">QUARANTINED</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="RECALLED">RECALLED</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading batches...</div>
          ) : batches.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground border rounded-md">
              No batches registered matching the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">Batch Number</th>
                    {!inventoryItemId && <th className="py-2 pr-4">Item / SKU</th>}
                    <th className="py-2 pr-4">Supplier Lot</th>
                    <th className="py-2 pr-4">Mfg Date</th>
                    <th className="py-2 pr-4">Expiry Date</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Issue Governance</th>
                    {canManageBatches && <th className="py-2 text-right">Transition</th>}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-4 font-mono font-medium">{b.batchNumber}</td>
                      {!inventoryItemId && (
                        <td className="py-2.5 pr-4">
                          <div className="font-medium">{b.variantName}</div>
                          <div className="text-xs text-muted-foreground">
                            {b.inventoryCode} • {b.sku}
                          </div>
                        </td>
                      )}
                      <td className="py-2.5 pr-4">{b.supplierBatchNumber ?? '—'}</td>
                      <td className="py-2.5 pr-4">{b.manufactureDate ?? '—'}</td>
                      <td className="py-2.5 pr-4">
                        <div>{b.expiryDate ?? '—'}</div>
                        {b.daysUntilExpiry !== null && (
                          <div
                            className={`text-xs ${
                              b.daysUntilExpiry < 0
                                ? 'text-destructive font-semibold'
                                : b.daysUntilExpiry <= 30
                                  ? 'text-amber-600 font-medium'
                                  : 'text-muted-foreground'
                            }`}
                          >
                            {b.daysUntilExpiry < 0
                              ? `${Math.abs(b.daysUntilExpiry)}d past expiry`
                              : `${b.daysUntilExpiry}d remaining`}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-4">{getStatusBadge(b.status)}</td>
                      <td className="py-2.5 pr-4">
                        {b.isIssuable ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Issuable
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                            <Ban className="h-3.5 w-3.5" /> Blocked from Issue
                          </span>
                        )}
                      </td>
                      {canManageBatches && (
                        <td className="py-2.5 text-right space-x-1">
                          {b.status !== 'ACTIVE' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                updateStatusMutation.mutate({
                                  batchId: b.id,
                                  status: 'ACTIVE',
                                })
                              }
                            >
                              Activate
                            </Button>
                          )}
                          {b.status !== 'QUARANTINED' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                updateStatusMutation.mutate({
                                  batchId: b.id,
                                  status: 'QUARANTINED',
                                  quarantineReason: 'Placed in quality quarantine',
                                })
                              }
                            >
                              Quarantine
                            </Button>
                          )}
                          {b.status !== 'RECALLED' && (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() =>
                                updateStatusMutation.mutate({
                                  batchId: b.id,
                                  status: 'RECALLED',
                                  quarantineReason: 'Safety / quality recall issued',
                                })
                              }
                            >
                              <ShieldAlert className="h-3.5 w-3.5 mr-1" />
                              Recall
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

