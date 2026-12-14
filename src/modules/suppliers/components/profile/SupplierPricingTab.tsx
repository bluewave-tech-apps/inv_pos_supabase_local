/**
 * Supplier Tiered Pricing Master Tab
 * Feature: 009-supplier-management (US5: T049)
 * @module modules/suppliers/components/profile/SupplierPricingTab
 */

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Tag } from 'lucide-react';
import { listAllSupplierPriceSchedulesServerFn } from '../../api/supplier-pricing.api';
import { listSupplierProductsServerFn } from '../../api/supplier-products.api';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { PriceBreaksTable } from './PriceBreaksTable';
import { PriceScheduleDialog } from './PriceScheduleDialog';
import type { SupplierDetailDTO } from '../../types/supplier.types';

interface SupplierPricingTabProps {
  supplier: SupplierDetailDTO;
}

export const SupplierPricingTab: React.FC<SupplierPricingTabProps> = ({ supplier }) => {
  const { t } = useTranslation('suppliers');
  const { hasPermission } = useAuthorization();
  const canManage = hasPermission('suppliers.price.manage');
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  // Fetch all price schedules
  const { data: schedules = [], isLoading: isLoadingSchedules } = useQuery({
    queryKey: ['supplier-pricing-schedules', supplier.id],
    queryFn: async () => {
      return await listAllSupplierPriceSchedulesServerFn({ data: supplier.id });
    },
  });

  // Fetch linked products for the schedule creation dialog
  const { data: products = [] } = useQuery({
    queryKey: ['supplier-products', supplier.id],
    queryFn: async () => {
      return await listSupplierProductsServerFn({ data: supplier.id });
    },
  });

  return (
    <div className="space-y-6">
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
              <Tag className="h-4 w-4 text-primary" />
              <span>{t('pricing.title')}</span>
            </CardTitle>
            <p className="text-[11px] text-muted-foreground mt-0.5">{t('pricing.subtitle')}</p>
          </div>
          {canManage && (
            <Button
              size="sm"
              onClick={() => setIsDialogOpen(true)}
              disabled={products.length === 0}
              className="h-8 text-xs gap-1.5"
              title={products.length === 0 ? t('pricing.linkProductsFirst') : undefined}
            >
              <Plus className="h-3.5 w-3.5" />
              {t('pricing.newSchedule')}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {isLoadingSchedules ? (
            <div className="text-center py-8 text-xs text-muted-foreground">
              {t('pricing.loading')}
            </div>
          ) : (
            <PriceBreaksTable
              supplierId={supplier.id}
              schedules={schedules}
            />
          )}
        </CardContent>
      </Card>

      {/* New Price Schedule Dialog */}
      <PriceScheduleDialog
        supplierId={supplier.id}
        products={products}
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
      />
    </div>
  );
};

