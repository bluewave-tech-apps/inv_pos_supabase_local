/**
 * Reusable Recovery Banner for POs / Draft Receipts Assigned to WH-TRANSIT-VIRTUAL
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/receiving/VirtualTransitWarehouseBanner
 */

import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertCircle, Warehouse as WarehouseIcon, ArrowRightLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { listPurchasingWarehousesServerFn } from '@/modules/purchasing/api/purchase-orders.api';

interface VirtualTransitWarehouseBannerProps {
  branchId: string;
  branchName: string;
  currentWarehouseName: string;
  entityLabel: 'Goods Receipt' | 'Purchase Order' | 'RECEIPT' | 'ORDER';
  onReassignWarehouse: (newWarehouseId: string) => Promise<void> | void;
  isReassigning?: boolean;
}

export const VirtualTransitWarehouseBanner: React.FC<VirtualTransitWarehouseBannerProps> = ({
  branchId,
  branchName,
  currentWarehouseName,
  entityLabel,
  onReassignWarehouse,
  isReassigning = false,
}) => {
  const { t } = useTranslation('purchasing');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const translatedEntity =
    entityLabel === 'RECEIPT' || entityLabel === 'Goods Receipt'
      ? t('receipts.entityGoodsReceipt')
      : t('receipts.entityPurchaseOrder');

  const { data: physicalWarehouses = [], isLoading } = useQuery({
    queryKey: ['purchasing-physical-warehouses', branchId],
    queryFn: () => listPurchasingWarehousesServerFn({ data: branchId }),
    enabled: Boolean(branchId),
  });

  useEffect(() => {
    if (!selectedWarehouseId && physicalWarehouses.length > 0) {
      const preferred =
        physicalWarehouses.find((w) => w.isCentral) ?? physicalWarehouses[0];
      if (preferred) {
        setSelectedWarehouseId(preferred.id);
      }
    }
  }, [physicalWarehouses, selectedWarehouseId]);

  return (
    <div className="p-4 bg-destructive/10 border border-destructive/30 text-destructive rounded-lg space-y-3 text-sm">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">
            {t('receipts.virtualTransitTitle', {
              entity: translatedEntity,
              warehouse: currentWarehouseName,
            })}
          </p>
          <p className="text-xs opacity-90">
            {t('receipts.virtualTransitDesc', { branch: branchName })}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 ps-7">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <WarehouseIcon className="h-4 w-4 shrink-0" />
          <select
            className="w-full h-9 px-3 rounded-md border border-destructive/30 bg-background text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-ring"
            value={selectedWarehouseId}
            onChange={(e) => setSelectedWarehouseId(e.target.value)}
            disabled={isLoading || isReassigning}
          >
            {physicalWarehouses.length === 0 ? (
              <option value="">
                {isLoading ? t('receipts.loadingPhysicalWarehouses') : t('receipts.noPhysicalWarehouses')}
              </option>
            ) : (
              physicalWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  [{w.warehouseCode}] {w.name}
                  {w.isCentral ? ` (${t('common.central')})` : ''}
                </option>
              ))
            )}
          </select>
        </div>

        <Button
          type="button"
          size="sm"
          disabled={!selectedWarehouseId || isReassigning}
          onClick={() => onReassignWarehouse(selectedWarehouseId)}
          className="gap-1.5 shrink-0"
        >
          <ArrowRightLeft className="h-3.5 w-3.5" />
          {isReassigning ? t('receipts.switchingWarehouse') : t('receipts.switchToPhysical')}
        </Button>
      </div>
    </div>
  );
};
