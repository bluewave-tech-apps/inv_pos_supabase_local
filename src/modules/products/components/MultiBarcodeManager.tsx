import React, { useState } from 'react'
import { Barcode, Plus, Trash2, CheckCircle2, Star, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useProductBarcodes, useAddBarcode, useRemoveBarcode } from '../hooks/useSkuBarcodes'
import type { BarcodeType } from '../types/products.types'

interface MultiBarcodeManagerProps {
  productId: string
  variantId?: string | null
}

export function MultiBarcodeManager({ productId, variantId }: MultiBarcodeManagerProps) {
  const { data: barcodes = [], isLoading } = useProductBarcodes(productId, variantId)
  const addBarcodeMutation = useAddBarcode()
  const removeBarcodeMutation = useRemoveBarcode()

  const [isAdding, setIsAdding] = useState(false)
  const [barcodeStr, setBarcodeStr] = useState('')
  const [barcodeType, setBarcodeType] = useState<BarcodeType>('EAN13')
  const [isPrimary, setIsPrimary] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleResetForm = () => {
    setIsAdding(false)
    setBarcodeStr('')
    setBarcodeType('EAN13')
    setIsPrimary(false)
    setError(null)
  }

  const handleAddBarcode = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!barcodeStr.trim()) {
      setError('Barcode value is required')
      return
    }

    try {
      await addBarcodeMutation.mutateAsync({
        productId,
        variantId,
        barcode: barcodeStr.trim(),
        barcodeType,
        isPrimary,
      })
      handleResetForm()
    } catch (err: any) {
      setError(err?.message || 'Failed to add barcode')
    }
  }

  const handleRemoveBarcode = async (barcodeId: string) => {
    if (!confirm('Are you sure you want to remove this barcode?')) return
    try {
      await removeBarcodeMutation.mutateAsync({ barcodeId })
    } catch (err: any) {
      alert(err?.message || 'Failed to remove barcode')
    }
  }

  return (
    <div className="rounded-lg border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Barcode className="h-5 w-5 text-primary" />
          <h3 className="text-base font-semibold text-foreground">Scannable Barcodes</h3>
        </div>
        {!isAdding && (
          <Button size="sm" variant="outline" onClick={() => setIsAdding(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add Barcode
          </Button>
        )}
      </div>

      {isAdding && (
        <form
          onSubmit={handleAddBarcode}
          className="rounded-lg border bg-muted/30 p-4 space-y-3"
        >
          <div className="flex items-center justify-between pb-1">
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide">
              New Barcode Registration
            </h4>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs font-semibold text-muted-foreground">Barcode String *</label>
              <Input
                placeholder="e.g. 6291048201923"
                value={barcodeStr}
                onChange={(e) => setBarcodeStr(e.target.value)}
                className="font-mono text-xs"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">Symbology</label>
              <select
                value={barcodeType}
                onChange={(e) => setBarcodeType(e.target.value as BarcodeType)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="EAN13">EAN-13 (Standard)</option>
                <option value="UPC_A">UPC-A (North America)</option>
                <option value="CODE128">Code 128 (Logistics)</option>
                <option value="QR_CODE">QR Code (2D Matrix)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="is-primary-barcode"
              checked={isPrimary}
              onChange={(e) => setIsPrimary(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
            />
            <label htmlFor="is-primary-barcode" className="text-xs font-medium text-foreground cursor-pointer">
              Set as Primary Barcode for this item
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={handleResetForm}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={addBarcodeMutation.isPending}>
              {addBarcodeMutation.isPending ? 'Saving...' : 'Register Barcode'}
            </Button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="py-6 text-center text-xs text-muted-foreground">Loading barcodes...</div>
      ) : barcodes.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
          No barcodes configured yet. Add an EAN-13, UPC, or Code-128 barcode for point-of-sale scanning.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-muted/40 font-medium text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">Barcode</th>
                <th className="px-3 py-2.5">Symbology</th>
                <th className="px-3 py-2.5">Packaging Unit</th>
                <th className="px-3 py-2.5">Primary</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {barcodes.map((b) => (
                <tr key={b.id} className="hover:bg-muted/20">
                  <td className="px-3 py-2.5 font-mono text-sm font-semibold text-foreground">
                    {b.barcode}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                      {b.barcodeType}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    {b.uomName || 'Base Unit'}
                  </td>
                  <td className="px-3 py-2.5">
                    {b.isPrimary ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">
                        <Star className="h-3 w-3 fill-emerald-600" /> Primary
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">Secondary</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveBarcode(b.id)}
                      className="text-muted-foreground hover:text-destructive h-7 w-7 p-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

