/**
 * Serial Number Registry Table, Bulk Registration & Lifecycle Transitions
 * Feature: 006-inventory-items-tracking (US6 / T055)
 */

import React, { useState } from 'react'
import {
  Barcode,
  Plus,
  Search,
  CheckCircle2,
  Ban,
  AlertTriangle,
  RotateCcw,
  ArrowRight,
  ShieldCheck,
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
  useSerialNumbersQuery,
  useRegisterSerialNumbersMutation,
  useTransitionSerialStatusMutation,
  useLookupSerialQuery,
} from '../queries/useInventorySerials'
import { useBatchesQuery } from '../queries/useInventoryBatches'
import type { SerialNumberStatus } from '../schemas/inventory-serial.schema'

interface SerialRegistryTableProps {
  inventoryItemId?: string
  canManageSerials?: boolean
}

export function SerialRegistryTable({
  inventoryItemId,
  canManageSerials = true,
}: SerialRegistryTableProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<SerialNumberStatus | ''>('')
  const [lookupTerm, setLookupTerm] = useState('')

  const { data: serials = [], isLoading } = useSerialNumbersQuery({
    inventoryItemId,
    status: statusFilter || undefined,
    search: search.trim() || undefined,
  })

  const { data: batches = [] } = useBatchesQuery(
    inventoryItemId ? { inventoryItemId } : undefined
  )

  const registerMutation = useRegisterSerialNumbersMutation()
  const transitionMutation = useTransitionSerialStatusMutation()
  const { data: lookedUpSerial, refetch: executeLookup } = useLookupSerialQuery(lookupTerm)

  // Registration Form State
  const [bulkSerialsText, setBulkSerialsText] = useState('')
  const [selectedBatchId, setSelectedBatchId] = useState('')
  const [initialStatus, setInitialStatus] = useState<'REGISTERED' | 'IN_STOCK'>('IN_STOCK')
  const [warrantyStart, setWarrantyStart] = useState('')
  const [warrantyEnd, setWarrantyEnd] = useState('')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inventoryItemId) return
    setFormError(null)

    const rawList = bulkSerialsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0)

    if (rawList.length === 0) {
      setFormError('Please enter at least one serial number.')
      return
    }

    try {
      await registerMutation.mutateAsync({
        inventoryItemId,
        batchId: selectedBatchId || null,
        serialNumbers: rawList,
        initialStatus,
        warrantyStartDate: warrantyStart || null,
        warrantyEndDate: warrantyEnd || null,
        notes: notes.trim() || null,
      })
      setBulkSerialsText('')
      setSelectedBatchId('')
      setWarrantyStart('')
      setWarrantyEnd('')
      setNotes('')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register serial numbers')
    }
  }

  const getStatusBadge = (status: SerialNumberStatus) => {
    switch (status) {
      case 'IN_STOCK':
        return <Badge className="bg-emerald-600 text-white">IN_STOCK</Badge>
      case 'REGISTERED':
        return <Badge className="bg-blue-600 text-white">REGISTERED</Badge>
      case 'RESERVED':
        return <Badge className="bg-amber-500 text-white">RESERVED</Badge>
      case 'ISSUED':
        return <Badge className="bg-purple-600 text-white">ISSUED</Badge>
      case 'RETURNED':
        return <Badge className="bg-cyan-600 text-white">RETURNED</Badge>
      case 'DEFECTIVE':
        return <Badge variant="destructive">DEFECTIVE</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  return (
    <div className="space-y-6">
      {/* Lookup Serial Quick Bar */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Enterprise Serial Verification &amp; Lookup
          </CardTitle>
          <CardDescription>
            Search across company records to verify global uniqueness, warranty status, and lifecycle stage.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 max-w-md">
            <Input
              placeholder="Enter exact serial number (e.g. SN-001)..."
              value={lookupTerm}
              onChange={(e) => setLookupTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && executeLookup()}
            />
            <Button size="sm" onClick={() => executeLookup()}>
              Verify
            </Button>
          </div>

          {lookedUpSerial && (
            <div className="mt-3 rounded-md border bg-muted/30 p-3 text-sm flex items-center justify-between">
              <div>
                <span className="font-mono font-bold mr-2">{lookedUpSerial.serialNumber}</span>
                <span className="text-muted-foreground mr-3">
                  ({lookedUpSerial.variantName} • {lookedUpSerial.sku})
                </span>
                {lookedUpSerial.batchNumber && (
                  <Badge variant="outline" className="mr-2">
                    Lot: {lookedUpSerial.batchNumber}
                  </Badge>
                )}
                {getStatusBadge(lookedUpSerial.status)}
              </div>
              <div className="text-xs text-muted-foreground">
                Warranty:{' '}
                {lookedUpSerial.warrantyEndDate ? `Ends ${lookedUpSerial.warrantyEndDate}` : 'None'}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bulk Serial Registration Form */}
      {inventoryItemId && canManageSerials && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              Register Serial Numbers (Bulk Ingest)
            </CardTitle>
            <CardDescription>
              Enter one or multiple serial numbers (separated by lines, commas, or semicolons).
              Enterprise-wide uniqueness is strictly validated.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRegister} className="space-y-4">
              {formError && (
                <div className="rounded-md bg-destructive/10 border border-destructive/30 px-3 py-2 text-sm text-destructive flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Serial Numbers (Up to 500) *</Label>
                <textarea
                  required
                  rows={4}
                  placeholder={`SN-2026-0001\nSN-2026-0002\nSN-2026-0003`}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary"
                  value={bulkSerialsText}
                  onChange={(e) => setBulkSerialsText(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label>Associate Batch/Lot (Optional)</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    value={selectedBatchId}
                    onChange={(e) => setSelectedBatchId(e.target.value)}
                  >
                    <option value="">No Batch Assigned</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchNumber} ({b.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Initial State</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as 'REGISTERED' | 'IN_STOCK')}
                  >
                    <option value="IN_STOCK">IN_STOCK (Ready for issue)</option>
                    <option value="REGISTERED">REGISTERED (Draft / Pre-intake)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label>Warranty Start Date</Label>
                  <DatePicker
                    value={warrantyStart}
                    onChange={setWarrantyStart}
                    allowClear
                    className="h-9"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Warranty End Date</Label>
                  <DatePicker
                    value={warrantyEnd}
                    onChange={setWarrantyEnd}
                    allowClear
                    className="h-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Registration Notes</Label>
                <Input
                  placeholder="e.g. Scanned during PO-9801 receipt"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={registerMutation.isPending}>
                  {registerMutation.isPending ? 'Registering...' : 'Register Serial Numbers'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Serial Numbers Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Barcode className="h-4 w-4 text-primary" />
                Serial Number Registry
              </CardTitle>
              <CardDescription>
                Unique enterprise serial identities with 6-stage lifecycle tracking and issue status.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-56">
                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search serial or order..."
                  className="pl-8 h-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as SerialNumberStatus | '')}
              >
                <option value="">All Statuses</option>
                <option value="REGISTERED">REGISTERED</option>
                <option value="IN_STOCK">IN_STOCK</option>
                <option value="RESERVED">RESERVED</option>
                <option value="ISSUED">ISSUED</option>
                <option value="RETURNED">RETURNED</option>
                <option value="DEFECTIVE">DEFECTIVE</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading serial numbers...</div>
          ) : serials.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground border rounded-md">
              No serial numbers found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-4">Serial Number</th>
                    {!inventoryItemId && <th className="py-2 pr-4">Item / SKU</th>}
                    <th className="py-2 pr-4">Batch Lot</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Issue Eligibility</th>
                    <th className="py-2 pr-4">Order Ref / Notes</th>
                    {canManageSerials && <th className="py-2 text-right">Lifecycle Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {serials.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-4 font-mono font-medium">{s.serialNumber}</td>
                      {!inventoryItemId && (
                        <td className="py-2.5 pr-4">
                          <div className="font-medium">{s.variantName}</div>
                          <div className="text-xs text-muted-foreground">
                            {s.inventoryCode} • {s.sku}
                          </div>
                        </td>
                      )}
                      <td className="py-2.5 pr-4 font-mono text-xs">
                        {s.batchNumber ? s.batchNumber : <span className="text-muted-foreground">—</span>}
                      </td>
                      <td className="py-2.5 pr-4">{getStatusBadge(s.status)}</td>
                      <td className="py-2.5 pr-4">
                        {s.isAvailableForIssue ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Ready for Issue
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                            <Ban className="h-3.5 w-3.5" /> Not Issuable ({s.status})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-xs">
                        {s.issuedToOrderReference && (
                          <span className="font-semibold text-primary block">
                            Ref: {s.issuedToOrderReference}
                          </span>
                        )}
                        <span className="text-muted-foreground">{s.notes ?? '—'}</span>
                      </td>
                      {canManageSerials && (
                        <td className="py-2.5 text-right space-x-1">
                          {s.status === 'REGISTERED' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                transitionMutation.mutate({
                                  serialNumberId: s.id,
                                  targetStatus: 'IN_STOCK',
                                  notes: 'Received into stock',
                                })
                              }
                            >
                              Receive to Stock
                            </Button>
                          )}
                          {s.status === 'IN_STOCK' && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  transitionMutation.mutate({
                                    serialNumberId: s.id,
                                    targetStatus: 'RESERVED',
                                    notes: 'Reserved for order pick',
                                  })
                                }
                              >
                                Reserve
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() =>
                                  transitionMutation.mutate({
                                    serialNumberId: s.id,
                                    targetStatus: 'DEFECTIVE',
                                    notes: 'Marked defective during inspection',
                                  })
                                }
                              >
                                Defective
                              </Button>
                            </>
                          )}
                          {s.status === 'RESERVED' && (
                            <>
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => {
                                  const ref = prompt('Enter Order Reference:')
                                  if (ref) {
                                    transitionMutation.mutate({
                                      serialNumberId: s.id,
                                      targetStatus: 'ISSUED',
                                      issuedToOrderReference: ref,
                                    })
                                  }
                                }}
                              >
                                Issue Out
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  transitionMutation.mutate({
                                    serialNumberId: s.id,
                                    targetStatus: 'IN_STOCK',
                                    notes: 'Cancelled reservation',
                                  })
                                }
                              >
                                Unreserve
                              </Button>
                            </>
                          )}
                          {s.status === 'ISSUED' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                transitionMutation.mutate({
                                  serialNumberId: s.id,
                                  targetStatus: 'RETURNED',
                                  notes: 'Customer RMA return',
                                })
                              }
                            >
                              <RotateCcw className="h-3.5 w-3.5 mr-1" />
                              Return
                            </Button>
                          )}
                          {s.status === 'RETURNED' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                transitionMutation.mutate({
                                  serialNumberId: s.id,
                                  targetStatus: 'IN_STOCK',
                                  notes: 'Restocked after return inspection',
                                })
                              }
                            >
                              Restock
                            </Button>
                          )}
                          {s.status === 'DEFECTIVE' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                transitionMutation.mutate({
                                  serialNumberId: s.id,
                                  targetStatus: 'IN_STOCK',
                                  notes: 'Repaired and recalibrated',
                                })
                              }
                            >
                              Repair / Restock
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

