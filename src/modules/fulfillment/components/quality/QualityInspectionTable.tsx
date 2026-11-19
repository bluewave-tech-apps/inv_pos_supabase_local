/**
 * Quality Inspection Table Component
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/quality/QualityInspectionTable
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
          <ShieldAlert className="h-3 w-3" /> Overridden
        </Badge>
      );
    }
    switch (outcome) {
      case 'PASSED':
        return (
          <Badge variant="default" className="bg-emerald-600 gap-1">
            <CheckCircle2 className="h-3 w-3" /> Passed
          </Badge>
        );
      case 'PARTIALLY_PASSED':
        return (
          <Badge variant="secondary" className="text-amber-600 gap-1">
            <AlertTriangle className="h-3 w-3" /> Partial
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge variant="destructive" className="gap-1">
            <XCircle className="h-3 w-3" /> Failed
          </Badge>
        );
      default:
        return <Badge variant="outline">{outcome}</Badge>;
    }
  };

  return (
    <Card className="w-full">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Quality Inspection Records
            </CardTitle>
            <CardDescription>
              Audit results for picked merchandise, multi-round reinspections, and supervisor overrides
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search inspections..."
              className="pl-8"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">Loading inspections...</div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
            <ShieldCheck className="h-10 w-10 mb-2 text-muted-foreground/50" />
            <p className="font-medium">No quality inspections recorded</p>
            <p className="text-sm">Picked fulfillment orders will appear here for quality checks.</p>
          </div>
        ) : (
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Inspection #</TableHead>
                  <TableHead>Fulfillment #</TableHead>
                  <TableHead>Round</TableHead>
                  <TableHead>Auditor</TableHead>
                  <TableHead>Outcome</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => (
                  <TableRow key={item.id} className="hover:bg-muted/50">
                    <TableCell className="font-semibold text-primary">{item.inspectionNumber}</TableCell>
                    <TableCell className="font-medium">{item.fulfillmentNumber}</TableCell>
                    <TableCell>
                      <Badge variant="outline">Round {item.roundNumber}</Badge>
                    </TableCell>
                    <TableCell>
                      {item.inspectorEmployeeName ? (
                        <div className="flex items-center gap-1 text-sm font-medium">
                          <User className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{item.inspectorEmployeeName}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">System</span>
                      )}
                    </TableCell>
                    <TableCell>{getOutcomeBadge(item.overallOutcome, item.isManagerOverride)}</TableCell>
                    <TableCell>{new Date(item.inspectedAt).toLocaleDateString()}</TableCell>
                    <TableCell className="text-right">
                      {item.overallOutcome === 'FAILED' && !item.isManagerOverride && onOverrideInspection && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1 text-amber-600 border-amber-300"
                          onClick={() => onOverrideInspection(item)}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" /> Override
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
