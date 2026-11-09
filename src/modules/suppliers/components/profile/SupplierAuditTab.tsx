/**
 * Supplier Audit Trail & Historical Approvals Tab
 * Feature: 009-supplier-management (US7: T054)
 * @module modules/suppliers/components/profile/SupplierAuditTab
 */

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { History, ShieldCheck, Lock, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import { getSupplierAuditTrailServerFn } from '../../api/supplier-approvals.api';
import { SupplierStatusBadge } from '../list/SupplierStatusBadge';
import type { SupplierDetailDTO, SupplierStatus } from '../../types/supplier.types';

interface SupplierAuditTabProps {
  supplier: SupplierDetailDTO;
}

export const SupplierAuditTab: React.FC<SupplierAuditTabProps> = ({ supplier }) => {
  const { data: auditData, isLoading } = useQuery({
    queryKey: ['supplier-audit-trail', supplier.id],
    queryFn: async () => {
      return await getSupplierAuditTrailServerFn({ data: supplier.id });
    },
  });

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Lifecycle Status History (Enforced Immutable by PostgreSQL Trigger) */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              <span>Lifecycle State Transitions</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-muted px-2 py-0.5 rounded-full text-muted-foreground">
                <Lock className="h-2.5 w-2.5" />
                Immutable Trigger Enforced
              </span>
            </CardTitle>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Append-only audit ledger of every status shift, reason, and responsible employee.
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-6 text-xs text-muted-foreground">
              Loading status history...
            </div>
          ) : !auditData?.statusHistory.length ? (
            <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-lg bg-muted/20">
              No status transitions recorded yet.
            </div>
          ) : (
            <div className="rounded-lg border border-border/80 overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="text-xs">Date & Time</TableHead>
                    <TableHead className="text-xs">Transition</TableHead>
                    <TableHead className="text-xs">Reason / Justification</TableHead>
                    <TableHead className="text-xs">Changed By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditData.statusHistory.map((item) => (
                    <TableRow key={item.id} className="text-xs">
                      <TableCell className="font-mono text-[11px] text-muted-foreground">
                        {formatDate(item.createdAt)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <SupplierStatusBadge status={item.fromStatus as SupplierStatus} />
                          <ArrowRight className="h-3 w-3 text-muted-foreground" />
                          <SupplierStatusBadge status={item.toStatus as SupplierStatus} />
                        </div>
                      </TableCell>
                      <TableCell className="text-foreground max-w-md">
                        {item.reason}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        {item.changedByEmployeeName}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Formal Approval Actions (Separation of Duties) */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Formal Governance Approvals</span>
            </CardTitle>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Centralized approvals and rejections recorded in compliance with internal separation of duties policies.
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-6 text-xs text-muted-foreground">
              Loading approval history...
            </div>
          ) : !auditData?.approvalActions.length ? (
            <div className="text-center py-8 text-xs text-muted-foreground border border-dashed rounded-lg bg-muted/20">
              No formal approval decisions recorded for this supplier.
            </div>
          ) : (
            <div className="rounded-lg border border-border/80 overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="text-xs">Date & Time</TableHead>
                    <TableHead className="text-xs">Document Type</TableHead>
                    <TableHead className="text-xs">Decision</TableHead>
                    <TableHead className="text-xs">Authorized Approver</TableHead>
                    <TableHead className="text-xs">Reviewer Comments</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditData.approvalActions.map((action) => (
                    <TableRow key={action.id} className="text-xs">
                      <TableCell className="font-mono text-[11px] text-muted-foreground">
                        {formatDate(action.createdAt)}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-semibold text-foreground">
                        {action.documentType}
                      </TableCell>
                      <TableCell>
                        {action.action === 'APPROVED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                            <XCircle className="h-3 w-3" />
                            Rejected
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        {action.approverName}
                      </TableCell>
                      <TableCell className="text-muted-foreground max-w-sm">
                        {action.comments || '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

