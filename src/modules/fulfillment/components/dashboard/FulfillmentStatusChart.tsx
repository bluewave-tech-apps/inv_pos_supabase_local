/**
 * Fulfillment Status Distribution Visualizer Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T076
 * @module modules/fulfillment/components/dashboard/FulfillmentStatusChart
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PieChart, Activity } from 'lucide-react';
import { formatLocaleNumber } from '@/lib/i18n/format';
import { translateFulfillmentEnum } from '../../utils/fulfillment-i18n';

interface FulfillmentStatusChartProps {
  statusBreakdown: Record<string, number>;
  isLoading?: boolean;
}

export const FulfillmentStatusChart: React.FC<FulfillmentStatusChartProps> = ({
  statusBreakdown,
  isLoading = false,
}) => {
  const { t, i18n } = useTranslation('fulfillment');
  const entries = Object.entries(statusBreakdown);
  const total = entries.reduce((acc, [, val]) => acc + val, 0);

  const getColor = (status: string) => {
    switch (status) {
      case 'PENDING_ALLOCATION':
        return 'bg-amber-400';
      case 'ALLOCATED':
        return 'bg-blue-400';
      case 'PICKING':
      case 'PICKED':
        return 'bg-indigo-500';
      case 'PACKED':
        return 'bg-sky-500';
      case 'READY_FOR_PICKUP':
      case 'READY_FOR_DISPATCH':
        return 'bg-purple-500';
      case 'DISPATCHED':
      case 'IN_TRANSIT':
        return 'bg-amber-600';
      case 'DELIVERED':
        return 'bg-emerald-500';
      case 'CANCELLED':
        return 'bg-rose-500';
      default:
        return 'bg-slate-400';
    }
  };

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary" />
          {t('components.statusChart.title')}
        </CardTitle>
        <CardDescription>
          {t('components.statusChart.description', {
            total: formatLocaleNumber(total, i18n.language),
          })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            {t('components.statusChart.loading')}
          </div>
        ) : entries.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
            {t('components.statusChart.empty')}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Visual Multi-Segment Bar */}
            <div className="w-full h-4 rounded-full bg-muted overflow-hidden flex">
              {entries.map(([status, count]) => {
                const pct = total > 0 ? (count / total) * 100 : 0;
                const statusLabel = translateFulfillmentEnum(t, 'statuses', status);
                return (
                  <div
                    key={status}
                    style={{ width: `${pct}%` }}
                    className={`${getColor(status)} transition-all hover:opacity-80`}
                    title={t('components.statusChart.segmentTooltip', {
                      status: statusLabel,
                      count: formatLocaleNumber(count, i18n.language),
                      pct: pct.toFixed(1),
                    })}
                  />
                );
              })}
            </div>

            {/* Legend & Breakdown List */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-2">
              {entries.map(([status, count]) => {
                const pct = total > 0 ? (count / total) * 100 : 0;
                const statusLabel = translateFulfillmentEnum(t, 'statuses', status);
                return (
                  <div key={status} className="p-2 border rounded-md text-xs bg-card space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium truncate">
                      <span className={`w-2.5 h-2.5 rounded-full ${getColor(status)}`} />
                      <span className="truncate">{statusLabel}</span>
                    </div>
                    <div className="text-muted-foreground text-[11px] flex justify-between">
                      <span>
                        {t('components.statusChart.ordersCount', {
                          count: formatLocaleNumber(count, i18n.language) as unknown as number,
                        })}
                      </span>
                      <span className="font-mono" dir="ltr">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
