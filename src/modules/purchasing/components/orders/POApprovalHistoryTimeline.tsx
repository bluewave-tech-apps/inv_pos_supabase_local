/**
 * Purchase Order Approval History Timeline Component
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/POApprovalHistoryTimeline
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime } from '@/lib/i18n/format';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  History,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Send,
  Clock,
  User,
} from 'lucide-react';

export interface POApprovalEvent {
  id: string;
  stepNumber: number;
  decision: string;
  approverName?: string | null;
  comments?: string | null;
  decidedAt: string;
}

interface POApprovalHistoryTimelineProps {
  events: POApprovalEvent[];
}

export const POApprovalHistoryTimeline: React.FC<POApprovalHistoryTimelineProps> = ({
  events,
}) => {
  const { t, i18n } = useTranslation('purchasing');
  const getDecisionIcon = (decision: string) => {
    switch (decision) {
      case 'APPROVED':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
      case 'REJECTED':
        return <XCircle className="w-4 h-4 text-destructive" />;
      case 'RETURNED_FOR_CORRECTION':
        return <RotateCcw className="w-4 h-4 text-amber-600" />;
      case 'SUBMITTED':
        return <Send className="w-4 h-4 text-blue-600" />;
      default:
        return <Clock className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getDecisionBadge = (decision: string) => {
    switch (decision) {
      case 'APPROVED':
        return (
          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-200 text-xs">
            {t('status.APPROVED')}
          </Badge>
        );
      case 'REJECTED':
        return (
          <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20 text-xs">
            {t('status.REJECTED')}
          </Badge>
        );
      case 'RETURNED_FOR_CORRECTION':
        return (
          <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-200 text-xs">
            {t('status.RETURNED_FOR_CORRECTION')}
          </Badge>
        );
      case 'SUBMITTED':
        return (
          <Badge variant="outline" className="bg-blue-500/10 text-blue-600 border-blue-200 text-xs">
            {t('status.SUBMITTED')}
          </Badge>
        );
      default:
        return <Badge variant="outline">{t(`status.${decision}`, { defaultValue: decision })}</Badge>;
    }
  };

  return (
    <Card className="shadow-xs border-border bg-card">
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <History className="w-4 h-4 text-primary" />
          {t('orders.timelineTitle')}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4">
        {events.length === 0 ? (
          <div className="text-sm text-muted-foreground py-4 text-center">
            {t('orders.timelineEmpty')}
          </div>
        ) : (
          <div className="relative border-s border-border/80 ms-3 ps-6 space-y-6">
            {events.map((evt, idx) => (
              <div key={evt.id || idx} className="relative">
                {/* Node indicator */}
                <div className="absolute -start-[31px] top-0.5 bg-background border rounded-full p-1 shadow-xs">
                  {getDecisionIcon(evt.decision)}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div className="flex items-center gap-2">
                    {getDecisionBadge(evt.decision)}
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <User className="w-3 h-3" />
                      {evt.approverName || t('common.authorizedUser')}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground font-mono">
                    {formatLocaleDateTime(evt.decidedAt, i18n.language)}
                  </span>
                </div>

                {evt.comments && (
                  <div className="mt-2 text-sm text-foreground/90 bg-muted/40 p-2.5 rounded-md border text-xs">
                    {evt.comments}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

