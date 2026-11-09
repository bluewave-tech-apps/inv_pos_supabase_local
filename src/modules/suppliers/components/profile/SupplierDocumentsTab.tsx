/**
 * Supplier Compliance Documents Master Profile Tab
 * Feature: 009-supplier-management (US6: T068)
 * @module modules/suppliers/components/profile/SupplierDocumentsTab
 */

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import {
  FileText,
  Plus,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import {
  listSupplierDocumentsServerFn,
  deleteSupplierDocumentServerFn,
  runDocumentExpirationSweepServerFn,
} from '../../api/supplier-documents.api';
import { DocumentExpirationBadge } from './DocumentExpirationBadge';
import { UploadDocumentDialog } from './UploadDocumentDialog';
import { DocumentVerificationDialog } from './DocumentVerificationDialog';
import type { SupplierDetailDTO, SupplierDocumentDTO } from '../../types/supplier.types';

interface SupplierDocumentsTabProps {
  supplier: SupplierDetailDTO;
}

export const SupplierDocumentsTab: React.FC<SupplierDocumentsTabProps> = ({ supplier }) => {
  const queryClient = useQueryClient();
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedVerifyDoc, setSelectedVerifyDoc] = useState<SupplierDocumentDTO | null>(null);

  // Fetch documents
  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['supplier-documents', supplier.id],
    queryFn: async () => {
      return await listSupplierDocumentsServerFn({ data: supplier.id });
    },
  });

  // Manual expiration sweep mutation
  const sweepMutation = useMutation({
    mutationFn: async () => {
      return await runDocumentExpirationSweepServerFn();
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['supplier-documents', supplier.id] });
      queryClient.invalidateQueries({ queryKey: ['supplier', supplier.id] });
      alert(
        `Compliance sweep completed: Evaluated ${result.evaluatedDocumentsCount} documents, dispatched ${result.alertsCreated} new alerts.`
      );
    },
  });

  // Delete document mutation
  const deleteMutation = useMutation({
    mutationFn: async (documentId: string) => {
      if (!confirm('Are you sure you want to delete this compliance document?')) return;
      return await deleteSupplierDocumentServerFn({
        data: { id: documentId, supplierId: supplier.id },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-documents', supplier.id] });
      queryClient.invalidateQueries({ queryKey: ['supplier', supplier.id] });
    },
  });

  const verifiedCount = documents.filter((d) => d.verificationStatus === 'VERIFIED').length;
  const expiredCount = documents.filter((d) => d.isExpired).length;

  return (
    <div className="space-y-6">
      {/* Compliance Overview Card */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <span>Statutory Compliance Documents</span>
              </CardTitle>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  supplier.complianceStatus === 'COMPLIANT'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                    : supplier.complianceStatus === 'EXPIRED_DOCUMENTS'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                }`}
              >
                {supplier.complianceStatus || 'PENDING'}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Verified legal registrations, quality certificates, and proactive 30/7/1-day expiration alerting.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={sweepMutation.isPending}
              onClick={() => sweepMutation.mutate()}
              className="h-8 text-xs gap-1.5"
              title="Run automated expiration sweep across all compliance documents"
            >
              <RefreshCw className={`h-3 w-3 ${sweepMutation.isPending ? 'animate-spin' : ''}`} />
              Run Audit Sweep
            </Button>

            <Button
              size="sm"
              onClick={() => setIsUploadOpen(true)}
              className="h-8 text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Upload Document
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8 text-xs text-muted-foreground">
              Loading documents...
            </div>
          ) : documents.length === 0 ? (
            <div className="text-center py-10 border border-dashed rounded-lg bg-muted/20 text-muted-foreground text-xs">
              No compliance documents on file. Upload Commercial Registration, Tax Certificates, or Licenses.
            </div>
          ) : (
            <div className="rounded-lg border border-border/80 overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow>
                    <TableHead className="text-xs">Document Type</TableHead>
                    <TableHead className="text-xs">Reference # & File</TableHead>
                    <TableHead className="text-xs">Expiration Date</TableHead>
                    <TableHead className="text-xs">Verification Status</TableHead>
                    <TableHead className="text-xs text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents.map((doc) => (
                    <TableRow key={doc.id} className="text-xs">
                      {/* Document Type */}
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-foreground">
                            {doc.documentType.replace(/_/g, ' ')}
                          </span>
                          {doc.isMandatory && (
                            <span className="text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 font-semibold px-1.5 py-0.2 rounded-sm">
                              Mandatory
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Reference & File */}
                      <TableCell>
                        <span className="font-mono text-xs text-foreground block">
                          {doc.documentNumber || '—'}
                        </span>
                        <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                          <span>{doc.fileName}</span>
                          <span className="text-[10px]">
                            ({(doc.fileSizeBytes / 1024).toFixed(0)} KB)
                          </span>
                        </div>
                      </TableCell>

                      {/* Expiration Date & Badge */}
                      <TableCell>
                        <div className="space-y-1">
                          <span className="font-mono text-xs text-foreground block">
                            {doc.expirationDate || 'No Expiration'}
                          </span>
                          <DocumentExpirationBadge
                            expirationDate={doc.expirationDate}
                            isExpired={doc.isExpired}
                            daysUntilExpiration={doc.daysUntilExpiration}
                          />
                        </div>
                      </TableCell>

                      {/* Verification Status */}
                      <TableCell>
                        {doc.verificationStatus === 'VERIFIED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            Verified
                          </span>
                        ) : doc.verificationStatus === 'REJECTED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                            <XCircle className="h-3 w-3" />
                            Rejected
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                            Pending Audit
                          </span>
                        )}
                        {doc.verifiedByEmployeeName && (
                          <span className="text-[10px] text-muted-foreground block mt-0.5">
                            by {doc.verifiedByEmployeeName}
                          </span>
                        )}
                        {doc.rejectionReason && (
                          <span className="text-[10px] text-rose-600 block mt-0.5 max-w-xs">
                            Reason: {doc.rejectionReason}
                          </span>
                        )}
                      </TableCell>

                      {/* Actions */}
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setSelectedVerifyDoc(doc)}
                            className="h-7 w-7 text-primary hover:bg-primary/10"
                            title="Verify or Reject Document"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteMutation.mutate(doc.id)}
                            disabled={deleteMutation.isPending}
                            className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title="Delete Document"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Upload Dialog */}
      <UploadDocumentDialog
        supplierId={supplier.id}
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
      />

      {/* Verification Dialog */}
      <DocumentVerificationDialog
        supplierId={supplier.id}
        document={selectedVerifyDoc}
        isOpen={!!selectedVerifyDoc}
        onClose={() => setSelectedVerifyDoc(null)}
      />
    </div>
  );
};

