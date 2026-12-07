/**
 * Immutable Transfer Status History & Audit Timeline
 * Feature: 011-inventory-transfers (US10: T072)
 */

import React from 'react';
import { History, ArrowRight, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export interface TransferTimelineProps {
  statusHistory: Array<{
    id: string | number;
    fromStatus?: string | null;
    toStatus: string;
    action: string;
    comments?: string | null;
    createdAt: string;
    actorEmployee?: {
      firstName?: string;
      lastName?: string;
      employeeNumber?: string;
    } | null;
  }>;
}

export const TransferTimeline: React.FC<TransferTimelineProps> = ({ statusHistory }) => {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex items-center gap-2">
        <History className="h-5 w-5 text-indigo-600" />
        <h3 className="text-base font-bold text-slate-900">
          Immutable Custody & Status Audit Trail ({statusHistory.length})
        </h3>
      </div>

      {statusHistory.length === 0 ? (
        <p className="text-xs text-muted-foreground">No audit history entries recorded.</p>
      ) : (
        <ol className="relative ml-3 border-l border-slate-200 space-y-4">
          {statusHistory.map((entry) => (
            <li key={String(entry.id)} className="ml-4">
              <div className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-indigo-600" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-slate-900">{entry.action}</span>
                  {entry.fromStatus && (
                    <>
                      <Badge variant="outline" className="text-[11px]">
                        {entry.fromStatus}
                      </Badge>
                      <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    </>
                  )}
                  <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[11px]">
                    {entry.toStatus}
                  </Badge>
                </div>
                <time className="text-[11px] text-muted-foreground">
                  {new Date(entry.createdAt).toLocaleString()}
                </time>
              </div>
              {entry.comments && (
                <p className="mt-1 text-xs text-slate-600">{entry.comments}</p>
              )}
              {entry.actorEmployee && (
                <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <UserCheck className="h-3 w-3 text-muted-foreground" />
                  <span>
                    {entry.actorEmployee.firstName} {entry.actorEmployee.lastName} (
                    {entry.actorEmployee.employeeNumber})
                  </span>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

