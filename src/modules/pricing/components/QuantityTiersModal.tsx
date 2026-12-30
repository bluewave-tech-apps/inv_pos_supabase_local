/**
 * Quantity Tiers Editor Modal Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/QuantityTiersModal
 */

import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Layers,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { validateQuantityTiersContinuity } from '../utils/pricing-math'
import type { PriceListItemDTO } from '../types/pricing.types'
import type { QuantityTierInput } from '../schemas/price-item.schema'

interface QuantityTiersModalProps {
  item: PriceListItemDTO | null
  isOpen: boolean
  onClose: () => void
  onSave: (tiers: QuantityTierInput[]) => Promise<void>
}

export function QuantityTiersModal({
  item,
  isOpen,
  onClose,
  onSave,
}: QuantityTiersModalProps) {
  const { t } = useTranslation('pricing')
  const [tiers, setTiers] = useState<QuantityTierInput[]>([])
  const [validationError, setValidationError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (item && item.quantityTiers) {
      setTiers(
        item.quantityTiers.map((t) => ({
          id: t.id,
          tierSequence: t.tierSequence,
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity ?? null,
          unitPrice: t.unitPrice,
        }))
      )
    } else {
      setTiers([])
    }
  }, [item, isOpen])

  // Real-time validation
  useEffect(() => {
    if (tiers.length === 0) {
      setValidationError(null)
      return
    }
    const val = validateQuantityTiersContinuity(tiers)
    setValidationError(val.isValid ? null : val.error ?? t('quantityTiers.invalidTiers'))
  }, [tiers, t])

  const handleAddTier = () => {
    let nextMin = '1.0000'
    if (tiers.length > 0) {
      const last = tiers[tiers.length - 1]
      if (last.maxQuantity) {
        nextMin = last.maxQuantity
      } else {
        // Update previous tier to have an upper bound
        const prevMinNum = parseFloat(last.minQuantity) || 1
        const autoMax = (prevMinNum + 10).toFixed(4)
        last.maxQuantity = autoMax
        nextMin = autoMax
      }
    }

    setTiers([
      ...tiers,
      {
        tierSequence: tiers.length + 1,
        minQuantity: nextMin,
        maxQuantity: null, // Default new tier to open-ended
        unitPrice: item ? item.unitPrice : '0.0000',
      },
    ])
  }

  const handleRemoveTier = (index: number) => {
    const updated = tiers.filter((_, idx) => idx !== index)
    // If the new last tier had a max, make it open-ended if user wishes
    setTiers(
      updated.map((t, idx) => ({
        ...t,
        tierSequence: idx + 1,
      }))
    )
  }

  const handleTierChange = (
    index: number,
    field: 'minQuantity' | 'maxQuantity' | 'unitPrice',
    val: string
  ) => {
    const updated = [...tiers]
    if (field === 'maxQuantity' && val.trim() === '') {
      updated[index][field] = null
    } else {
      updated[index][field] = val as any
    }
    setTiers(updated)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (validationError) return
    setIsSubmitting(true)
    try {
      await onSave(tiers)
      onClose()
    } catch (err: any) {
      setValidationError(err.message || t('quantityTiers.errSaveFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[650px]">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              {t('quantityTiers.title', { name: item?.productName ?? '' })}
            </DialogTitle>
            <DialogDescription>
              {t('quantityTiers.description')}
            </DialogDescription>
          </DialogHeader>

          {/* Item Context */}
          <div className="py-2 flex items-center justify-between text-xs text-muted-foreground border-b mb-3">
            <div>
              {t('quantityTiers.basePriceLabel')}{' '}
              <span className="font-semibold text-foreground">${item?.unitPrice}</span> ({item?.unitOfMeasureCode})
            </div>
            {validationError ? (
              <span className="flex items-center gap-1 text-destructive font-medium">
                <AlertCircle className="h-3.5 w-3.5" />
                {validationError}
              </span>
            ) : tiers.length > 0 ? (
              <span className="flex items-center gap-1 text-emerald-600 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" /> {t('quantityTiers.continuousOk')}
              </span>
            ) : (
              <span>{t('quantityTiers.noTiersFlat')}</span>
            )}
          </div>

          {/* Tiers Table */}
          <div className="space-y-3 max-h-[340px] overflow-y-auto">
            {tiers.length === 0 ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                <p>{t('quantityTiers.emptyLine1')}</p>
                <p className="mt-1">{t('quantityTiers.emptyLine2')}</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">{t('quantityTiers.colIndex')}</TableHead>
                    <TableHead>{t('quantityTiers.colMinQty')}</TableHead>
                    <TableHead>{t('quantityTiers.colMaxQty')}</TableHead>
                    <TableHead>{t('quantityTiers.colTierUnitPrice')}</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tiers.map((tier, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-mono text-xs">{idx + 1}</TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.0001"
                          min="0.0001"
                          value={tier.minQuantity}
                          onChange={(e) => handleTierChange(idx, 'minQuantity', e.target.value)}
                          className="h-8 text-xs font-mono"
                          required
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.0001"
                          placeholder={t('quantityTiers.unboundedPlaceholder')}
                          value={tier.maxQuantity ?? ''}
                          onChange={(e) => handleTierChange(idx, 'maxQuantity', e.target.value)}
                          className="h-8 text-xs font-mono"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.0001"
                          min="0"
                          value={tier.unitPrice}
                          onChange={(e) => handleTierChange(idx, 'unitPrice', e.target.value)}
                          className="h-8 text-xs font-mono font-semibold"
                          required
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:bg-destructive/10"
                          onClick={() => handleRemoveTier(idx)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>

          <div className="pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddTier}
              className="gap-1.5 text-xs h-8"
            >
              <Plus className="h-3.5 w-3.5" /> {t('quantityTiers.addTierBtn')}
            </Button>
          </div>

          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || Boolean(validationError)}
            >
              {isSubmitting ? t('common.saving') : t('quantityTiers.saveTiersBtn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
