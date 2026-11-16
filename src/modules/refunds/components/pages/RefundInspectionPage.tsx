import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  PackageCheck,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  useInspectRefundItems,
  useReceiveRefundItems,
  useRecordRefundDispositions,
  useRefundDetail,
} from '../../api/useRefunds'
import {
  RefundInventoryStatusBadge,
  RefundWorkflowStatusBadge,
} from '../ui/RefundStatusBadges'

type DispositionTypeOption =
  | 'RESTOCK'
  | 'QUARANTINE'
  | 'DAMAGED'
  | 'SCRAP'
  | 'RETURN_TO_SUPPLIER'
  | 'HOLD'

type ConditionOption = 'GOOD' | 'DAMAGED' | 'DEFECTIVE' | 'QUARANTINE' | 'EXPIRED' | 'MISSING_PARTS'

interface SplitDispositionDraft {
  id: string
  refundItemId: string
  warehouseId: string
  warehouseLocationId: string
  dispositionType: DispositionTypeOption
  quantity: string
  notes: string
}

export function RefundInspectionPage({ refundId }: { refundId: string }) {
  const { i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const { data: refund, isLoading } = useRefundDetail(refundId)
  const receiveMut = useReceiveRefundItems(refundId)
  const inspectMut = useInspectRefundItems(refundId)
  const disposeMut = useRecordRefundDispositions(refundId)

  const [warehouseId, setWarehouseId] = useState('1')
  const [receiveQuantities, setReceiveQuantities] = useState<Record<string, string>>({})
  const [serialInputs, setSerialInputs] = useState<Record<string, string>>({})
  const [inspectConditions, setInspectConditions] = useState<Record<string, ConditionOption>>({})
  const [inspectNotes, setInspectNotes] = useState<Record<string, string>>({})
  const [splitRows, setSplitRows] = useState<SplitDispositionDraft[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading refund details...</div>
  }

  if (!refund) {
    return (
      <div className="p-6 space-y-3">
        <p className="text-sm text-destructive">Refund not found.</p>
        <Link to="/refunds/list">
          <Button variant="outline" size="sm">
            Back to Refunds
          </Button>
        </Link>
      </div>
    )
  }

  const handleReceive = async () => {
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const items = refund.items
        .map((it) => {
          const remaining = Math.max(0, Number(it.quantity) - Number(it.receivedQuantity))
          const val = receiveQuantities[it.id] ?? (remaining > 0 ? String(remaining) : '0')
          if (Number(val) <= 0) return null
          const serials = (serialInputs[it.id] ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
          return {
            refundItemId: it.id,
            receivedQuantity: val,
            serialNumbers: serials.length > 0 ? serials : undefined,
          }
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))

      if (items.length === 0) {
        setErrorMsg('Enter at least one positive quantity to receive.')
        return
      }

      await receiveMut.mutateAsync({ warehouseId, items })
      setSuccessMsg('Returned items received successfully.')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to receive items.')
    }
  }

  const handleInspect = async () => {
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const inspections = refund.items
        .filter((it) => Number(it.receivedQuantity) > 0)
        .map((it) => ({
          refundItemId: it.id,
          inspectionStatus: 'PASSED' as const,
          productCondition: inspectConditions[it.id] ?? (it.condition as ConditionOption) ?? 'GOOD',
          inspectedQuantity: it.receivedQuantity,
          inspectionNotes: inspectNotes[it.id] ?? undefined,
        }))

      if (inspections.length === 0) {
        setErrorMsg('Receive items before running quality inspection.')
        return
      }

      await inspectMut.mutateAsync({ warehouseId, inspections })
      setSuccessMsg('Inspection completed and logged.')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Inspection failed.')
    }
  }

  const addSplitRow = (refundItemId: string, defaultQty: string) => {
    setSplitRows((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        refundItemId,
        warehouseId,
        warehouseLocationId: '',
        dispositionType: 'RESTOCK',
        quantity: defaultQty,
        notes: '',
      },
    ])
  }

  const handlePostDispositions = async () => {
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const payloadRows =
        splitRows.length > 0
          ? splitRows.map((r) => ({
              refundItemId: r.refundItemId,
              warehouseId: r.warehouseId || warehouseId,
              warehouseLocationId: r.warehouseLocationId || undefined,
              dispositionType: r.dispositionType,
              quantity: r.quantity,
              notes: r.notes || undefined,
            }))
          : refund.items
              .filter((it) => Number(it.receivedQuantity) - Number(it.disposedQuantity) > 0)
              .map((it) => ({
                refundItemId: it.id,
                warehouseId,
                dispositionType: 'RESTOCK' as const,
                quantity: String(Number(it.receivedQuantity) - Number(it.disposedQuantity)),
              }))

      if (payloadRows.length === 0) {
        setErrorMsg('No remaining received quantities to dispose.')
        return
      }

      await disposeMut.mutateAsync({ dispositions: payloadRows })
      setSplitRows([])
      setSuccessMsg('Inventory dispositions posted to ledger.')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to post dispositions.')
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/refunds/$refundId" params={{ refundId }}>
            <Button variant="ghost" size="sm">
              <ArrowLeft className="me-1 h-4 w-4" />
              {isAr ? 'تفاصيل الاسترداد' : 'Refund Details'}
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {isAr ? 'استلام وفحص وتوجيه المرتجع' : 'Return Receiving, Inspection & Dispositions'}
            </h1>
            <p className="text-xs text-muted-foreground font-mono">{refund.refundNumber}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <RefundWorkflowStatusBadge status={refund.status} />
          <RefundInventoryStatusBadge status={refund.inventoryStatus} />
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {isAr ? '1. استلام الأصناف وفحص الجودة' : '1. Receiving & Inspection Warehouse'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="wh-id">{isAr ? 'رقم المستودع' : 'Target Warehouse ID'}</Label>
            <Input
              id="wh-id"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
            />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Requested / Received / Disposed</TableHead>
                <TableHead>Receive Qty</TableHead>
                <TableHead>Serial Numbers (comma separated)</TableHead>
                <TableHead>Condition</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead>Split</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {refund.items.map((item) => {
                const remainingRec = Math.max(
                  0,
                  Number(item.quantity) - Number(item.receivedQuantity),
                )
                const remainingDisp = Math.max(
                  0,
                  Number(item.receivedQuantity) - Number(item.disposedQuantity),
                )
                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="font-medium text-sm">
                        {item.productName ?? item.sku ?? item.productId}
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {item.condition}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {Number(item.quantity).toFixed(2)} / {Number(item.receivedQuantity).toFixed(2)}{' '}
                      / {Number(item.disposedQuantity).toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        step="0.01"
                        className="h-8 w-24"
                        value={receiveQuantities[item.id] ?? String(remainingRec)}
                        onChange={(e) =>
                          setReceiveQuantities((p) => ({ ...p, [item.id]: e.target.value }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        placeholder="SN-01, SN-02"
                        className="h-8 w-36 text-xs"
                        value={serialInputs[item.id] ?? ''}
                        onChange={(e) =>
                          setSerialInputs((p) => ({ ...p, [item.id]: e.target.value }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Select
                        value={
                          inspectConditions[item.id] ?? (item.condition as ConditionOption) ?? 'GOOD'
                        }
                        onValueChange={(v) =>
                          setInspectConditions((p) => ({
                            ...p,
                            [item.id]: v as ConditionOption,
                          }))
                        }
                      >
                        <SelectTrigger className="h-8 w-32 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="GOOD">GOOD</SelectItem>
                          <SelectItem value="DAMAGED">DAMAGED</SelectItem>
                          <SelectItem value="DEFECTIVE">DEFECTIVE</SelectItem>
                          <SelectItem value="QUARANTINE">QUARANTINE</SelectItem>
                          <SelectItem value="EXPIRED">EXPIRED</SelectItem>
                          <SelectItem value="MISSING_PARTS">MISSING_PARTS</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        placeholder="Inspection note"
                        className="h-8 w-36 text-xs"
                        value={inspectNotes[item.id] ?? ''}
                        onChange={(e) =>
                          setInspectNotes((p) => ({ ...p, [item.id]: e.target.value }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() =>
                          addSplitRow(item.id, remainingDisp > 0 ? String(remainingDisp) : '1')
                        }
                      >
                        <Plus className="me-1 h-3 w-3" />
                        Split
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={receiveMut.isPending}
              onClick={handleReceive}
            >
              <PackageCheck className="me-1.5 h-4 w-4" />
              Record Receipt
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={inspectMut.isPending}
              onClick={handleInspect}
            >
              <ClipboardCheck className="me-1.5 h-4 w-4" />
              Complete Inspection
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            2. Split Inventory Dispositions (Stock Ledger Posting)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {splitRows.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Click Split on any received item row to allocate quantities across RESTOCK, QUARANTINE,
              DAMAGED, SCRAP, RETURN_TO_SUPPLIER, or HOLD, or post all remaining received quantities directly as RESTOCK.
            </p>
          ) : (
            <div className="space-y-2">
              {splitRows.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 gap-2 rounded-md border p-3 md:grid-cols-6"
                >
                  <Input
                    value={row.warehouseId}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, warehouseId: e.target.value } : x)),
                      )
                    }
                    placeholder="Warehouse ID"
                    className="h-8 text-xs"
                  />
                  <Select
                    value={row.dispositionType}
                    onValueChange={(v) =>
                      setSplitRows((prev) =>
                        prev.map((x) =>
                          x.id === row.id
                            ? { ...x, dispositionType: v as DispositionTypeOption }
                            : x,
                        ),
                      )
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="RESTOCK">RESTOCK (Available)</SelectItem>
                      <SelectItem value="QUARANTINE">QUARANTINE</SelectItem>
                      <SelectItem value="DAMAGED">DAMAGED</SelectItem>
                      <SelectItem value="SCRAP">SCRAP</SelectItem>
                      <SelectItem value="RETURN_TO_SUPPLIER">RETURN_TO_SUPPLIER</SelectItem>
                      <SelectItem value="HOLD">HOLD</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    step="0.01"
                    value={row.quantity}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, quantity: e.target.value } : x)),
                      )
                    }
                    placeholder="Qty"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={row.warehouseLocationId}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((x) =>
                          x.id === row.id ? { ...x, warehouseLocationId: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="Bin/Location ID (opt)"
                    className="h-8 text-xs"
                  />
                  <Input
                    value={row.notes}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, notes: e.target.value } : x)),
                      )
                    }
                    placeholder="Notes"
                    className="h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSplitRows((prev) => prev.filter((x) => x.id !== row.id))}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <Button
            type="button"
            disabled={disposeMut.isPending}
            onClick={handlePostDispositions}
          >
            Post Inventory Dispositions to Ledger
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
