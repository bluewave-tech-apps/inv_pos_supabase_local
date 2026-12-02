/**
 * Inventory Transactions Route & Document Audit History View
 * Feature: 007-stock-balance-engine
 */

import React, { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  FileText,
  PackagePlus,
  ArrowRightLeft,
  PackageCheck,
  RotateCcw,
  SlidersHorizontal,
  RefreshCw,
  Clock,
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
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout'
import { OpeningStockModal } from '@/modules/stock-balance/components/stock-transactions/OpeningStockModal'
import { TransferDispatchModal } from '@/modules/stock-balance/components/stock-transactions/TransferDispatchModal'
import { TransferReceiptModal } from '@/modules/stock-balance/components/stock-transactions/TransferReceiptModal'
import { TransactionReversalDialog } from '@/modules/stock-balance/components/stock-transactions/TransactionReversalDialog'
import {
  listStockTransactionsServerFn,
  listWarehousesForStockServerFn,
} from '@/modules/stock-balance/api/stock-transactions.server'

export const Route = createFileRoute('/stock-balance/transactions')({
  component: InventoryTransactionsPage,
})

function InventoryTransactionsPage() {
  const { t } = useTranslation()
  const [isOpeningStockOpen, setIsOpeningStockOpen] = useState(false)
  const [isTransferDispatchOpen, setIsTransferDispatchOpen] = useState(false)
  const [isTransferReceiptOpen, setIsTransferReceiptOpen] = useState(false)
  const [selectedDispatchForReceipt, setSelectedDispatchForReceipt] = useState<any>(null)
  const [reversalTarget, setReversalTarget] = useState<any>(null)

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
        <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
        {t('common.refresh', 'Refresh')}
      </Button>

      <Button variant="outline" size="sm" onClick={() => setIsTransferDispatchOpen(true)}>
        <ArrowRightLeft className="w-4 h-4 mr-1.5" />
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
        <PackageCheck className="w-4 h-4 mr-1.5" />
        {t('stockBalance.receiveTransfer', 'Receive Transfer')}
      </Button>

      <Button
        size="sm"
        onClick={() => setIsOpeningStockOpen(true)}
        className="bg-primary text-primary-foreground hover:bg-primary-hover font-semibold text-xs"
      >
        <PackagePlus className="w-4 h-4 mr-1.5" />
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
        {/* Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-3 p-3 bg-muted/40 rounded-lg border">
          <SlidersHorizontal className="w-4 h-4 text-muted-foreground" />
          <span className="text-xs font-medium text-muted-foreground">Filters:</span>

          <select
            className="h-8 px-2.5 rounded-md border text-xs bg-background"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">All Document Types</option>
            <option value="OPENING_BALANCE">Opening Balance</option>
            <option value="PURCHASE_RECEIPT">Purchase Receipt</option>
            <option value="SALES_ISSUE">Sales Issue</option>
            <option value="SALES_RETURN">Sales Return</option>
            <option value="STOCK_ADJUSTMENT">Stock Adjustment</option>
            <option value="TRANSFER_DISPATCH">Transfer Dispatch</option>
            <option value="TRANSFER_RECEIPT">Transfer Receipt</option>
            <option value="INVENTORY_REVERSAL">Inventory Reversal</option>
            <option value="STOCK_RECONCILIATION">Stock Reconciliation</option>
          </select>

          <select
            className="h-8 px-2.5 rounded-md border text-xs bg-background"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="POSTED">POSTED</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="DRAFT">DRAFT</option>
            <option value="REVERSED">REVERSED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        </div>

        {/* Transactions Data Table */}
        <div className="border rounded-lg overflow-hidden bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Transaction #</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Lines</TableHead>
                <TableHead>Transaction Date</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="text-center w-[120px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    <div className="flex items-center justify-center gap-2">
                      <Clock className="w-4 h-4 animate-spin text-primary" />
                      Loading transactions...
                    </div>
                  </TableCell>
                </TableRow>
              ) : transactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-1">
                      <FileText className="w-6 h-6 text-muted-foreground/60" />
                      <p>No inventory transactions found.</p>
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
                        {tx.transactionType}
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
                          {tx.status}
                        </Badge>
                        {tx.transactionType === 'TRANSFER_DISPATCH' &&
                          tx.status === 'POSTED' &&
                          tx.receiptStatus && (
                            <Badge
                              variant={
                                tx.receiptStatus === 'FULLY_RECEIVED'
                                  ? 'success'
                                  : tx.receiptStatus === 'PARTIALLY_RECEIVED'
                                    ? 'warning'
                                    : 'info'
                              }
                              className="text-[10px] font-mono"
                            >
                              {tx.receiptStatus === 'FULLY_RECEIVED'
                                ? 'Received'
                                : tx.receiptStatus === 'PARTIALLY_RECEIVED'
                                  ? `Partial (${parseFloat(tx.totalRemainingInTransitQty || '0').toLocaleString(undefined, { maximumFractionDigits: 4 })} left)`
                                  : 'Pending Receipt'}
                            </Badge>
                          )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs">
                        <span className="font-medium">{tx.warehouseName}</span>
                        <span className="text-muted-foreground ml-1">({tx.warehouseCode})</span>
                        {tx.destinationWarehouseName && (
                          <span className="text-muted-foreground block text-[11px]">
                            → {tx.destinationWarehouseName}
                          </span>
                        )}
                        {tx.transactionType === 'TRANSFER_RECEIPT' && tx.referenceId && (
                          <span className="text-muted-foreground block text-[11px] font-mono">
                            Dispatch: {tx.referenceId}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">{tx.linesCount}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(tx.transactionDate).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                      {tx.notes || '—'}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        {tx.transactionType === 'TRANSFER_DISPATCH' && tx.status === 'POSTED' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className={
                              tx.receiptStatus === 'FULLY_RECEIVED'
                                ? 'h-7 w-7 text-muted-foreground hover:bg-muted'
                                : 'h-7 w-7 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950'
                            }
                            title={
                              tx.receiptStatus === 'FULLY_RECEIVED'
                                ? 'View Transfer Receipt History (Fully Received)'
                                : 'Confirm Transfer Receipt'
                            }
                            onClick={() => handleOpenReceiptForTx(tx)}
                          >
                            <PackageCheck className="h-3.5 w-3.5" />
                          </Button>
                        )}

                        {tx.status === 'POSTED' && tx.transactionType !== 'INVENTORY_REVERSAL' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950"
                            title="Execute Compensatory Reversal"
                            onClick={() => setReversalTarget(tx)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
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
      </div>
    </StockBalanceLayout>
  )
}
