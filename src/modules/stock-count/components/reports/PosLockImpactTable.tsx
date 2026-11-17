/**
 * POS Lock Impact Table Component
 * Displays warehouse locking duration, emergency releases, and operational impacts.
 * Feature: 019-stock-count-management (T069)
 */

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Lock, Clock, AlertTriangle, ShieldCheck } from 'lucide-react';

interface PosLockSummary {
  totalLocksRecorded: number;
  averageDurationMinutes: number;
  totalEmergencyReleases: number;
  locks: Array<{
    lockId: string;
    sessionNumber: string;
    warehouseName: string;
    lockMode: string;
    status: string;
    activatedAt: Date | string;
    releasedAt?: Date | string | null;
    durationMinutes: number;
    isEmergencyRelease: boolean;
    releaseReason?: string | null;
  }>;
}

interface PosLockImpactTableProps {
  data?: PosLockSummary | null;
}

export function PosLockImpactTable({ data }: PosLockImpactTableProps) {
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/10 rounded-lg">
              <Lock className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <span className="text-xs text-muted-foreground block">Total Locks Engaged</span>
              <span className="text-xl font-bold font-mono">{data.totalLocksRecorded}</span>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/10 rounded-lg">
              <Clock className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <span className="text-xs text-muted-foreground block">Average Lock Duration</span>
              <span className="text-xl font-bold font-mono">{data.averageDurationMinutes} mins</span>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-500/10 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <span className="text-xs text-muted-foreground block">Emergency Releases</span>
              <span className="text-xl font-bold font-mono text-red-600">
                {data.totalEmergencyReleases}
              </span>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Lock className="w-5 h-5 text-primary" />
            POS Operational Lock History
          </CardTitle>
          <CardDescription>
            Audit log of warehouse freezing events and checkout restriction durations.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session #</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Lock Mode</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Release Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.locks.map((l) => (
                <TableRow key={l.lockId}>
                  <TableCell className="font-mono text-xs font-medium">
                    {l.sessionNumber}
                  </TableCell>
                  <TableCell className="text-sm">{l.warehouseName}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{l.lockMode}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {l.durationMinutes} min
                  </TableCell>
                  <TableCell>
                    {l.isEmergencyRelease ? (
                      <Badge variant="destructive">Emergency Released</Badge>
                    ) : (
                      <Badge variant="secondary">{l.status}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                    {l.releaseReason || '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
