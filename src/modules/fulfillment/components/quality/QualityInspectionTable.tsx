/**
 * Quality Inspection Table Component
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/quality/QualityInspectionTable
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate } from '@/lib/i18n/format';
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
import { Search, ShieldAlert, CheckCircle2, XCircle, AlertTriangle, ShieldCheck, User } from 'lucide-react';
import type { QualityInspectionOutcome } from '../../types/fulfillment.types';

export interface QualityInspectionRow {
  id: string;
  inspectionNumber: string;
  fulfillmentId: string;
  fulfillmentNumber: string;
  roundNumber: number;
  overallOutcome: QualityInspectionOutcome;
  isManagerOverride: boolean;
  inspectorEmployeeName?: string | null;
  itemsCount: number;
  inspectedAt: string;
}

interface QualityInspectionTableProps {
  inspections: QualityInspectionRow[];
  isLoading?: boolean;
  onInspectFulfillment?: (fulfillmentId: string) => void;
  onOverrideInspection?: (inspection: QualityInspectionRow) => void;
}

export const QualityInspectionTable: React.FC<QualityInspectionTableProps> = ({
  inspections,
  isLoading = false,
  onInspectFulfillment,
  onOverrideInspection,
}) => {
  const { t, i18n } = useTranslation('fulfillment');
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = inspections.filter(
    (i) =>
      i.inspectionNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      i.fulfillmentNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (i.inspectorEmployeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false)
  );

  const getOutcomeBadge = (outcome: QualityInspectionOutcome, isOverride: boolean) => {
    if (isOverride) {
      return (
        <Badge variant="outline" className="border-amber-500 text-amber-600 gap-1">
          <ShieldAlert className="h-3 w-3" /> {t('components.qualityTable.overriddenBadge')}
        </Badge>
      );
    }
    const label = translateFulfillmentEnum(t, 'qualityOutcomes', outcome);
    switch (outcome) {
      case 'PASSED':
        return (
          <Badge variant="default" className="bg-emerald-600 gap-1">
            <CheckCircle2 className="h-3 w-3" /> {label}
          </Badge>
        );
      case 'PARTIALLY_PASSED':
        return (
          <Badge variant="secondary" className="text-amber-600 gap-1">
            <AlertTriangle className="h-3 w-3" /> {label}
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge variant="destructive" className="gap-1">
            <XCircle className="h-3 w-3" /> {label}
          </Badge>
        );
      default:
        return <Badge variant="outline">{label}</Badge>;
    }
  };

  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              {t('components.qualityTable.title')}
            </CardTitle>
            <CardDescription>
              {t('components.qualityTable.description')}
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('components.qualityTable.searchPlaceholder')}
              className="ps-8"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            {t('components.qualityTable.loading')}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
            <ShieldCheck className="h-10 w-10 mb-2 text-muted-foreground/50" />
            <p className="font-medium">{t('components.qualityTable.emptyTitle')}</p>
            <p className="text-sm">{t('components.qualityTable.emptyDesc')}</p>
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('components.qualityTable.columns.inspectionNo')}</TableHead>
                  <TableHead>{t('components.qualityTable.columns.fulfillmentNo')}</TableHead>
                  <TableHead>{t('components.qualityTable.columns.round')}</TableHead>
                  <TableHead>{t('components.qualityTable.columns.auditor')}</TableHead>
                  <TableHead>{t('components.qualityTable.columns.outcome')}</TableHead>
                  <TableHead>{t('components.qualityTable.columns.date')}</TableHead>
                  <TableHead className="text-end">{t('components.qualityTable.columns.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.id} className="hover:bg-muted/50">
                    <TableCell className="font-semibold text-primary" dir="ltr">
                      {item.inspectionNumber}
                    </TableCell>
                    <TableCell className="font-medium" dir="ltr">
                      {item.fulfillmentNumber}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {t('components.qualityTable.roundBadge', { round: item.roundNumber })}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {item.inspectorEmployeeName ? (
                        <div className="flex items-center gap-1 text-sm font-medium">
                          <User className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{item.inspectorEmployeeName}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">
                          {t('common.system')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{getOutcomeBadge(item.overallOutcome, item.isManagerOverride)}</TableCell>
                    <TableCell>{formatLocaleDate(item.inspectedAt, i18n.language)}</TableCell>
                    <TableCell className="text-end">
                      {item.overallOutcome === 'FAILED' && !item.isManagerOverride && onOverrideInspection && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1 text-amber-600 border-amber-300"
                          onClick={() => onOverrideInspection(item)}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />{' '}
                          {t('components.qualityTable.overrideBtn')}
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
