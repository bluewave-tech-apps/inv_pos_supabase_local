/**
 * Operational Discrepancy & Dead-Letter Event Monitoring Table Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T082
 * @module modules/fulfillment/components/exceptions/DeadLetterQueueTable
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleDateTime } from '@/lib/i18n/format';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AlertCircle, RotateCcw, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { StagedEventRecord } from '../../services/fulfillment-event-staging.service';

interface DeadLetterQueueTableProps {
  events: StagedEventRecord[];
  isLoading?: boolean;
  onRetryEvent?: (eventId: string) => Promise<void>;
  onRefresh?: () => void;
}

export const DeadLetterQueueTable: React.FC<DeadLetterQueueTableProps> = ({
  events,
  isLoading = false,
  onRetryEvent,
  onRefresh,
}) => {
  const { t, i18n } = useTranslation('fulfillment');

  return (
    <Card className="shadow-sm border-destructive/20">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2 text-destructive">
              <ShieldAlert className="w-5 h-5" />
              {t('components.dlqTable.title')}
            </CardTitle>
            <CardDescription className="text-xs">
              {t('components.dlqTable.description')}
            </CardDescription>
          </div>
          {onRefresh && (
            <Button variant="outline" size="sm" onClick={onRefresh} className="h-8 text-xs">
              {t('components.dlqTable.refreshBtn')}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            {t('components.dlqTable.loading')}
          </div>
        ) : events.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
            <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5" />
            {t('components.dlqTable.empty')}
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('components.dlqTable.columns.eventId')}</TableHead>
                  <TableHead>{t('components.dlqTable.columns.type')}</TableHead>
                  <TableHead>{t('components.dlqTable.columns.status')}</TableHead>
                  <TableHead className="w-1/2">
                    {t('components.dlqTable.columns.failureReason')}
                  </TableHead>
                  <TableHead>{t('components.dlqTable.columns.receivedAt')}</TableHead>
                  <TableHead className="text-end">
                    {t('components.dlqTable.columns.action')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id} className="hover:bg-muted/50">
                    <TableCell className="font-mono text-xs font-semibold" dir="ltr">
                      {event.externalEventId}
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline" className="text-[10px]" dir="ltr">
                        {event.eventType}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="destructive" className="text-[10px]">
                        {event.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-destructive font-mono text-[11px]" dir="ltr">
                      {event.processingError || t('components.dlqTable.unknownFailure')}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatLocaleDateTime(event.receivedAt, i18n.language)}
                    </TableCell>
                    <TableCell className="text-end">
                      {onRetryEvent && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onRetryEvent(event.id)}
                          className="h-7 text-xs"
                        >
                          <RotateCcw className="w-3 h-3 me-1" />{' '}
                          {t('components.dlqTable.retryBtn')}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
