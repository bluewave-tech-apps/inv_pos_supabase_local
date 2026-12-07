import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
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
      setError(t('products.barcodes.errRequired'))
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
      setError(err?.message || t('products.barcodes.errAdd'))
    }
  }

  const handleRemoveBarcode = async (barcodeId: string) => {
    if (!confirm(t('products.barcodes.confirmRemove'))) return
    try {
      await removeBarcodeMutation.mutateAsync({ barcodeId })
    } catch (err: any) {
      alert(err?.message || t('products.barcodes.errRemove'))
    }
  }

  return (
    <div className="rounded-lg border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Barcode className="h-5 w-5 text-primary" />
          <h3 className="text-base font-semibold text-foreground">{t('products.barcodes.title')}</h3>
        </div>
        {!isAdding && (
          <Button size="sm" variant="outline" onClick={() => setIsAdding(true)}>
            <Plus className="me-1 h-3.5 w-3.5" />
            {t('products.barcodes.addBarcodeBtn')}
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
              {t('products.barcodes.newRegistrationTitle')}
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
              <label className="text-xs font-semibold text-muted-foreground">
                {t('products.barcodes.barcodeStringRequired')}
              </label>
              <Input
                placeholder={t('products.barcodes.barcodePlaceholder')}
                value={barcodeStr}
                onChange={(e) => setBarcodeStr(e.target.value)}
                className="font-mono text-xs"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground">
                {t('products.barcodes.symbologyLabel')}
              </label>
              <select
                value={barcodeType}
                onChange={(e) => setBarcodeType(e.target.value as BarcodeType)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="EAN13">{t('products.barcodes.symbologyOptions.EAN13')}</option>
                <option value="UPC_A">{t('products.barcodes.symbologyOptions.UPC_A')}</option>
                <option value="CODE128">{t('products.barcodes.symbologyOptions.CODE128')}</option>
                <option value="QR_CODE">{t('products.barcodes.symbologyOptions.QR_CODE')}</option>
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
              {t('products.barcodes.setAsPrimary')}
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={handleResetForm}>
              {t('products.common.cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={addBarcodeMutation.isPending}>
              {addBarcodeMutation.isPending
                ? t('products.common.saving')
                : t('products.barcodes.registerBtn')}
            </Button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="py-6 text-center text-xs text-muted-foreground">{t('products.barcodes.loading')}</div>
      ) : barcodes.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
          {t('products.barcodes.empty')}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-start text-xs">
            <thead className="border-b bg-muted/40 font-medium text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5">{t('products.barcodes.colBarcode')}</th>
                <th className="px-3 py-2.5">{t('products.barcodes.colSymbology')}</th>
                <th className="px-3 py-2.5">{t('products.barcodes.colPackagingUnit')}</th>
                <th className="px-3 py-2.5">{t('products.barcodes.colPrimary')}</th>
                <th className="px-3 py-2.5 text-end">{t('products.barcodes.colAction')}</th>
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
                    {b.uomName || t('products.barcodes.baseUnitFallback')}
                  </td>
                  <td className="px-3 py-2.5">
                    {b.isPrimary ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-600">
                        <Star className="h-3 w-3 fill-emerald-600" /> {t('products.barcodes.primaryBadge')}
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">{t('products.barcodes.secondaryBadge')}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-end">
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

