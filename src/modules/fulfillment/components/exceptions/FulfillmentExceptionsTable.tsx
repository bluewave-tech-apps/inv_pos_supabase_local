/**
 * Fulfillment Exceptions Table Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T059
 * @module modules/fulfillment/components/exceptions/FulfillmentExceptionsTable
 */

import React, { useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import type { ExceptionType, ExceptionSeverity, FulfillmentExceptionStatus } from '../../types/fulfillment.types';

export interface FulfillmentExceptionRow {
  id: string;
  fulfillmentId: string;
  fulfillmentNumber: string;
  exceptionType: ExceptionType;
  severity: ExceptionSeverity;
  status: FulfillmentExceptionStatus;
  description: string;
  resolutionNotes?: string | null;
  reporterEmployeeName?: string | null;
  resolverEmployeeName?: string | null;
  createdAt: string;
}

interface FulfillmentExceptionsTableProps {
  exceptions: FulfillmentExceptionRow[];
  isLoading?: boolean;
  onResolveException?: (exceptionId: string, resolutionNotes: string) => Promise<void>;
}

export const FulfillmentExceptionsTable: React.FC<FulfillmentExceptionsTableProps> = ({
  exceptions,
  isLoading = false,
  onResolveException,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('OPEN');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filtered = exceptions.filter((e) => {
    const matchesSearch =
      e.fulfillmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.exceptionType.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || e.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getSeverityBadge = (severity: ExceptionSeverity) => {
    switch (severity) {
      case 'CRITICAL':
        return <Badge className="bg-red-700 text-white font-bold">Critical</Badge>;
      case 'HIGH':
        return <Badge variant="destructive">High</Badge>;
      case 'MEDIUM':
        return <Badge className="bg-amber-600 text-white">Medium</Badge>;
      default:
        return <Badge variant="outline">Low</Badge>;
    }
  };

  const getStatusBadge = (status: FulfillmentExceptionStatus) => {
    switch (status) {
      case 'OPEN':
        return <Badge variant="destructive"><AlertTriangle className="w-3 h-3 mr-1" /> Open</Badge>;
      case 'INVESTIGATING':
        return <Badge className="bg-amber-600 text-white"><Clock className="w-3 h-3 mr-1" /> Investigating</Badge>;
      case 'RESOLVED':
        return <Badge className="bg-emerald-600 text-white"><CheckCircle2 className="w-3 h-3 mr-1" /> Resolved</Badge>;
      case 'IGNORED':
        return <Badge variant="outline">Ignored</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const handleResolveSubmit = async (exceptionId: string) => {
    if (!resolutionNotes.trim()) {
      alert('Resolution notes are required.');
      return;
    }
    try {
      setIsSubmitting(true);
      if (onResolveException) {
        await onResolveException(exceptionId, resolutionNotes.trim());
      }
      setResolvingId(null);
      setResolutionNotes('');
    } catch (err: any) {
      alert(err.message || 'Resolution failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="w-full shadow-sm">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-destructive" />
              Fulfillment Exceptions Queue
            </CardTitle>
            <CardDescription>
              Track and resolve operational discrepancies: damaged stock, picking shortages, and delivery failures
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search exceptions or orders..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
            <select
              className="h-9 px-3 border rounded-md text-sm bg-background"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open Only</option>
              <option value="INVESTIGATING">Investigating</option>
              <option value="RESOLVED">Resolved</option>
              <option value="IGNORED">Ignored</option>
            </select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading exceptions...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            No exceptions found. All fulfillment operations running smoothly!
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fulfillment #</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-1/3">Description</TableHead>
                  <TableHead>Reported By</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.id} className="hover:bg-muted/50">
                    <TableCell className="font-mono font-medium text-xs">
                      {item.fulfillmentNumber}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {item.exceptionType.replace(/_/g, ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell>{getSeverityBadge(item.severity)}</TableCell>
                    <TableCell>{getStatusBadge(item.status)}</TableCell>
                    <TableCell className="text-xs">
                      <div className="line-clamp-2">{item.description}</div>
                      {item.resolutionNotes && (
                        <div className="text-emerald-700 bg-emerald-50 p-1 rounded mt-1 text-[11px]">
                          <strong>Resolved:</strong> {item.resolutionNotes}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.reporterEmployeeName || 'System'}
                    </TableCell>
                    <TableCell className="text-right">
                      {item.status !== 'RESOLVED' && (
                        <div>
                          {resolvingId === item.id ? (
                            <div className="space-y-1.5 text-left inline-block">
                              <Input
                                placeholder="Resolution notes..."
                                value={resolutionNotes}
                                onChange={(e) => setResolutionNotes(e.target.value)}
                                className="h-7 text-xs w-48"
                              />
                              <div className="flex gap-1 justify-end">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setResolvingId(null)}
                                  className="h-6 text-[10px]"
                                >
                                  Cancel
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => handleResolveSubmit(item.id)}
                                  disabled={isSubmitting || !resolutionNotes.trim()}
                                  className="h-6 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                  Resolve
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setResolvingId(item.id)}
                              className="text-xs h-8"
                            >
                              Resolve
                            </Button>
                          )}
                        </div>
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
