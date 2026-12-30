/**
 * Executive Fulfillment KPI Cards Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T076
 * @module modules/fulfillment/components/dashboard/FulfillmentKpiCards
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '@/components/ui/card';
import { formatLocaleNumber } from '@/lib/i18n/format';
import {
  Clock,
  Layers,
  Package,
  Truck,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Navigation,
} from 'lucide-react';
import type { FulfillmentDashboardKPIs } from '../../services/fulfillment-analytics.service';

interface FulfillmentKpiCardsProps {
  kpis: FulfillmentDashboardKPIs;
  isLoading?: boolean;
}

export const FulfillmentKpiCards: React.FC<FulfillmentKpiCardsProps> = ({
  kpis,
  isLoading = false,
}) => {
  const { t, i18n } = useTranslation('fulfillment');

  const cards = [
    {
      id: 'pendingAllocation',
      title: t('components.kpiCards.pendingAllocation'),
      value: kpis.pendingAllocations,
      icon: Clock,
      color: 'text-amber-600 bg-amber-50 border-amber-200',
    },
    {
      id: 'activePicking',
      title: t('components.kpiCards.activePicking'),
      value: kpis.activePickingTasks,
      icon: Layers,
      color: 'text-blue-600 bg-blue-50 border-blue-200',
    },
    {
      id: 'readyForPacking',
      title: t('components.kpiCards.readyForPacking'),
      value: kpis.readyForPacking,
      icon: Package,
      color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
    },
    {
      id: 'readyForDispatch',
      title: t('components.kpiCards.readyForDispatch'),
      value: kpis.readyForDispatch,
      icon: Truck,
      color: 'text-sky-600 bg-sky-50 border-sky-200',
    },
    {
      id: 'inTransitDeliveries',
      title: t('components.kpiCards.inTransitDeliveries'),
      value: kpis.inTransitDeliveries,
      icon: Navigation,
      color: 'text-amber-600 bg-amber-50 border-amber-200',
    },
    {
      id: 'awaitingPodReview',
      title: t('components.kpiCards.awaitingPodReview'),
      value: kpis.pendingDeliveryReviews,
      icon: ShieldCheck,
      color: 'text-purple-600 bg-purple-50 border-purple-200',
    },
    {
      id: 'openExceptions',
      title: t('components.kpiCards.openExceptions'),
      value: kpis.openExceptions,
      icon: AlertTriangle,
      color: 'text-red-600 bg-red-50 border-red-200',
    },
    {
      id: 'deliveredToday',
      title: t('components.kpiCards.deliveredToday'),
      value: kpis.completedToday,
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.id} className="shadow-sm border">
            <CardContent className="p-4 flex items-center justify-between">
              <div className="space-y-1">
                <span className="text-xs text-muted-foreground font-medium block">
                  {card.title}
                </span>
                <span className="text-2xl font-bold tracking-tight">
                  {isLoading ? '...' : formatLocaleNumber(card.value, i18n.language)}
                </span>
              </div>
              <div className={`p-2.5 rounded-lg border ${card.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
};
