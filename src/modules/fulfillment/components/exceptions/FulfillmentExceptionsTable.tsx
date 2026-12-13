/**
 * Fulfillment Exceptions Table Component
 * Feature: 020-fulfillment-shipment-management
 * Task: T059
 * @module modules/fulfillment/components/exceptions/FulfillmentExceptionsTable
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { translateFulfillmentEnum } from '../../utils/fulfillment-i18n';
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
  const { t } = useTranslation('fulfillment');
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
    const label = translateFulfillmentEnum(t, 'exceptionSeverities', severity);
    switch (severity) {
      case 'CRITICAL':
        return <Badge className="bg-red-700 text-white font-bold">{label}</Badge>;
      case 'HIGH':
        return <Badge variant="destructive">{label}</Badge>;
      case 'MEDIUM':
        return <Badge className="bg-amber-600 text-white">{label}</Badge>;
      default:
        return <Badge variant="outline">{label}</Badge>;
    }
  };

  const getStatusBadge = (status: FulfillmentExceptionStatus) => {
    const label = translateFulfillmentEnum(t, 'exceptionStatuses', status);
    switch (status) {
      case 'OPEN':
        return <Badge variant="destructive"><AlertTriangle className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'INVESTIGATING':
        return <Badge className="bg-amber-600 text-white"><Clock className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'RESOLVED':
        return <Badge className="bg-emerald-600 text-white"><CheckCircle2 className="w-3 h-3 me-1" /> {label}</Badge>;
      case 'IGNORED':
        return <Badge variant="outline">{label}</Badge>;
      default:
        return <Badge variant="outline">{label}</Badge>;
    }
  };

  const handleResolveSubmit = async (exceptionId: string) => {
    if (!resolutionNotes.trim()) {
      toast.error(t('components.exceptionsTable.errors.notesRequired'));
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
      toast.error(err.message || t('components.exceptionsTable.errors.resolveFailed'));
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
              {t('components.exceptionsTable.title')}
            </CardTitle>
            <CardDescription>
              {t('components.exceptionsTable.description')}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('components.exceptionsTable.searchPlaceholder')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="ps-8"
              />
            </div>
            <select
              className="h-9 px-3 border rounded-md text-sm bg-background"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">{t('common.allStatuses')}</option>
              <option value="OPEN">{t('components.exceptionsTable.openOnly')}</option>
              <option value="INVESTIGATING">{t('exceptionStatuses.INVESTIGATING')}</option>
              <option value="RESOLVED">{t('exceptionStatuses.RESOLVED')}</option>
              <option value="IGNORED">{t('exceptionStatuses.IGNORED')}</option>
            </select>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">
            {t('components.exceptionsTable.loading')}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground border rounded-lg border-dashed">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            {t('components.exceptionsTable.empty')}
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('components.exceptionsTable.columns.fulfillmentNo')}</TableHead>
                  <TableHead>{t('components.exceptionsTable.columns.type')}</TableHead>
                  <TableHead>{t('components.exceptionsTable.columns.severity')}</TableHead>
                  <TableHead>{t('components.exceptionsTable.columns.status')}</TableHead>
                  <TableHead className="w-1/3">
                    {t('components.exceptionsTable.columns.description')}
                  </TableHead>
                  <TableHead>{t('components.exceptionsTable.columns.reportedBy')}</TableHead>
                  <TableHead className="text-end">
                    {t('components.exceptionsTable.columns.action')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.id} className="hover:bg-muted/50">
                    <TableCell className="font-mono font-medium text-xs" dir="ltr">
                      {item.fulfillmentNumber}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {translateFulfillmentEnum(t, 'exceptionTypes', item.exceptionType)}
                      </Badge>
                    </TableCell>
                    <TableCell>{getSeverityBadge(item.severity)}</TableCell>
                    <TableCell>{getStatusBadge(item.status)}</TableCell>
                    <TableCell className="text-xs">
                      <div className="line-clamp-2">{item.description}</div>
                      {item.resolutionNotes && (
                        <div className="text-emerald-700 bg-emerald-50 p-1 rounded mt-1 text-[11px]">
                          <strong>{t('components.exceptionsTable.resolvedPrefix')}</strong>{' '}
                          {item.resolutionNotes}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.reporterEmployeeName || t('common.system')}
                    </TableCell>
                    <TableCell className="text-end">
                      {item.status !== 'RESOLVED' && (
                        <div>
                          {resolvingId === item.id ? (
                            <div className="space-y-1.5 text-start inline-block">
                              <Input
                                placeholder={t('components.exceptionsTable.resolutionNotesPlaceholder')}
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
                                  {t('common.cancel')}
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => handleResolveSubmit(item.id)}
                                  disabled={isSubmitting || !resolutionNotes.trim()}
                                  className="h-6 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                  {t('components.exceptionsTable.resolveBtn')}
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
                              {t('components.exceptionsTable.resolveBtn')}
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
