/**
 * Inventory Transactions Route & Document Audit History View
 * Feature: 007-stock-balance-engine (US1 / T015, US6 / T047, US7 / T051)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  FileText,
  PackagePlus,
  ArrowRightLeft,
  PackageCheck,
  RotateCcw,
  SlidersHorizontal,
  RefreshCw,
  Clock,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { OpeningStockModal } from '@/modules/inventory/components/stock-transactions/OpeningStockModal';
import { TransferDispatchModal } from '@/modules/inventory/components/stock-transactions/TransferDispatchModal';
import { TransferReceiptModal } from '@/modules/inventory/components/stock-transactions/TransferReceiptModal';
import { TransactionReversalDialog } from '@/modules/inventory/components/stock-transactions/TransactionReversalDialog';
import {
  listStockTransactionsServerFn,
  listWarehousesForStockServerFn,
} from '@/modules/inventory/api/stock-transactions.server';
import { useQuery } from '@tanstack/react-query';

export const Route = createFileRoute('/inventory/stock/transactions')({
  component: InventoryTransactionsPage,
});

export function InventoryTransactionsPage() {
  const [isOpeningStockOpen, setIsOpeningStockOpen] = useState(false);
  const [isTransferDispatchOpen, setIsTransferDispatchOpen] = useState(false);
  const [isTransferReceiptOpen, setIsTransferReceiptOpen] = useState(false);
  const [selectedDispatchForReceipt, setSelectedDispatchForReceipt] = useState<any>(null);
  const [reversalTarget, setReversalTarget] = useState<any>(null);

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');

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
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
  });

  const transactions = txResponse?.data ?? [];

  const handleOpenReceiptForTx = (tx: any) => {
    setSelectedDispatchForReceipt({
      id: tx.id,
      transactionNumber: tx.transactionNumber,
      destinationWarehouseId: tx.destinationWarehouseId,
      destinationWarehouseName: tx.destinationWarehouseName,
    });
    setIsTransferReceiptOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link
              to={'/inventory/stock' as any}
              className="text-muted-foreground hover:text-foreground inline-flex items-center text-sm"
            >
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Stock Balances
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory Transactions</h1>
          <p className="text-sm text-muted-foreground">
            Authoritative documents affecting physical inventory balances across all warehouses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Refresh
          </Button>

          <Button variant="outline" size="sm" onClick={() => setIsTransferDispatchOpen(true)}>
            <ArrowRightLeft className="w-4 h-4 mr-1.5" />
            Dispatch Transfer
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSelectedDispatchForReceipt(null);
              setIsTransferReceiptOpen(true);
            }}
          >
            <PackageCheck className="w-4 h-4 mr-1.5" />
            Receive Transfer
          </Button>

          <Button size="sm" onClick={() => setIsOpeningStockOpen(true)}>
            <PackagePlus className="w-4 h-4 mr-1.5" />
            Post Opening Balance
          </Button>
        </div>
      </div>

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
                          className="h-7 w-7 text-emerald-600 hover:bg-emerald-50"
                          title="Confirm Transfer Receipt"
                          onClick={() => handleOpenReceiptForTx(tx)}
                        >
                          <PackageCheck className="h-3.5 w-3.5" />
                        </Button>
                      )}

                      {tx.status === 'POSTED' && tx.transactionType !== 'INVENTORY_REVERSAL' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-amber-600 hover:bg-amber-50"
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
          setIsTransferReceiptOpen(false);
          setSelectedDispatchForReceipt(null);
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
  );
}

export default InventoryTransactionsPage;
