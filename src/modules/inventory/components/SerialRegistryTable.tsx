/**
 * Serial Number Registry Table, Bulk Registration & Lifecycle Transitions
 * Feature: 006-inventory-items-tracking (US6 / T055)
 */

import React, { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  Barcode,
  Plus,
  Search,
  CheckCircle2,
  Ban,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  Loader2,
} from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { DatePicker } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
  const [statusFilter, setStatusFilter] = useState<SerialNumberStatus | 'ALL'>('ALL')
  const [lookupTerm, setLookupTerm] = useState('')

  const { data: serials = [], isLoading } = useSerialNumbersQuery({
    inventoryItemId,
    status: statusFilter !== 'ALL' ? statusFilter : undefined,
    search: search.trim() || undefined,
  })

  const { data: batches = [] } = useBatchesQuery(
    inventoryItemId ? { inventoryItemId } : undefined,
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

  // Issue Out Dialog state (replaces browser prompt())
  const [issueDialogTarget, setIssueDialogTarget] = useState<{
    id: string
    serialNumber: string
  } | null>(null)
  const [issueOrderRef, setIssueOrderRef] = useState('')

  const batchOptions: ComboboxOption[] = useMemo(
    () =>
      batches.map((b) => ({
        value: b.id,
        label: b.batchNumber,
        badge: b.status,
        keywords: [b.batchNumber, b.status],
      })),
    [batches],
  )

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
      toast.success(`Registered ${rawList.length} serial number(s).`)
      setBulkSerialsText('')
      setSelectedBatchId('')
      setWarrantyStart('')
      setWarrantyEnd('')
      setNotes('')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to register serial numbers')
    }
  }

  const handleConfirmIssueOut = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!issueDialogTarget || !issueOrderRef.trim()) return
    try {
      await transitionMutation.mutateAsync({
        serialNumberId: issueDialogTarget.id,
        targetStatus: 'ISSUED',
        issuedToOrderReference: issueOrderRef.trim(),
      })
      toast.success(`Issued serial ${issueDialogTarget.serialNumber} to ${issueOrderRef.trim()}.`)
      setIssueDialogTarget(null)
      setIssueOrderRef('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to issue serial number')
    }
  }

  const getStatusBadge = (status: SerialNumberStatus) => {
    switch (status) {
      case 'IN_STOCK':
        return <Badge variant="success">IN_STOCK</Badge>
      case 'REGISTERED':
        return <Badge variant="info">REGISTERED</Badge>
      case 'RESERVED':
        return <Badge variant="warning">RESERVED</Badge>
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
            Search across company records to verify global uniqueness, warranty status, and
            lifecycle stage.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-2 max-w-md">
            <Input
              placeholder="Enter exact serial number (e.g. SN-001)..."
              value={lookupTerm}
              onChange={(e) => setLookupTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && executeLookup()}
              className="h-9 text-xs"
            />
            <Button size="sm" onClick={() => executeLookup()} className="h-9">
              Verify
            </Button>
          </div>

          {lookedUpSerial && (
            <div className="mt-3 rounded-md border border-border bg-muted/30 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold">{lookedUpSerial.serialNumber}</span>
                <span className="text-muted-foreground">
                  ({lookedUpSerial.variantName} • {lookedUpSerial.sku})
                </span>
                {lookedUpSerial.batchNumber && (
                  <Badge variant="outline">Lot: {lookedUpSerial.batchNumber}</Badge>
                )}
                {getStatusBadge(lookedUpSerial.status)}
              </div>
              <div className="text-xs text-muted-foreground">
                Warranty:{' '}
                {lookedUpSerial.warrantyEndDate
                  ? `Ends ${lookedUpSerial.warrantyEndDate}`
                  : 'None'}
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
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Serial Numbers (Up to 500) *</Label>
                <Textarea
                  required
                  rows={4}
                  placeholder={`SN-2026-0001\nSN-2026-0002\nSN-2026-0003`}
                  className="font-mono text-xs"
                  value={bulkSerialsText}
                  onChange={(e) => setBulkSerialsText(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Associate Batch/Lot (Optional)</Label>
                  <Combobox
                    options={batchOptions}
                    value={selectedBatchId}
                    onChange={setSelectedBatchId}
                    allowClear
                    clearLabel="No Batch Assigned"
                    placeholder="No Batch Assigned"
                    searchPlaceholder="Search batch number..."
                    triggerClassName="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Initial State</Label>
                  <Select
                    value={initialStatus}
                    onValueChange={(val) => setInitialStatus(val as 'REGISTERED' | 'IN_STOCK')}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Initial state" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="IN_STOCK">IN_STOCK (Ready for issue)</SelectItem>
                      <SelectItem value="REGISTERED">REGISTERED (Draft / Pre-intake)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Warranty Start Date</Label>
                  <DatePicker
                    value={warrantyStart}
                    onChange={setWarrantyStart}
                    allowClear
                    className="h-9"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Warranty End Date</Label>
                  <DatePicker
                    value={warrantyEnd}
                    onChange={setWarrantyEnd}
                    allowClear
                    className="h-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Registration Notes</Label>
                <Input
                  placeholder="e.g. Scanned during PO-9801 receipt"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={registerMutation.isPending}
                  className="w-full sm:w-auto"
                >
                  {registerMutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  )}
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

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search serial or order..."
                  className="pl-8 h-9 text-xs"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="w-full sm:w-40">
                <Select
                  value={statusFilter}
                  onValueChange={(val) => setStatusFilter(val as SerialNumberStatus | 'ALL')}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Statuses</SelectItem>
                    <SelectItem value="REGISTERED">REGISTERED</SelectItem>
                    <SelectItem value="IN_STOCK">IN_STOCK</SelectItem>
                    <SelectItem value="RESERVED">RESERVED</SelectItem>
                    <SelectItem value="ISSUED">ISSUED</SelectItem>
                    <SelectItem value="RETURNED">RETURNED</SelectItem>
                    <SelectItem value="DEFECTIVE">DEFECTIVE</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 text-xs text-muted-foreground">Loading serial numbers...</div>
          ) : serials.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No serial numbers found.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Serial Number</TableHead>
                  {!inventoryItemId && <TableHead>Item / SKU</TableHead>}
                  <TableHead>Batch Lot</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Issue Eligibility</TableHead>
                  <TableHead>Order Ref / Notes</TableHead>
                  {canManageSerials && <TableHead className="text-right">Lifecycle Action</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {serials.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono font-medium text-xs">
                      {s.serialNumber}
                    </TableCell>
                    {!inventoryItemId && (
                      <TableCell>
                        <div className="font-medium text-xs">{s.variantName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {s.inventoryCode} • {s.sku}
                        </div>
                      </TableCell>
                    )}
                    <TableCell className="font-mono text-xs">
                      {s.batchNumber ? s.batchNumber : <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell>{getStatusBadge(s.status)}</TableCell>
                    <TableCell>
                      {s.isAvailableForIssue ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Ready for Issue
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          <Ban className="h-3.5 w-3.5" /> Not Issuable ({s.status})
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {s.issuedToOrderReference && (
                        <span className="font-semibold text-primary block">
                          Ref: {s.issuedToOrderReference}
                        </span>
                      )}
                      <span className="text-muted-foreground">{s.notes ?? '—'}</span>
                    </TableCell>
                    {canManageSerials && (
                      <TableCell className="text-right space-x-1 whitespace-nowrap">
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
                                setIssueOrderRef('')
                                setIssueDialogTarget({ id: s.id, serialNumber: s.serialNumber })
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
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Issue Serial Dialog (replaces browser prompt()) */}
      <Dialog
        open={Boolean(issueDialogTarget)}
        onOpenChange={(open) => !open && !transitionMutation.isPending && setIssueDialogTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleConfirmIssueOut} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Issue Serial Number</DialogTitle>
              <DialogDescription>
                Enter the sales order or dispatch reference for serial{' '}
                <span className="font-mono font-semibold text-foreground">
                  {issueDialogTarget?.serialNumber}
                </span>
                .
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label htmlFor="issue-order-ref" className="text-xs font-medium">
                Order Reference <span className="text-destructive">*</span>
              </Label>
              <Input
                id="issue-order-ref"
                required
                placeholder="e.g. SO-2026-0142"
                value={issueOrderRef}
                onChange={(e) => setIssueOrderRef(e.target.value)}
                className="h-9 text-xs"
                autoFocus
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIssueDialogTarget(null)}
                disabled={transitionMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={transitionMutation.isPending || !issueOrderRef.trim()}
              >
                {transitionMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                )}
                Confirm Issue
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
