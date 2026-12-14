/**
 * In-Transit Shipments Tracking & Resolution Route
 * Feature: 007-stock-balance-engine & 011-inventory-transfers
 */

import React, { useEffect, useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { ArrowRightLeft, PackageCheck, RefreshCw, Truck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { requirePermission } from '@/modules/rbac/utils/route-guards';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout';
import { InTransitKPICards } from '@/modules/stock-balance/components/in-transit/InTransitKPICards';
import { InTransitFilterBar } from '@/modules/stock-balance/components/in-transit/InTransitFilterBar';
import { InTransitShipmentsTable } from '@/modules/stock-balance/components/in-transit/InTransitShipmentsTable';
import { TransferDispatchModal } from '@/modules/stock-balance/components/stock-transactions/TransferDispatchModal';
import { TransferReceiptModal } from '@/modules/stock-balance/components/stock-transactions/TransferReceiptModal';
import { TransferRecallDialog } from '@/modules/stock-balance/components/stock-transactions/TransferRecallDialog';
import { listInTransitShipmentsServerFn } from '@/modules/stock-balance/api/in-transit.server';
import { listBranchesForStockServerFn } from '@/modules/stock-balance/api/stock-balances.server';
import { listWarehousesForStockServerFn } from '@/modules/stock-balance/api/stock-transactions.server';
import type {
  InTransitShipmentDTO,
  InTransitSourceType,
  InTransitStatusView,
} from '@/modules/stock-balance/types/stock-balance.types';

const inTransitSearchSchema = z.object({
  search: z.string().optional(),
  destinationWarehouseId: z.string().optional(),
  originWarehouseId: z.string().optional(),
  branchId: z.string().optional(),
  statusView: z
    .enum(['ACTIVE', 'PENDING', 'PARTIAL', 'OVERDUE', 'SETTLED', 'ALL'])
    .optional(),
  sourceType: z.enum(['STANDALONE_DISPATCH', 'FORMAL_TRANSFER']).optional(),
});

export const Route = createFileRoute('/stock-balance/in-transit')({
  beforeLoad: async () => {
    await requirePermission('inventory.stock.view', '/stock-balance/in-transit');
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('stockBalance:seo.inTransitTitle', 'In-Transit Stock | Inventory ERP'),
      description: i18n.t(
        'stockBalance:seo.inTransitDescription',
        'Track inter-warehouse dispatches, monitor SLA aging, and confirm receipt or recall stock.'
      ),
    }),
  }),
  validateSearch: (search) => inTransitSearchSchema.parse(search),
  component: InTransitStockPage,
});

function InTransitStockPage() {
  const { t } = useTranslation();
  const routeSearch = Route.useSearch();
  const { hasPermission } = useAuthorization();
  const canApproveAdjustments = hasPermission('inventory.adjustments.approve');

  const [localSearch, setLocalSearch] = useState(routeSearch.search ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(routeSearch.search ?? '');
  const [branchId, setBranchId] = useState(routeSearch.branchId ?? 'ALL');
  const [originWarehouseId, setOriginWarehouseId] = useState(
    routeSearch.originWarehouseId ?? ''
  );
  const [destinationWarehouseId, setDestinationWarehouseId] = useState(
    routeSearch.destinationWarehouseId ?? ''
  );
  const [statusView, setStatusView] = useState<InTransitStatusView>(
    routeSearch.statusView ?? 'ACTIVE'
  );
  const [sourceType, setSourceType] = useState<InTransitSourceType | 'ALL'>(
    routeSearch.sourceType ?? 'ALL'
  );

  const [isDispatchOpen, setIsDispatchOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [selectedDispatchForReceipt, setSelectedDispatchForReceipt] = useState<{
    id: string;
    transactionNumber: string;
    destinationWarehouseId?: string;
    destinationWarehouseName?: string;
  } | null>(null);
  const [recallTarget, setRecallTarget] = useState<{
    id: string;
    transactionNumber: string;
    warehouseName?: string;
    destinationWarehouseName?: string | null;
  } | null>(null);
  const [lastDispatchedBanner, setLastDispatchedBanner] = useState<{
    transactionId: string;
    transactionNumber: string;
    destinationWarehouseId: string;
    destinationWarehouseName?: string;
  } | null>(null);

  // Sync URL search params when navigating from Stock Overview or toast links
  useEffect(() => {
    if (routeSearch.search !== undefined) {
      setLocalSearch(routeSearch.search);
      setDebouncedSearch(routeSearch.search);
    }
    if (routeSearch.destinationWarehouseId !== undefined) {
      setDestinationWarehouseId(routeSearch.destinationWarehouseId);
    }
    if (routeSearch.originWarehouseId !== undefined) {
      setOriginWarehouseId(routeSearch.originWarehouseId);
    }
    if (routeSearch.branchId !== undefined) {
      setBranchId(routeSearch.branchId);
    }
    if (routeSearch.statusView !== undefined) {
      setStatusView(routeSearch.statusView);
    }
    if (routeSearch.sourceType !== undefined) {
      setSourceType(routeSearch.sourceType);
    }
  }, [
    routeSearch.search,
    routeSearch.destinationWarehouseId,
    routeSearch.originWarehouseId,
    routeSearch.branchId,
    routeSearch.statusView,
    routeSearch.sourceType,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(localSearch);
    }, 250);
    return () => clearTimeout(timer);
  }, [localSearch]);

  const { data: branches = [] } = useQuery({
    queryKey: ['stock-branches-dropdown'],
    queryFn: () => listBranchesForStockServerFn(),
  });

  const { data: warehouses = [] } = useQuery({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
  });

  const {
    data: response,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      'in-transit-shipments',
      statusView,
      sourceType,
      branchId,
      originWarehouseId,
      destinationWarehouseId,
      debouncedSearch,
    ],
    queryFn: () =>
      listInTransitShipmentsServerFn({
        data: {
          statusView,
          sourceType: sourceType === 'ALL' ? undefined : sourceType,
          branchId: branchId === 'ALL' ? undefined : branchId,
          originWarehouseId: originWarehouseId || undefined,
          destinationWarehouseId: destinationWarehouseId || undefined,
          search: debouncedSearch || undefined,
        },
      }),
  });

  const shipments = response?.data ?? [];
  const kpi = response?.kpi;

  const handleResetAll = () => {
    setLocalSearch('');
    setDebouncedSearch('');
    setBranchId('ALL');
    setOriginWarehouseId('');
    setDestinationWarehouseId('');
    setStatusView('ACTIVE');
    setSourceType('ALL');
  };

  const handleOpenReceipt = (s: InTransitShipmentDTO) => {
    setSelectedDispatchForReceipt({
      id: s.id,
      transactionNumber: s.documentNumber,
      destinationWarehouseId: s.destinationWarehouse.id,
      destinationWarehouseName: s.destinationWarehouse.name,
    });
    setIsReceiptOpen(true);
  };

  const handleOpenRecall = (s: InTransitShipmentDTO) => {
    setRecallTarget({
      id: s.id,
      transactionNumber: s.documentNumber,
      warehouseName: s.originWarehouse.name,
      destinationWarehouseName: s.destinationWarehouse.name,
    });
  };

  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => refetch()}
        disabled={isLoading}
      >
        <RefreshCw className={`w-4 h-4 me-1.5 ${isLoading ? 'animate-spin' : ''}`} />
        {t('common.refresh', 'Refresh')}
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setIsDispatchOpen(true)}
      >
        <ArrowRightLeft className="w-4 h-4 me-1.5" />
        {t('stockBalance.dispatchTransfer', 'Dispatch Transfer')}
      </Button>

      <Button
        type="button"
        size="sm"
        onClick={() => {
          setSelectedDispatchForReceipt(null);
          setIsReceiptOpen(true);
        }}
        className="bg-primary text-primary-foreground hover:bg-primary-hover font-semibold text-xs"
      >
        <PackageCheck className="w-4 h-4 me-1.5" />
        {t('stockBalance.receiveTransfer', 'Receive Transfer')}
      </Button>
    </>
  );

  return (
    <StockBalanceLayout
      title={t('stockBalance.inTransit.title', 'In-Transit Stock & Shipments')}
      description={t(
        'stockBalance.inTransit.subtitle',
        'Track active inter-warehouse dispatches, monitor transit SLA aging, and confirm receipt or recall stock to source.'
      )}
      actions={actions}
    >
      <div className="space-y-4">
        {lastDispatchedBanner && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-foreground">
                  {t('stockBalance.inTransit.banner.dispatchedTitle', {
                    number: lastDispatchedBanner.transactionNumber,
                  })}
                </p>
                <p className="text-muted-foreground mt-0.5">
                  {t('stockBalance.inTransit.banner.dispatchedDescription', {
                    destination:
                      lastDispatchedBanner.destinationWarehouseName ||
                      t('stockBalance.inTransit.banner.defaultDestination', 'the destination warehouse'),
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
                  });
                  setIsReceiptOpen(true);
                }}
              >
                <PackageCheck className="w-3.5 h-3.5 me-1" />
                {t('stockBalance.inTransit.banner.receiveNow', 'Receive Now')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground"
                onClick={() => setLastDispatchedBanner(null)}
                aria-label={t('stockBalance.inTransit.banner.dismiss', 'Dismiss banner')}
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}

        <InTransitKPICards
          kpi={kpi}
          isLoading={isLoading}
          activeView={statusView}
          onSelectView={setStatusView}
        />

        <InTransitFilterBar
          search={localSearch}
          onSearchChange={setLocalSearch}
          branchId={branchId}
          onBranchChange={setBranchId}
          originWarehouseId={originWarehouseId}
          onOriginWarehouseChange={setOriginWarehouseId}
          destinationWarehouseId={destinationWarehouseId}
          onDestinationWarehouseChange={setDestinationWarehouseId}
          statusView={statusView}
          onStatusViewChange={setStatusView}
          sourceType={sourceType}
          onSourceTypeChange={setSourceType}
          branches={branches}
          warehouses={warehouses}
          onResetAll={handleResetAll}
        />

        <InTransitShipmentsTable
          shipments={shipments}
          isLoading={isLoading}
          canApproveAdjustments={canApproveAdjustments}
          onReceiveStandalone={handleOpenReceipt}
          onRecallStandalone={handleOpenRecall}
          onViewHistoryStandalone={handleOpenReceipt}
        />

        <TransferDispatchModal
          isOpen={isDispatchOpen}
          onClose={() => setIsDispatchOpen(false)}
          onDispatched={(info) => setLastDispatchedBanner(info)}
          onSuccess={() => refetch()}
          warehouses={warehouses}
        />

        <TransferReceiptModal
          isOpen={isReceiptOpen}
          onClose={() => {
            setIsReceiptOpen(false);
            setSelectedDispatchForReceipt(null);
          }}
          onSuccess={() => refetch()}
          initialDispatchTx={selectedDispatchForReceipt}
          warehouses={warehouses}
        />

        <TransferRecallDialog
          isOpen={Boolean(recallTarget)}
          onClose={() => setRecallTarget(null)}
          onSuccess={() => refetch()}
          targetDispatch={recallTarget}
        />
      </div>
    </StockBalanceLayout>
  );
}
