/**
 * Count Session Table Component
 * Feature: 019-stock-count-management (T017)
 */

import React from 'react';
import type { CountSessionSummaryDTO, StockCountSessionStatus } from '../../types/stock-count.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import {
  Play,
  Eye,
  ScanBarcode,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react';

interface CountSessionTableProps {
  sessions: CountSessionSummaryDTO[];
  onSelectSession: (sessionId: string) => void;
  onExecuteCount?: (sessionId: string) => void;
  onReviewVariances?: (sessionId: string) => void;
  isLoading?: boolean;
}

export const CountSessionTable: React.FC<CountSessionTableProps> = ({
  sessions,
  onSelectSession,
  onExecuteCount,
  onReviewVariances,
  isLoading = false,
}) => {
  const getStatusBadge = (status: StockCountSessionStatus) => {
    switch (status) {
      case 'DRAFT':
        return <Badge variant="secondary">Draft</Badge>;
      case 'SCHEDULED':
        return <Badge variant="outline" className="text-blue-600 border-blue-300">Scheduled</Badge>;
      case 'RELEASED':
        return <Badge variant="default" className="bg-amber-600 hover:bg-amber-700">Released</Badge>;
      case 'IN_PROGRESS':
        return <Badge variant="default" className="bg-blue-600 hover:bg-blue-700 animate-pulse">In Progress</Badge>;
      case 'PAUSED':
        return <Badge variant="secondary" className="text-amber-700 bg-amber-100">Paused</Badge>;
      case 'COUNT_COMPLETED':
        return <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700">Count Completed</Badge>;
      case 'UNDER_REVIEW':
        return <Badge variant="outline" className="text-purple-600 border-purple-300">Under Review</Badge>;
      case 'RECOUNT_REQUIRED':
        return <Badge variant="destructive" className="flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Recount Required</Badge>;
      case 'PENDING_APPROVAL':
        return <Badge variant="outline" className="text-amber-600 border-amber-300">Pending Approval</Badge>;
      case 'APPROVED':
        return <Badge variant="default" className="bg-teal-600 hover:bg-teal-700">Approved</Badge>;
      case 'POSTED':
        return <Badge variant="default" className="bg-green-700 hover:bg-green-800">Posted</Badge>;
      case 'CLOSED':
        return <Badge variant="secondary">Closed</Badge>;
      case 'CANCELLED':
        return <Badge variant="secondary" className="line-through text-muted-foreground">Cancelled</Badge>;
      case 'REJECTED':
        return <Badge variant="destructive">Rejected</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getLockBadge = (lockStatus?: string, lockMode?: string) => {
    if (lockStatus === 'ACTIVE') {
      return (
        <Badge variant="destructive" className="text-xs flex items-center gap-1 font-normal">
          <Lock className="w-3 h-3" /> {lockMode || 'Locked'}
        </Badge>
      );
    }
    if (lockStatus === 'RELEASED') {
      return (
        <Badge variant="outline" className="text-xs text-muted-foreground flex items-center gap-1 font-normal">
          <Unlock className="w-3 h-3" /> Released
        </Badge>
      );
    }
    return <span className="text-xs text-muted-foreground">—</span>;
  };

  if (isLoading) {
    return (
      <div className="py-12 text-center text-muted-foreground animate-pulse">
        Loading stock count sessions...
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="py-12 text-center border rounded-lg bg-card text-muted-foreground">
        <p className="font-medium text-foreground">No stock count sessions found</p>
        <p className="text-sm mt-1">Create a new count plan or launch a session to get started.</p>
      </div>
    );
  }

  return (
    <div className="border rounded-lg overflow-hidden bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Session</TableHead>
            <TableHead>Warehouse</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Lock State</TableHead>
            <TableHead className="text-right">Items Counted</TableHead>
            <TableHead className="text-right">Discrepancies</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.map((session) => (
            <TableRow key={session.id} className="hover:bg-muted/50 cursor-pointer">
              <TableCell onClick={() => onSelectSession(session.id)}>
                <div className="font-medium text-foreground">{session.name}</div>
                <div className="text-xs text-muted-foreground font-mono">{session.sessionNumber}</div>
              </TableCell>

              <TableCell onClick={() => onSelectSession(session.id)}>
                <div className="text-sm">{session.warehouseName}</div>
                <div className="text-xs text-muted-foreground font-mono">{session.warehouseCode}</div>
              </TableCell>

              <TableCell onClick={() => onSelectSession(session.id)}>
                <div className="text-xs font-medium">{session.countType.replace('_', ' ')}</div>
                {session.isBlindCount && (
                  <span className="text-[10px] text-muted-foreground">Blind Count</span>
                )}
              </TableCell>

              <TableCell onClick={() => onSelectSession(session.id)}>
                {getStatusBadge(session.status)}
              </TableCell>

              <TableCell onClick={() => onSelectSession(session.id)}>
                {getLockBadge(session.lockStatus, session.lockMode)}
              </TableCell>

              <TableCell onClick={() => onSelectSession(session.id)} className="text-right font-medium">
                {session.totalItemsCounted}
              </TableCell>

              <TableCell onClick={() => onSelectSession(session.id)} className="text-right">
                {session.discrepantItemsCount > 0 ? (
                  <span className="text-amber-600 font-semibold">{session.discrepantItemsCount}</span>
                ) : (
                  <span className="text-emerald-600 text-xs flex items-center justify-end gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> 0
                  </span>
                )}
              </TableCell>

              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {onExecuteCount && (session.status === 'RELEASED' || session.status === 'IN_PROGRESS' || session.status === 'RECOUNT_REQUIRED') && (
                    <Button
                      size="sm"
                      variant="default"
                      onClick={() => onExecuteCount(session.id)}
                      className="h-8 px-2.5 text-xs flex items-center gap-1"
                    >
                      <ScanBarcode className="w-3.5 h-3.5" /> Count
                    </Button>
                  )}

                  {onReviewVariances && (session.status === 'COUNT_COMPLETED' || session.status === 'UNDER_REVIEW' || session.status === 'PENDING_APPROVAL') && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onReviewVariances(session.id)}
                      className="h-8 px-2.5 text-xs flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> Variances
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onSelectSession(session.id)}
                    className="h-8 px-2 text-xs"
                  >
                    Details
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};
