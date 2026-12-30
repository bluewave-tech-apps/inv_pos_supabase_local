/**
 * Cost-Based Price Advisor Modal Component
 * Feature: 012-price-list-engine (US10: T087)
 *
 * Recommends selling prices based on purchase unit costs and target gross margin / markup,
 * writing updates strictly to DRAFT price list versions.
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Calculator,
  Percent,
  CheckCircle2,
  ArrowRight,
  AlertTriangle,
  Sparkles,
} from 'lucide-react'
import {
  generateCostBasedPriceSuggestionsServerFn,
  applyCostBasedPriceSuggestionsServerFn,
} from '../api/price-items.api'
import type { CostBasedSuggestionRow } from '../services/cost-price-advisor.service'

interface CostPriceAdvisorModalProps {
  versionId: string
  versionStatus: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onApplied?: () => void
}

export const CostPriceAdvisorModal: React.FC<CostPriceAdvisorModalProps> = ({
  versionId,
  versionStatus,
  open,
  onOpenChange,
  onApplied,
}) => {
  const { t } = useTranslation('pricing')
  const [method, setMethod] = useState<'MARGIN' | 'MARKUP'>('MARGIN')
  const [targetPercent, setTargetPercent] = useState('30')
  const [suggestions, setSuggestions] = useState<CostBasedSuggestionRow[]>([])
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(false)
  const [isApplying, setIsApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successCount, setSuccessCount] = useState<number | null>(null)

  const isDraft = versionStatus === 'DRAFT'

  const handleGenerate = async () => {
    const pct = Number(targetPercent)
    if (isNaN(pct) || pct <= 0 || (method === 'MARGIN' && pct >= 100)) {
      setError(
        method === 'MARGIN'
          ? t('costAdvisor.errMarginRange')
          : t('costAdvisor.errMarkupPositive')
      )
      return
    }

    setIsLoading(true)
    setError(null)
    setSuccessCount(null)
    try {
      const res = await generateCostBasedPriceSuggestionsServerFn({
        data: {
          versionId,
          method,
          targetPercent: pct,
        },
      })
      setSuggestions(res.suggestions)
      // Select all by default
      const allIds = new Set(res.suggestions.map((s) => `${s.productId}_${s.productVariantId || 'base'}`))
      setSelectedProductIds(allIds)
    } catch (err: any) {
      setError(err?.message || t('costAdvisor.errGenerateFailed'))
    } finally {
      setIsLoading(false)
    }
  }

  const handleToggleSelect = (key: string) => {
    const next = new Set(selectedProductIds)
    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }
    setSelectedProductIds(next)
  }

  const handleApply = async () => {
    const selectedRows = suggestions.filter((s) =>
      selectedProductIds.has(`${s.productId}_${s.productVariantId || 'base'}`)
    )

    if (selectedRows.length === 0) {
      setError(t('costAdvisor.errSelectOne'))
      return
    }

    setIsApplying(true)
    setError(null)
    try {
      const res = await applyCostBasedPriceSuggestionsServerFn({
        data: {
          versionId,
          suggestions: selectedRows.map((r) => ({
            productId: r.productId,
            productVariantId: r.productVariantId,
            unitOfMeasureId: r.unitOfMeasureId,
            suggestedPrice: r.suggestedPrice,
          })),
        },
      })
      setSuccessCount(res.appliedCount)
      if (onApplied) onApplied()
    } catch (err: any) {
      setError(err?.message || t('costAdvisor.errApplyFailed'))
    } finally {
      setIsApplying(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-primary" />
            <DialogTitle>{t('costAdvisor.title')}</DialogTitle>
          </div>
          <DialogDescription>
            {t('costAdvisor.description')}
          </DialogDescription>
        </DialogHeader>

        {!isDraft ? (
          <div className="p-4 bg-destructive/10 text-destructive rounded-lg text-xs space-y-1 my-2">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" /> {t('costAdvisor.versionLockedTitle')}
            </div>
            <p>
              {t('costAdvisor.versionLockedDesc', {
                status: t(`versionStatus.${versionStatus}`, { defaultValue: versionStatus }),
              })}
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-4 py-2 text-xs">
            {error && (
              <div className="p-2.5 bg-destructive/10 text-destructive rounded-md text-xs">
                {error}
              </div>
            )}

            {successCount !== null ? (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 text-emerald-800 dark:text-emerald-200 rounded-lg text-center space-y-2">
                <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                <div className="font-semibold text-sm">{t('costAdvisor.appliedTitle')}</div>
                <p className="text-xs">
                  {t('costAdvisor.appliedDesc', { count: successCount })}
                </p>
                <Button size="sm" onClick={() => onOpenChange(false)} className="mt-2">
                  {t('common.done')}
                </Button>
              </div>
            ) : (
              <>
                {/* Method & Target Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-muted/20 border rounded-lg items-end">
                  <div>
                    <Label className="text-xs">{t('costAdvisor.calculationMethod')}</Label>
                    <div className="grid grid-cols-2 gap-1 mt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={method === 'MARGIN' ? 'default' : 'outline'}
                        onClick={() => setMethod('MARGIN')}
                        className="h-8 text-xs"
                      >
                        {t('costAdvisor.grossMargin')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={method === 'MARKUP' ? 'default' : 'outline'}
                        onClick={() => setMethod('MARKUP')}
                        className="h-8 text-xs"
                      >
                        {t('costAdvisor.costMarkup')}
                      </Button>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="target-pct" className="text-xs">
                      {method === 'MARGIN'
                        ? t('costAdvisor.targetMarginLabel')
                        : t('costAdvisor.targetMarkupLabel')}
                    </Label>
                    <div className="relative mt-1">
                      <Input
                        id="target-pct"
                        type="number"
                        min="1"
                        max={method === 'MARGIN' ? '99' : '1000'}
                        value={targetPercent}
                        onChange={(e) => setTargetPercent(e.target.value)}
                        className="h-8 text-xs pe-7 font-mono"
                      />
                      <Percent className="h-3.5 w-3.5 absolute end-2.5 top-2.5 text-muted-foreground" />
                    </div>
                  </div>

                  <div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleGenerate}
                      disabled={isLoading}
                      className="w-full h-8 text-xs gap-1.5"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {isLoading ? t('costAdvisor.calculating') : t('costAdvisor.computeBtn')}
                    </Button>
                  </div>
                </div>

                {/* Suggestions Table */}
                {suggestions.length > 0 && (
                  <div className="border rounded-md overflow-hidden space-y-2">
                    <div className="p-2.5 bg-muted flex items-center justify-between text-xs font-medium">
                      <span>{t('costAdvisor.generatedTitle', { count: suggestions.length })}</span>
                      <span className="text-[11px] text-muted-foreground font-mono">
                        {method === 'MARGIN'
                          ? t('costAdvisor.formulaMargin')
                          : t('costAdvisor.formulaMarkup')}
                      </span>
                    </div>

                    <div className="overflow-x-auto max-h-64">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/50 text-muted-foreground sticky top-0">
                          <tr>
                            <th className="p-2 text-center w-10">{t('costAdvisor.colSelect')}</th>
                            <th className="p-2 text-start">{t('costAdvisor.colProductVariant')}</th>
                            <th className="p-2 text-end">{t('costAdvisor.colUnitCost')}</th>
                            <th className="p-2 text-end">{t('costAdvisor.colCurrent')}</th>
                            <th className="p-2 text-end">{t('costAdvisor.colSuggested')}</th>
                            <th className="p-2 text-end">{t('costAdvisor.colProjProfit')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {suggestions.map((row) => {
                            const key = `${row.productId}_${row.productVariantId || 'base'}`
                            const isChecked = selectedProductIds.has(key)
                            return (
                              <tr
                                key={key}
                                onClick={() => handleToggleSelect(key)}
                                className={`cursor-pointer hover:bg-muted/30 ${
                                  isChecked ? 'bg-primary/5' : ''
                                }`}
                              >
                                <td className="p-2 text-center">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => handleToggleSelect(key)}
                                    className="h-3.5 w-3.5 rounded border-muted-foreground"
                                  />
                                </td>
                                <td className="p-2">
                                  <div className="font-medium text-foreground">{row.productName}</div>
                                  <div className="text-[10px] text-muted-foreground font-mono">
                                    {row.productSku} {row.variantName ? `• ${row.variantName}` : ''}
                                  </div>
                                </td>
                                <td className="p-2 text-end font-mono text-muted-foreground">
                                  ${row.unitCost}
                                </td>
                                <td className="p-2 text-end font-mono text-muted-foreground">
                                  {row.currentPrice ? `$${row.currentPrice}` : '—'}
                                </td>
                                <td className="p-2 text-end font-mono font-bold text-primary">
                                  ${row.suggestedPrice}
                                </td>
                                <td className="p-2 text-end font-mono font-medium text-emerald-600">
                                  +${row.projectedGrossProfit}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0 pt-3 border-t">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('common.close')}
          </Button>
          {isDraft && suggestions.length > 0 && successCount === null && (
            <Button
              size="sm"
              onClick={handleApply}
              disabled={isApplying || selectedProductIds.size === 0}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isApplying
                ? t('costAdvisor.applying')
                : t('costAdvisor.applyCountBtn', { count: selectedProductIds.size })}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
