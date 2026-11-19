/**
 * Operational Discrepancy & Dead-Letter Event Monitoring Table Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T082
 * @module modules/fulfillment/components/exceptions/DeadLetterQueueTable
 */

import React from 'react';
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
  return (
    <Card className="shadow-sm border-destructive/20">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2 text-destructive">
              <ShieldAlert className="w-5 h-5" />
              Dead-Letter Event Monitoring Queue
            </CardTitle>
            <CardDescription className="text-xs">
              Asynchronous integration webhooks and background events requiring manual investigation or re-queuing
            </CardDescription>
          </div>
          {onRefresh && (
            <Button variant="outline" size="sm" onClick={onRefresh} className="h-8 text-xs">
              Refresh Queue
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="p-8 text-center text-xs text-muted-foreground">Loading queue...</div>
        ) : events.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
            <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5" />
            No poisoned or dead-letter events. All asynchronous deliveries processed cleanly!
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event ID</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-1/2">Failure Reason</TableHead>
                  <TableHead>Received At</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => (
                  <TableRow key={event.id} className="hover:bg-muted/50">
                    <TableCell className="font-mono text-xs font-semibold">
                      {event.externalEventId}
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline" className="text-[10px]">
                        {event.eventType}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="destructive" className="text-[10px]">
                        {event.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-destructive font-mono text-[11px]">
                      {event.processingError || 'Unknown processing failure'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(event.receivedAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {onRetryEvent && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onRetryEvent(event.id)}
                          className="h-7 text-xs"
                        >
                          <RotateCcw className="w-3 h-3 mr-1" /> Retry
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
