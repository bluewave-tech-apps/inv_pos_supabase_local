/**
 * Inventory Transactions Route & Document Audit History View
 * Feature: 007-stock-balance-engine
 */

import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  FileText,
  PackagePlus,
  ArrowRightLeft,
  PackageCheck,
  RotateCcw,
  Undo2,
  ExternalLink,
  SlidersHorizontal,
  RefreshCw,
  Clock,
  Truck,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import i18n from '@/lib/i18n'
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { requirePermission } from '@/modules/rbac/utils/route-guards'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout'
import { OpeningStockModal } from '@/modules/stock-balance/components/stock-transactions/OpeningStockModal'
import { TransferDispatchModal } from '@/modules/stock-balance/components/stock-transactions/TransferDispatchModal'
import { TransferReceiptModal } from '@/modules/stock-balance/components/stock-transactions/TransferReceiptModal'
import { TransferRecallDialog } from '@/modules/stock-balance/components/stock-transactions/TransferRecallDialog'
import { TransactionReversalDialog } from '@/modules/stock-balance/components/stock-transactions/TransactionReversalDialog'
import {
  listStockTransactionsServerFn,
  listWarehousesForStockServerFn,
} from '@/modules/stock-balance/api/stock-transactions.server'

export const Route = createFileRoute('/stock-balance/transactions')({
  beforeLoad: async () => {
    await requirePermission('inventory.stock.view', '/stock-balance/transactions')
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('stockBalance:seo.transactionsTitle', 'Stock Transactions | Inventory ERP'),
      description: i18n.t(
        'stockBalance:seo.transactionsDescription',
        'Manage opening stock, inter-warehouse transfers, and auditable inventory adjustments.'
      ),
    }),
  }),
  component: InventoryTransactionsPage,
})

function InventoryTransactionsPage() {
  const { t, i18n: i18nInstance } = useTranslation()
  const { hasPermission } = useAuthorization()
  const canApproveAdjustments = hasPermission('inventory.adjustments.approve')

  const [isOpeningStockOpen, setIsOpeningStockOpen] = useState(false)
  const [isTransferDispatchOpen, setIsTransferDispatchOpen] = useState(false)
  const [isTransferReceiptOpen, setIsTransferReceiptOpen] = useState(false)
  const [selectedDispatchForReceipt, setSelectedDispatchForReceipt] = useState<any>(null)
  const [reversalTarget, setReversalTarget] = useState<any>(null)
  const [recallTarget, setRecallTarget] = useState<any>(null)
  const [lastDispatchedBanner, setLastDispatchedBanner] = useState<{
    transactionId: string
    transactionNumber: string
    destinationWarehouseId: string
    destinationWarehouseName?: string
  } | null>(null)

  const [statusFilter, setStatusFilter] = useState<string>('')
  const [typeFilter, setTypeFilter] = useState<string>('')

  const {
    data: txResponse,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['inventory-transactions', statusFilter, typeFilter],
    queryFn: () =>
      listStockTransactionsServerFn({
        data: {
          status: statusFilter || undefined,
          type: typeFilter || undefined,
        },
      }),
  })

  const { data: warehouses = [] } = useQuery({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
  })

  const transactions = txResponse?.data ?? []

  const handleOpenReceiptForTx = (tx: any) => {
    setSelectedDispatchForReceipt({
      id: tx.id,
      transactionNumber: tx.transactionNumber,
      destinationWarehouseId: tx.destinationWarehouseId,
      destinationWarehouseName: tx.destinationWarehouseName,
    })
    setIsTransferReceiptOpen(true)
  }

  const actions = (
    <>
      <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
        <RefreshCw className={`w-4 h-4 me-1.5 ${isLoading ? 'animate-spin' : ''}`} />
        {t('common.refresh', 'Refresh')}
      </Button>

      <Button variant="outline" size="sm" onClick={() => setIsTransferDispatchOpen(true)}>
        <ArrowRightLeft className="w-4 h-4 me-1.5" />
        {t('stockBalance.dispatchTransfer', 'Dispatch Transfer')}
      </Button>

      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setSelectedDispatchForReceipt(null)
          setIsTransferReceiptOpen(true)
        }}
      >
        <PackageCheck className="w-4 h-4 me-1.5" />
        {t('stockBalance.receiveTransfer', 'Receive Transfer')}
      </Button>

      <Button
        size="sm"
        onClick={() => setIsOpeningStockOpen(true)}
        className="bg-primary text-primary-foreground hover:bg-primary-hover font-semibold text-xs"
      >
        <PackagePlus className="w-4 h-4 me-1.5" />
        {t('stockBalance.openingStock', 'Opening Stock')}
      </Button>
    </>
  )

  return (
    <StockBalanceLayout
      title={t('stockBalance.transactionsTitle', 'Stock Transactions & Moves')}
      description={t(
        'stockBalance.transactionsSubtitle',
        'Authoritative documents affecting physical inventory balances across all warehouses.'
      )}
      actions={actions}
    >
      <div className="space-y-6">
        {lastDispatchedBanner && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-foreground">
                  {t('stockBalance.transactions.banner.title', {
                    number: lastDispatchedBanner.transactionNumber,
                  })}
                </p>
                <p className="text-muted-foreground mt-0.5">
                  {t('stockBalance.transactions.banner.description', {
                    destination:
                      lastDispatchedBanner.destinationWarehouseName ||
                      t('stockBalance.transactions.banner.defaultDestination', 'the destination warehouse'),
                  })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => {
                  setSelectedDispatchForReceipt({
                    id: lastDispatchedBanner.transactionId,
                    transactionNumber: lastDispatchedBanner.transactionNumber,
                    destinationWarehouseId: lastDispatchedBanner.destinationWarehouseId,
                    destinationWarehouseName: lastDispatchedBanner.destinationWarehouseName,
                  })
                  setIsTransferReceiptOpen(true)
                }}
              >
                <PackageCheck className="w-3.5 h-3.5 me-1" />
                {t('stockBalance.transactions.banner.receiveNow', 'Receive Now')}
              </Button>
              <Button asChild type="button" variant="outline" size="sm" className="h-7 text-xs">
                <Link
                  to="/stock-balance/in-transit"
                  search={{ search: lastDispatchedBanner.transactionNumber }}
                >
                  {t('stockBalance.transactions.banner.openInTransit', 'Open In-Transit Workbench')}
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground"
                onClick={() => setLastDispatchedBanner(null)}
                aria-label={t('stockBalance.transactions.banner.dismiss', 'Dismiss dispatch banner')}
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-3 p-3 bg-muted/40 rounded-lg border">
          <SlidersHorizontal className="w-4 h-4 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">
            {t('stockBalance.transactions.filtersLabel', 'Filters:')}
          </span>

          <select
            className="h-8 px-2.5 rounded-md border text-xs bg-background"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label={t('stockBalance.transactions.table.type', 'Type')}
          >
            <option value="">{t('stockBalance.transactions.allDocumentTypes', 'All Document Types')}</option>
            <option value="OPENING_BALANCE">{t('stockBalance.transactionTypes.OPENING_BALANCE', 'Opening Balance')}</option>
            <option value="PURCHASE_RECEIPT">{t('stockBalance.transactionTypes.PURCHASE_RECEIPT', 'Purchase Receipt')}</option>
            <option value="SALES_ISSUE">{t('stockBalance.transactionTypes.SALES_ISSUE', 'Sales Issue')}</option>
            <option value="SALES_RETURN">{t('stockBalance.transactionTypes.SALES_RETURN', 'Sales Return')}</option>
            <option value="STOCK_ADJUSTMENT">{t('stockBalance.transactionTypes.STOCK_ADJUSTMENT', 'Stock Adjustment')}</option>
            <option value="TRANSFER_DISPATCH">{t('stockBalance.transactionTypes.TRANSFER_DISPATCH', 'Transfer Dispatch')}</option>
            <option value="TRANSFER_RECEIPT">{t('stockBalance.transactionTypes.TRANSFER_RECEIPT', 'Transfer Receipt')}</option>
            <option value="INVENTORY_REVERSAL">{t('stockBalance.transactionTypes.INVENTORY_REVERSAL', 'Inventory Reversal')}</option>
            <option value="STOCK_RECONCILIATION">{t('stockBalance.transactionTypes.STOCK_RECONCILIATION', 'Stock Reconciliation')}</option>
          </select>

          <select
            className="h-8 px-2.5 rounded-md border text-xs bg-background"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label={t('stockBalance.transactions.table.status', 'Status')}
          >
            <option value="">{t('stockBalance.transactions.allStatuses', 'All Statuses')}</option>
            <option value="POSTED">{t('stockBalance.transactionStatuses.POSTED', 'Posted')}</option>
            <option value="SUBMITTED">{t('stockBalance.transactionStatuses.SUBMITTED', 'Submitted')}</option>
            <option value="DRAFT">{t('stockBalance.transactionStatuses.DRAFT', 'Draft')}</option>
            <option value="REVERSED">{t('stockBalance.transactionStatuses.REVERSED', 'Reversed')}</option>
            <option value="CANCELLED">{t('stockBalance.transactionStatuses.CANCELLED', 'Cancelled')}</option>
          </select>
        </div>

        {/* Transactions Data Table */}
        <div className="border rounded-lg overflow-hidden bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('stockBalance.transactions.table.transactionNumber', 'Transaction #')}</TableHead>
                <TableHead>{t('stockBalance.transactions.table.type', 'Type')}</TableHead>
                <TableHead>{t('stockBalance.transactions.table.status', 'Status')}</TableHead>
                <TableHead>{t('stockBalance.transactions.table.warehouse', 'Warehouse')}</TableHead>
                <TableHead>{t('stockBalance.transactions.table.lines', 'Lines')}</TableHead>
                <TableHead>{t('stockBalance.transactions.table.transactionDate', 'Transaction Date')}</TableHead>
                <TableHead>{t('stockBalance.transactions.table.notes', 'Notes')}</TableHead>
                <TableHead className="text-center w-[120px]">{t('stockBalance.transactions.table.actions', 'Actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    <div className="flex items-center justify-center gap-2">
                      <Clock className="w-4 h-4 animate-spin text-primary" />
                      {t('stockBalance.transactions.table.loading', 'Loading transactions...')}
                    </div>
                  </TableCell>
                </TableRow>
              ) : transactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-1">
                      <FileText className="w-6 h-6 text-muted-foreground/60" />
                      <p>{t('stockBalance.transactions.table.empty', 'No inventory transactions found.')}</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                transactions.map((tx) => (
                  <TableRow key={tx.id} className="hover:bg-muted/30">
                    <TableCell className="font-mono font-medium text-xs">
                      {tx.transactionNumber}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {t(`stockBalance.transactionTypes.${tx.transactionType}`, tx.transactionType)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          className={
                            tx.status === 'POSTED'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : tx.status === 'REVERSED'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-muted text-muted-foreground'
                          }
                        >
                          {t(`stockBalance.transactionStatuses.${tx.status}`, tx.status)}
                        </Badge>
                        {tx.transactionType === 'TRANSFER_DISPATCH' &&
                          tx.status === 'POSTED' &&
                          !tx.isFormalTransfer &&
                          tx.receiptStatus && (
                            <Badge
                              variant={
                                tx.receiptStatus === 'FULLY_RECEIVED'
                                  ? 'success'
                                  : tx.receiptStatus === 'PARTIALLY_RECEIVED'
                                    ? 'warning'
                                    : tx.receiptStatus === 'RETURNED_TO_SOURCE'
                                      ? 'secondary'
                                      : 'info'
                              }
                              className="text-[10px] font-mono"
                            >
                              {tx.receiptStatus === 'FULLY_RECEIVED'
                                ? t('stockBalance.transactions.receiptStatus.FULLY_RECEIVED', 'Received')
                                : tx.receiptStatus === 'PARTIALLY_RECEIVED'
                                  ? t('stockBalance.transactions.receiptStatus.PARTIALLY_RECEIVED', {
                                      qty: formatLocaleNumber(
                                        parseFloat(tx.totalRemainingInTransitQty || '0'),
                                        i18nInstance.language,
                                        { maximumFractionDigits: 4 }
                                      ),
                                    })
                                  : tx.receiptStatus === 'RETURNED_TO_SOURCE'
                                    ? t('stockBalance.transactions.receiptStatus.RETURNED_TO_SOURCE', 'Returned to Source')
                                    : t('stockBalance.transactions.receiptStatus.PENDING', 'Pending Receipt')}
                            </Badge>
                          )}
                        {tx.isFormalTransfer && tx.formalTransferNumber && (
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {tx.formalTransferNumber}
                            {tx.formalTransferStatus ? ` • ${tx.formalTransferStatus}` : ''}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs">
                        <span className="font-medium">{tx.warehouseName}</span>
                        <span className="text-muted-foreground ms-1">({tx.warehouseCode})</span>
                        {tx.destinationWarehouseName && (
                          <span className="text-muted-foreground block text-[11px]">
                            → {tx.destinationWarehouseName}
                          </span>
                        )}
                        {tx.transactionType === 'TRANSFER_RECEIPT' && tx.referenceId && (
                          <span className="text-muted-foreground block text-[11px] font-mono">
                            {tx.referenceType === 'TRANSFER_DISPATCH_RECALL'
                              ? t('stockBalance.transactions.table.recalledRef', { ref: tx.referenceId })
                              : t('stockBalance.transactions.table.dispatchRef', { ref: tx.referenceId })}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {formatLocaleNumber(tx.linesCount, i18nInstance.language)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatLocaleDateTime(tx.transactionDate, i18nInstance.language)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                      {tx.notes || '—'}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        {tx.isFormalTransfer ? (
                          <>
                            {tx.formalTransferId && (
                              <Button
                                asChild
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950"
                                title={t('stockBalance.transactions.tooltips.openFormalTransfer', {
                                  number: tx.formalTransferNumber || '',
                                })}
                              >
                                <Link
                                  to="/inventory/transfers/$transferId"
                                  params={{ transferId: tx.formalTransferId }}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Link>
                              </Button>
                            )}
                            <span
                              className="inline-flex"
                              title={t(
                                'stockBalance.transactions.tooltips.fr029FormalProhibited',
                                'Posted transfer documents cannot be reversed directly (011 FR-029). Use formal receiving or transfer exception reconciliation.'
                              )}
                            >
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled
                                className="h-7 w-7 opacity-40 cursor-not-allowed"
                                aria-label={t(
                                  'stockBalance.transactions.tooltips.fr029ProhibitedAria',
                                  'Direct reversal prohibited by FR-029'
                                )}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            </span>
                          </>
                        ) : tx.transactionType === 'TRANSFER_DISPATCH' &&
                          tx.status === 'POSTED' ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={
                                tx.receiptStatus === 'FULLY_RECEIVED' ||
                                tx.receiptStatus === 'RETURNED_TO_SOURCE'
                                  ? 'h-7 w-7 text-muted-foreground hover:bg-muted'
                                  : 'h-7 w-7 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950'
                              }
                              title={
                                tx.receiptStatus === 'RETURNED_TO_SOURCE'
                                  ? t(
                                      'stockBalance.transactions.tooltips.viewRecallHistory',
                                      'View Transfer Recall History (Returned to Source)'
                                    )
                                  : tx.receiptStatus === 'FULLY_RECEIVED'
                                    ? t(
                                        'stockBalance.transactions.tooltips.viewReceiptHistory',
                                        'View Transfer Receipt History (Fully Received)'
                                      )
                                    : t(
                                        'stockBalance.transactions.tooltips.confirmTransferReceipt',
                                        'Confirm Transfer Receipt'
                                      )
                              }
                              onClick={() => handleOpenReceiptForTx(tx)}
                            >
                              <PackageCheck className="h-3.5 w-3.5" />
                            </Button>

                            {tx.canRecallToSource ? (
                              <span
                                className="inline-flex"
                                title={
                                  canApproveAdjustments
                                    ? t(
                                        'stockBalance.transactions.tooltips.recallToSource',
                                        'Recall Remaining Transit Stock to Source Warehouse'
                                      )
                                    : t(
                                        'stockBalance.transactions.tooltips.recallDenied',
                                        'Requires inventory.adjustments.approve permission to recall dispatch'
                                      )
                                }
                              >
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={!canApproveAdjustments}
                                  className="h-7 w-7 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950 disabled:opacity-40"
                                  onClick={() => setRecallTarget(tx)}
                                  aria-label={t(
                                    'stockBalance.transactions.tooltips.recallAria',
                                    'Recall transfer dispatch to source'
                                  )}
                                >
                                  <Undo2 className="h-3.5 w-3.5" />
                                </Button>
                              </span>
                            ) : (
                              <span
                                className="inline-flex"
                                title={t(
                                  'stockBalance.transactions.tooltips.fr029DispatchSettled',
                                  'Posted transfer dispatches cannot be reversed directly (011 FR-029). All transit stock has already been settled.'
                                )}
                              >
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled
                                  className="h-7 w-7 opacity-40 cursor-not-allowed"
                                  aria-label={t(
                                    'stockBalance.transactions.tooltips.fr029ProhibitedAria',
                                    'Direct reversal prohibited by FR-029'
                                  )}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              </span>
                            )}
                          </>
                        ) : tx.transactionType === 'TRANSFER_RECEIPT' &&
                          tx.status === 'POSTED' ? (
                          <span
                            className="inline-flex"
                            title={t(
                              'stockBalance.transactions.tooltips.fr029ReceiptProhibited',
                              'Posted transfer receipts cannot be reversed directly (011 FR-029).'
                            )}
                          >
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled
                              className="h-7 w-7 opacity-40 cursor-not-allowed"
                              aria-label={t(
                                'stockBalance.transactions.tooltips.fr029ProhibitedAria',
                                'Direct reversal prohibited by FR-029'
                              )}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          </span>
                        ) : (
                          tx.canReverse && (
                            <span
                              className="inline-flex"
                              title={
                                canApproveAdjustments
                                  ? t(
                                      'stockBalance.transactions.tooltips.reverseTransaction',
                                      'Execute Compensatory Reversal'
                                    )
                                  : t(
                                      'stockBalance.transactions.tooltips.reverseDenied',
                                      'Requires inventory.adjustments.approve permission to reverse'
                                    )
                              }
                            >
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={!canApproveAdjustments}
                                className="h-7 w-7 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950 disabled:opacity-40"
                                onClick={() => setReversalTarget(tx)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            </span>
                          )
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Opening Stock Modal Wizard */}
        <OpeningStockModal
          isOpen={isOpeningStockOpen}
          onClose={() => setIsOpeningStockOpen(false)}
          onSuccess={() => refetch()}
          warehouses={warehouses}
        />

        {/* Transfer Dispatch Modal */}
        <TransferDispatchModal
          isOpen={isTransferDispatchOpen}
          onClose={() => setIsTransferDispatchOpen(false)}
          onDispatched={(info) => setLastDispatchedBanner(info)}
          onSuccess={() => refetch()}
          warehouses={warehouses}
        />

        {/* Transfer Receipt Modal */}
        <TransferReceiptModal
          isOpen={isTransferReceiptOpen}
          onClose={() => {
            setIsTransferReceiptOpen(false)
            setSelectedDispatchForReceipt(null)
          }}
          onSuccess={() => refetch()}
          initialDispatchTx={selectedDispatchForReceipt}
          warehouses={warehouses}
        />

        {/* Transaction Reversal Dialog */}
        <TransactionReversalDialog
          isOpen={!!reversalTarget}
          onClose={() => setReversalTarget(null)}
          onSuccess={() => refetch()}
          targetTransaction={reversalTarget}
        />

        {/* Standalone Transfer Dispatch Recall Dialog */}
        <TransferRecallDialog
          isOpen={!!recallTarget}
          onClose={() => setRecallTarget(null)}
          onSuccess={() => refetch()}
          targetDispatch={recallTarget}
        />
      </div>
    </StockBalanceLayout>
  )
}
