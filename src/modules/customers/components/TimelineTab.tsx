import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getCustomerHistoryFn } from '../api/customer-advanced.api';

const CATEGORIES = [
  'ALL',
  'ORDER',
  'INVOICE',
  'PAYMENT',
  'RETURN',
  'REFUND',
  'DELIVERY',
  'PROMOTION',
  'GROUP',
  'CREDIT',
  'NOTE',
  'AUDIT',
] as const;

export function TimelineTab({ customerId }: { customerId: string }) {
  const [category, setCategory] = useState<string>('ALL');

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['customer-history', customerId, category],
    queryFn: () =>
      getCustomerHistoryFn({
        data: {
          customerId,
          limit: 100,
          category: category === 'ALL' ? undefined : category,
        },
      }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Cross-Module Activity Timeline</h3>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-48 h-8 text-xs" aria-label="Filter timeline category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c === 'ALL' ? 'All Events' : c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading activity timeline...</p>
      ) : events.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            No timeline events found.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {events.map((ev) => (
            <Card key={ev.id}>
              <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{ev.category}</Badge>
                    <span className="font-semibold text-sm">{ev.title}</span>
                    {ev.status && <Badge variant="secondary">{ev.status}</Badge>}
                  </div>
                  <p className="text-muted-foreground">{ev.description}</p>
                </div>
                <div className="text-start sm:text-end shrink-0 space-y-0.5">
                  {ev.amount !== null && (
                    <div className="font-mono font-semibold text-sm">
                      {Number(ev.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </div>
                  )}
                  <div className="text-muted-foreground">
                    {new Date(ev.occurredAt).toLocaleString()}
                    {ev.actorName ? ` · ${ev.actorName}` : ''}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
