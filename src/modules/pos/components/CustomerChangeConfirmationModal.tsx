/**
 * POS Customer Change Confirmation Modal
 * Feature: 012-price-list-engine (US5: T049)
 *
 * Prompts the cashier when switching customer on an active cart
 * with itemized price differences and totals variance.
 */

import React from 'react'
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
import { Badge } from '@/components/ui/badge'
import { usePOSCartStore } from '../stores/pos-cart.store'
import { ArrowRight, AlertTriangle, Check, X } from 'lucide-react'

export const CustomerChangeConfirmationModal: React.FC = () => {
  const { t } = useTranslation('pos')
  const pendingChange = usePOSCartStore((s) => s.pendingCustomerChange)
  const applyPendingCustomerChange = usePOSCartStore((s) => s.applyPendingCustomerChange)
  const revertPendingCustomerChange = usePOSCartStore((s) => s.revertPendingCustomerChange)

  if (!pendingChange) return null

  const { customerName, diff } = pendingChange
  const isPositiveVariance = Number(diff.totalVariance) > 0

  return (
    <Dialog open={true} onOpenChange={(open) => !open && revertPendingCustomerChange()}>
      <DialogContent className="max-w-2xl max-h-[85dvh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            <DialogTitle>{t('registerOps.customerChange.title')}</DialogTitle>
          </div>
          <DialogDescription>
            {t('registerOps.customerChange.description', {
              customerName: customerName || t('registerOps.customerChange.walkinDefault'),
            })}
          </DialogDescription>
        </DialogHeader>

        {/* Totals Summary */}
        <div className="grid grid-cols-3 gap-3 p-3 bg-muted/40 rounded-lg text-sm border my-2">
          <div>
            <div className="text-muted-foreground text-xs">
              {t('registerOps.customerChange.currentSubtotal')}
            </div>
            <div className="font-semibold text-base">${Number(diff.totalOldSubtotal).toFixed(2)}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">
              {t('registerOps.customerChange.newSubtotal')}
            </div>
            <div className="font-semibold text-base text-primary">
              ${Number(diff.totalNewSubtotal).toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">
              {t('registerOps.customerChange.netVariance')}
            </div>
            <div
              className={`font-semibold text-base ${
                isPositiveVariance ? 'text-destructive' : 'text-emerald-600'
              }`}
            >
              {isPositiveVariance ? '+' : ''}${Number(diff.totalVariance).toFixed(2)}
            </div>
          </div>
        </div>

        {/* Itemized Table */}
        <div className="flex-1 overflow-y-auto border rounded-md">
          <table className="w-full text-xs">
            <thead className="bg-muted text-muted-foreground sticky top-0">
              <tr>
                <th className="p-2 text-start">{t('registerOps.customerChange.colItem')}</th>
                <th className="p-2 text-center">{t('registerOps.customerChange.colQty')}</th>
                <th className="p-2 text-end">{t('registerOps.customerChange.colCurrent')}</th>
                <th className="p-2 text-center"></th>
                <th className="p-2 text-end">{t('registerOps.customerChange.colNewPrice')}</th>
                <th className="p-2 text-end">{t('registerOps.customerChange.colDiff')}</th>
                <th className="p-2 text-start">{t('registerOps.customerChange.colPriceList')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {diff.linesDiff.map((line) => {
                const diffNum = Number(line.priceDiff)
                const isDiff = Math.abs(diffNum) > 0.0001
                return (
                  <tr key={line.inventoryItemId} className={isDiff ? 'bg-amber-50/40 dark:bg-amber-950/20' : ''}>
                    <td className="p-2 font-medium">{line.name}</td>
                    <td className="p-2 text-center">{Number(line.quantity).toFixed(0)}</td>
                    <td className="p-2 text-end text-muted-foreground">
                      ${Number(line.oldUnitPrice).toFixed(2)}
                    </td>
                    <td className="p-2 text-center">
                      <ArrowRight className="h-3 w-3 inline text-muted-foreground rtl:rotate-180" />
                    </td>
                    <td className="p-2 text-end font-medium">
                      ${Number(line.newUnitPrice).toFixed(2)}
                    </td>
                    <td
                      className={`p-2 text-end font-semibold ${
                        diffNum > 0 ? 'text-amber-600' : diffNum < 0 ? 'text-emerald-600' : 'text-muted-foreground'
                      }`}
                    >
                      {diffNum > 0 ? '+' : ''}
                      {diffNum !== 0 ? `$${diffNum.toFixed(2)}` : '—'}
                    </td>
                    <td className="p-2">
                      {line.newPriceListCode ? (
                        <Badge variant="outline" className="text-[10px] px-1 py-0">
                          {line.newPriceListCode}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-[10px]">
                          {t('registerOps.customerChange.standardPriceList')}
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <DialogFooter className="gap-2 sm:gap-0 mt-3">
          <Button variant="outline" onClick={revertPendingCustomerChange} className="gap-1">
            <X className="h-4 w-4" /> {t('registerOps.customerChange.keepExisting')}
          </Button>
          <Button onClick={applyPendingCustomerChange} className="gap-1">
            <Check className="h-4 w-4" /> {t('registerOps.customerChange.applyRecalculated')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
