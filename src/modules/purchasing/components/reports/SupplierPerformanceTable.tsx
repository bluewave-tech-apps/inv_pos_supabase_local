/**
 * Supplier Performance & Damaged Goods Tables
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/reports/SupplierPerformanceTable
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Users, AlertTriangle, ShieldCheck, TrendingUp, TrendingDown } from 'lucide-react';
import type {
  SupplierScorecardDTO,
  DamagedGoodsItemDTO,
} from '../../services/purchasing-reports.service';

interface SupplierPerformanceTableProps {
  scorecards: SupplierScorecardDTO[];
  isLoading?: boolean;
}

export const SupplierPerformanceTable: React.FC<SupplierPerformanceTableProps> = ({
  scorecards,
  isLoading = false,
}) => {
  const { t } = useTranslation('purchasing');
  return (
    <div className="rounded-md border bg-card shadow-sm overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="min-w-[200px]">{t('reports.colSupplier')}</TableHead>
            <TableHead className="w-28 text-center">{t('reports.colOrders')}</TableHead>
            <TableHead className="w-28 text-center">{t('reports.colReceipts')}</TableHead>
            <TableHead className="w-36 text-center">{t('reports.colOnTimeRate')}</TableHead>
            <TableHead className="w-36 text-center">{t('reports.colDamageRate')}</TableHead>
            <TableHead className="w-36 text-end">{t('reports.colNetPriceVariance')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                {t('reports.loadingScorecards')}
              </TableCell>
            </TableRow>
          ) : scorecards.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                <div className="flex flex-col items-center justify-center gap-2">
                  <Users className="h-8 w-8 text-muted-foreground/60" />
                  <p>{t('reports.emptyScorecards')}</p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            scorecards.map((sup) => {
              const onTime = Number(sup.onTimeRate);
              const damage = Number(sup.damageRate);
              const variance = Number(sup.totalNetVariance);

              return (
                <TableRow key={sup.supplierId} className="hover:bg-muted/30 transition-colors">
                  <TableCell>
                    <div className="font-semibold text-foreground">{sup.supplierName}</div>
                    <div className="text-xs text-muted-foreground font-mono">
                      {t('common.code')}: {sup.supplierCode}
                    </div>
                  </TableCell>
                  <TableCell className="text-center font-mono text-sm">
                    {sup.totalOrders}
                  </TableCell>
                  <TableCell className="text-center font-mono text-sm">
                    {sup.totalReceipts}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge
                      variant="outline"
                      className={`font-mono text-xs ${
                        onTime >= 90
                          ? 'bg-emerald-500/10 text-emerald-600 border-emerald-300'
                          : onTime >= 75
                          ? 'bg-amber-500/10 text-amber-600 border-amber-300'
                          : 'bg-destructive/10 text-destructive border-destructive/30'
                      }`}
                    >
                      {sup.onTimeRate}%
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge
                      variant="outline"
                      className={`font-mono text-xs ${
                        damage <= 2
                          ? 'bg-emerald-500/10 text-emerald-600 border-emerald-300'
                          : damage <= 5
                          ? 'bg-amber-500/10 text-amber-600 border-amber-300'
                          : 'bg-destructive/10 text-destructive border-destructive/30'
                      }`}
                    >
                      {sup.damageRate}%
                    </Badge>
                  </TableCell>
                  <TableCell
                    className={`text-end font-mono text-sm font-semibold ${
                      variance > 0
                        ? 'text-red-600'
                        : variance < 0
                        ? 'text-emerald-600'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {variance > 0 ? '+' : ''}
                    {Number(sup.totalNetVariance).toFixed(2)} EGP
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
};

export const DamagedGoodsReportTable: React.FC<{
  items: DamagedGoodsItemDTO[];
  isLoading?: boolean;
}> = ({ items, isLoading = false }) => {
  const { t } = useTranslation('purchasing');
  return (
    <div className="rounded-md border bg-card shadow-sm overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="min-w-[200px]">{t('reports.colProductSku')}</TableHead>
            <TableHead className="w-32 text-end text-amber-600">{t('reports.colDamagedStock')}</TableHead>
            <TableHead className="w-32 text-end text-red-600">{t('reports.colScrapRejected')}</TableHead>
            <TableHead className="w-32 text-end text-rose-600">{t('reports.colCommercialReturn')}</TableHead>
            <TableHead className="w-32 text-end text-purple-600">{t('reports.colQuarantineHold')}</TableHead>
            <TableHead className="w-36 text-end font-bold">{t('reports.colTotalDefective')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                {t('reports.loadingDamaged')}
              </TableCell>
            </TableRow>
          ) : items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                <div className="flex flex-col items-center justify-center gap-2">
                  <ShieldCheck className="h-8 w-8 text-emerald-600/60" />
                  <p>{t('reports.emptyDamaged')}</p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => (
              <TableRow key={item.productId} className="hover:bg-muted/30 transition-colors">
                <TableCell>
                  <div className="font-semibold text-foreground">{item.productName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{t('common.sku')}: {item.sku}</div>
                </TableCell>
                <TableCell className="text-end font-mono text-sm text-amber-600">
                  {Number(item.damagedStockQuantity).toFixed(4)}
                </TableCell>
                <TableCell className="text-end font-mono text-sm text-red-600">
                  {Number(item.damagedRejectedQuantity).toFixed(4)}
                </TableCell>
                <TableCell className="text-end font-mono text-sm text-rose-600">
                  {Number(item.rejectedQuantity).toFixed(4)}
                </TableCell>
                <TableCell className="text-end font-mono text-sm text-purple-600">
                  {Number(item.quarantineQuantity).toFixed(4)}
                </TableCell>
                <TableCell className="text-end font-mono text-sm font-bold text-foreground">
                  {Number(item.totalDefectiveQuantity).toFixed(4)}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
};

