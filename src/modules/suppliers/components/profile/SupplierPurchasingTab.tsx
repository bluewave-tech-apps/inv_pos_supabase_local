/**
 * Supplier Purchasing & Goods Receipt Master Profile Tab
 * Feature: 009-supplier-management (US9: T060)
 * @module modules/suppliers/components/profile/SupplierPurchasingTab
 */

import { useQuery } from '@tanstack/react-query'
import { Clock, DollarSign, PackageCheck, ShoppingBag, Truck } from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLocaleCurrency, formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format'
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext'
import {
  getSupplierGoodsReceiptsServerFn,
  getSupplierPurchaseOrdersServerFn,
  getSupplierPurchasingMetricsServerFn,
} from '../../api/supplier-purchasing.api'
import type { SupplierDetailDTO } from '../../types/supplier.types'

interface SupplierPurchasingTabProps {
  supplier: SupplierDetailDTO
}

export const SupplierPurchasingTab: React.FC<SupplierPurchasingTabProps> = ({ supplier }) => {
  const { t, i18n } = useTranslation('suppliers')
  const companyCurrency = useCompanyCurrency()
  const [activeSubView, setActiveSubView] = useState<'orders' | 'receipts'>('orders')

  // Purchasing metrics
  const { data: metrics } = useQuery({
    queryKey: ['supplier-purchasing-metrics', supplier.id],
    queryFn: async () => {
      return await getSupplierPurchasingMetricsServerFn({ data: supplier.id })
    },
  })

  // Purchase Orders
  const { data: orders = [], isLoading: isLoadingOrders } = useQuery({
    queryKey: ['supplier-purchase-orders', supplier.id],
    queryFn: async () => {
      return await getSupplierPurchaseOrdersServerFn({ data: supplier.id })
    },
  })

  // Goods Receipts
  const { data: receipts = [], isLoading: isLoadingReceipts } = useQuery({
    queryKey: ['supplier-goods-receipts', supplier.id],
    queryFn: async () => {
      return await getSupplierGoodsReceiptsServerFn({ data: supplier.id })
    },
  })

  const displayCurrency = supplier.currencyCode || companyCurrency.code || 'EGP'
  const formatMoney = (val: string) =>
    formatLocaleCurrency(parseFloat(val) || 0, displayCurrency, i18n.language)

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">
                {t('purchasing.lifetimeSpend')}
              </span>
              <span
                dir="ltr"
                className="text-lg font-bold text-foreground font-mono mt-0.5 inline-block"
              >
                {metrics ? formatMoney(metrics.totalSpendAmount) : t('common.none')}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">
                {t('purchasing.totalOrders')}
              </span>
              <span className="text-lg font-bold text-foreground font-mono mt-0.5 block">
                {metrics
                  ? formatLocaleNumber(metrics.totalOrdersCount, i18n.language)
                  : t('common.none')}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/40">
              <ShoppingBag className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">
                {t('purchasing.openOrders')}
              </span>
              <span className="text-lg font-bold text-amber-600 font-mono mt-0.5 block">
                {metrics
                  ? formatLocaleNumber(metrics.openOrdersCount, i18n.language)
                  : t('common.none')}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/40">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">
                {t('purchasing.completedReceipts')}
              </span>
              <span className="text-lg font-bold text-emerald-600 font-mono mt-0.5 block">
                {metrics
                  ? formatLocaleNumber(metrics.completedReceiptsCount, i18n.language)
                  : t('common.none')}
              </span>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40">
              <PackageCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant={activeSubView === 'orders' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setActiveSubView('orders')}
              className="h-8 text-xs gap-1.5"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>
                {t('purchasing.tabOrders', {
                  count: formatLocaleNumber(orders.length, i18n.language),
                })}
              </span>
            </Button>
            <Button
              variant={activeSubView === 'receipts' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setActiveSubView('receipts')}
              className="h-8 text-xs gap-1.5"
            >
              <Truck className="h-3.5 w-3.5" />
              <span>
                {t('purchasing.tabReceipts', {
                  count: formatLocaleNumber(receipts.length, i18n.language),
                })}
              </span>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {activeSubView === 'orders' ? (
            isLoadingOrders ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                {t('purchasing.loadingOrders')}
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-lg bg-muted/20">
                {t('purchasing.emptyOrders')}
              </div>
            ) : (
              <div className="rounded-lg border border-border/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="text-xs">{t('purchasing.colPoNumber')}</TableHead>
                      <TableHead className="text-xs">{t('purchasing.colStatus')}</TableHead>
                      <TableHead className="text-xs">{t('purchasing.colOrderDate')}</TableHead>
                      <TableHead className="text-xs">{t('purchasing.colDeliveryDue')}</TableHead>
                      <TableHead className="text-xs">
                        {t('purchasing.colWarehouseBranch')}
                      </TableHead>
                      <TableHead className="text-xs text-end">
                        {t('purchasing.colOrderTotal')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {orders.map((po) => (
                      <TableRow key={po.id} className="text-xs">
                        <TableCell>
                          <span
                            dir="ltr"
                            className="font-mono font-semibold text-foreground inline-block"
                          >
                            {po.poNumber}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="font-semibold text-[11px] px-2 py-0.5 rounded-full bg-muted text-foreground">
                            {po.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono">
                          {formatLocaleDate(po.orderDate, i18n.language)}
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono">
                          {po.expectedDeliveryDate
                            ? formatLocaleDate(po.expectedDeliveryDate, i18n.language)
                            : t('common.none')}
                        </TableCell>
                        <TableCell>
                          <span className="font-medium text-foreground block">
                            {po.warehouseName}
                          </span>
                          <span className="text-[10px] text-muted-foreground block">
                            {po.branchName}
                          </span>
                        </TableCell>
                        <TableCell className="text-end font-mono font-bold text-foreground">
                          <span dir="ltr" className="inline-block">
                            {formatMoney(po.grandTotal)}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )
          ) : isLoadingReceipts ? (
            <div className="text-center py-8 text-xs text-muted-foreground">
              {t('purchasing.loadingReceipts')}
            </div>
          ) : receipts.length === 0 ? (
            <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-lg bg-muted/20">
              {t('purchasing.emptyReceipts')}
            </div>
          ) : (
            <div className="rounded-lg border border-border/80 overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="text-xs">{t('purchasing.colReceiptNumber')}</TableHead>
                    <TableHead className="text-xs">{t('purchasing.colPurchaseOrder')}</TableHead>
                    <TableHead className="text-xs">{t('purchasing.colStatus')}</TableHead>
                    <TableHead className="text-xs">{t('purchasing.colDeliveryNote')}</TableHead>
                    <TableHead className="text-xs">{t('purchasing.colReceivedDate')}</TableHead>
                    <TableHead className="text-xs">
                      {t('purchasing.colReceivingWarehouse')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receipts.map((rcpt) => (
                    <TableRow key={rcpt.id} className="text-xs">
                      <TableCell>
                        <span
                          dir="ltr"
                          className="font-mono font-semibold text-foreground inline-block"
                        >
                          {rcpt.receiptNumber}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        <span dir="ltr" className="font-mono inline-block">
                          {rcpt.poNumber}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="font-semibold text-[11px] px-2 py-0.5 rounded-full bg-muted text-foreground">
                          {rcpt.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground font-mono">
                        {rcpt.deliveryNoteNumber || t('common.none')}
                      </TableCell>
                      <TableCell className="text-muted-foreground font-mono">
                        {formatLocaleDate(rcpt.receivedDate, i18n.language)}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        {rcpt.warehouseName}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
