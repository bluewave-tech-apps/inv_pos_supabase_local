/**
 * Batch/Lot Registry Table, Expiry Alerts & Status Transition Controls
 * Feature: 006-inventory-items-tracking (US5 / T048)
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  Layers,
  Plus,
  ShieldAlert,
  CheckCircle2,
  Ban,
  AlertTriangle,
  Search,
  Loader2,
} from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { DatePicker } from '@/components/ui/date-picker'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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
  const [statusFilter, setStatusFilter] = useState<BatchStatus | 'ALL'>('ALL')
  const { data: batches = [], isLoading } = useBatchesQuery({
    inventoryItemId,
    status: statusFilter !== 'ALL' ? statusFilter : undefined,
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
  const [recallTarget, setRecallTarget] = useState<{ id: string; batchNumber: string } | null>(null)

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
      toast.success(`Batch "${batchNumber.trim()}" registered.`)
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

  const handleConfirmRecall = async () => {
    if (!recallTarget) return
    try {
      await updateStatusMutation.mutateAsync({
        batchId: recallTarget.id,
        status: 'RECALLED',
        quarantineReason: 'Safety / quality recall issued',
      })
      toast.success(`Batch "${recallTarget.batchNumber}" marked as RECALLED.`)
      setRecallTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to recall batch')
    }
  }

  const getStatusBadge = (status: BatchStatus) => {
    switch (status) {
      case 'ACTIVE':
        return <Badge variant="success">ACTIVE</Badge>
      case 'QUARANTINED':
        return <Badge variant="warning">QUARANTINED</Badge>
      case 'EXPIRED':
        return <Badge variant="destructive">EXPIRED</Badge>
      case 'RECALLED':
        return <Badge variant="destructive">RECALLED</Badge>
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
              {t(
                'batchesPage.registerBatchDesc',
                'Create a master lot identity with manufacture, expiration, and retest governance dates.',
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateBatch} className="space-y-4">
              {formError && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {t('batchesPage.batchNumber', 'Batch / Lot Number *')}
                  </Label>
                  <Input
                    required
                    placeholder="e.g. LOT-2026-001"
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {t('batchesPage.supplierBatch', 'Supplier Batch Reference')}
                  </Label>
                  <Input
                    placeholder="e.g. VENDOR-LOT-992"
                    value={supplierBatchNumber}
                    onChange={(e) => setSupplierBatchNumber(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {t('batchesPage.qualityNotes', 'Quality / Inspection Notes')}
                  </Label>
                  <Input
                    placeholder="e.g. COA verified on arrival"
                    value={qualityNotes}
                    onChange={(e) => setQualityNotes(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {t('batchesPage.manufactureDate', 'Manufacture Date')}
                  </Label>
                  <DatePicker
                    value={manufactureDate}
                    onChange={setManufactureDate}
                    allowClear
                    className="h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {t('batchesPage.expiryDate', 'Expiration Date')}
                  </Label>
                  <DatePicker
                    value={expiryDate}
                    onChange={setExpiryDate}
                    allowClear
                    className="h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">
                    {t('batchesPage.retestDate', 'Retest Date')}
                  </Label>
                  <DatePicker
                    value={retestDate}
                    onChange={setRetestDate}
                    allowClear
                    className="h-9"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={createBatchMutation.isPending}
                  className="w-full sm:w-auto"
                >
                  {createBatchMutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  )}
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
                Batch &amp; Lot Master Registry
              </CardTitle>
              <CardDescription>
                Zero physical stock quantities stored in master records — governs lot status,
                shelf-life, and issue eligibility.
              </CardDescription>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search batch number..."
                  className="pl-8 h-9 text-xs"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-40">
                <Select
                  value={statusFilter}
                  onValueChange={(val) => setStatusFilter(val as BatchStatus | 'ALL')}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="ACTIVE">ACTIVE</SelectItem>
                    <SelectItem value="QUARANTINED">QUARANTINED</SelectItem>
                    <SelectItem value="EXPIRED">EXPIRED</SelectItem>
                    <SelectItem value="RECALLED">RECALLED</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 text-xs text-muted-foreground">Loading batches...</div>
          ) : batches.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No batches registered matching the current filters.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch Number</TableHead>
                  {!inventoryItemId && <TableHead>Item / SKU</TableHead>}
                  <TableHead>Supplier Lot</TableHead>
                  <TableHead>Mfg Date</TableHead>
                  <TableHead>Expiry Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Issue Governance</TableHead>
                  {canManageBatches && <TableHead className="text-right">Transition</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-mono font-medium text-xs">
                      {b.batchNumber}
                    </TableCell>
                    {!inventoryItemId && (
                      <TableCell>
                        <div className="font-medium text-xs">{b.variantName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {b.inventoryCode} • {b.sku}
                        </div>
                      </TableCell>
                    )}
                    <TableCell className="text-xs">{b.supplierBatchNumber ?? '—'}</TableCell>
                    <TableCell className="font-mono text-xs">{b.manufactureDate ?? '—'}</TableCell>
                    <TableCell className="text-xs">
                      <div className="font-mono">{b.expiryDate ?? '—'}</div>
                      {b.daysUntilExpiry !== null && (
                        <div
                          className={`text-[11px] ${
                            b.daysUntilExpiry < 0
                              ? 'text-destructive font-semibold'
                              : b.daysUntilExpiry <= 30
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-muted-foreground'
                          }`}
                        >
                          {b.daysUntilExpiry < 0
                            ? `${Math.abs(b.daysUntilExpiry)}d past expiry`
                            : `${b.daysUntilExpiry}d remaining`}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{getStatusBadge(b.status)}</TableCell>
                    <TableCell>
                      {b.isIssuable ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Issuable
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                          <Ban className="h-3.5 w-3.5" /> Blocked from Issue
                        </span>
                      )}
                    </TableCell>
                    {canManageBatches && (
                      <TableCell className="text-right space-x-1 whitespace-nowrap">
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
                              setRecallTarget({ id: b.id, batchNumber: b.batchNumber })
                            }
                          >
                            <ShieldAlert className="h-3.5 w-3.5 mr-1" />
                            Recall
                          </Button>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={Boolean(recallTarget)}
        onOpenChange={(open) => !open && !updateStatusMutation.isPending && setRecallTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="w-4 h-4" />
              Issue Safety / Quality Recall?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Recalling batch{' '}
              <span className="font-mono font-semibold text-foreground">
                {recallTarget?.batchNumber}
              </span>{' '}
              immediately blocks all units in this lot from sales and stock issuance.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updateStatusMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmRecall()
              }}
              disabled={updateStatusMutation.isPending}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {updateStatusMutation.isPending && (
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
              )}
              Confirm Recall
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
