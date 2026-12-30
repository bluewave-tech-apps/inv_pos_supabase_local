/**
 * Supplier Compliance Documents Master Profile Tab
 * Feature: 009-supplier-management (US6: T068)
 * @module modules/suppliers/components/profile/SupplierDocumentsTab
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Download,
  FileText,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  deleteSupplierDocumentServerFn,
  getSupplierDocumentDownloadUrlServerFn,
  listSupplierDocumentsServerFn,
  runDocumentExpirationSweepServerFn,
} from '../../api/supplier-documents.api'
import type { SupplierDetailDTO, SupplierDocumentDTO } from '../../types/supplier.types'
import { DocumentExpirationBadge } from './DocumentExpirationBadge'
import { DocumentVerificationDialog } from './DocumentVerificationDialog'
import { UploadDocumentDialog } from './UploadDocumentDialog'

interface SupplierDocumentsTabProps {
  supplier: SupplierDetailDTO
}

export const SupplierDocumentsTab: React.FC<SupplierDocumentsTabProps> = ({ supplier }) => {
  const { t, i18n } = useTranslation('suppliers')
  const { hasPermission } = useAuthorization()
  const canManage = hasPermission('suppliers.document.manage')
  const canVerify = hasPermission('suppliers.document.verify')

  const queryClient = useQueryClient()
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [selectedVerifyDoc, setSelectedVerifyDoc] = useState<SupplierDocumentDTO | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SupplierDocumentDTO | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  // Fetch documents
  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['supplier-documents', supplier.id],
    queryFn: async () => {
      return await listSupplierDocumentsServerFn({ data: supplier.id })
    },
  })

  // Manual expiration sweep mutation
  const sweepMutation = useMutation({
    mutationFn: async () => {
      return await runDocumentExpirationSweepServerFn()
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['supplier-documents', supplier.id] })
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplier.id] })
      toast.success(
        t('documents.sweepSuccessToast', {
          count: formatLocaleNumber(result.evaluatedDocumentsCount, i18n.language),
          alerts: formatLocaleNumber(result.alertsCreated, i18n.language),
        }),
      )
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('documents.sweepFailedError'),
      )
    },
  })

  // Delete document mutation
  const deleteMutation = useMutation({
    mutationFn: async (documentId: string) => {
      return await deleteSupplierDocumentServerFn({
        data: { id: documentId, supplierId: supplier.id },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-documents', supplier.id] })
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplier.id] })
      setDeleteTarget(null)
      toast.success(t('documents.deletedToast'))
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('documents.deleteFailedError'),
      )
    },
  })

  const handleDownload = async (doc: SupplierDocumentDTO) => {
    try {
      setDownloadingId(doc.id)
      const result = await getSupplierDocumentDownloadUrlServerFn({
        data: { documentId: doc.id },
      })
      window.open(result.downloadUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast.error(
        err instanceof Error && err.message ? err.message : t('documents.downloadFailedError'),
      )
    } finally {
      setDownloadingId(null)
    }
  }

  const complianceKey = supplier.complianceStatus || 'PENDING'

  return (
    <>
      <div className="space-y-6">
        {/* Compliance Overview Card */}
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  <span>{t('documents.title')}</span>
                </CardTitle>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                    complianceKey === 'COMPLIANT'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : complianceKey === 'EXPIRED_DOCUMENTS' || complianceKey === 'NON_COMPLIANT'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                  }`}
                >
                  {t(`enums.complianceStatus.${complianceKey}`, { defaultValue: complianceKey })}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">{t('documents.subtitle')}</p>
            </div>

            {canManage && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={sweepMutation.isPending}
                  onClick={() => sweepMutation.mutate()}
                  className="h-8 text-xs gap-1.5"
                  title={t('documents.sweepTooltip')}
                >
                  <RefreshCw
                    className={`h-3 w-3 ${sweepMutation.isPending ? 'animate-spin' : ''}`}
                  />
                  {t('documents.runAuditSweep')}
                </Button>

                <Button
                  size="sm"
                  onClick={() => setIsUploadOpen(true)}
                  className="h-8 text-xs gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t('documents.uploadDocument')}
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                {t('documents.loading')}
              </div>
            ) : documents.length === 0 ? (
              <div className="text-center py-10 border border-dashed rounded-lg bg-muted/20 text-muted-foreground text-xs">
                {t('documents.empty')}
              </div>
            ) : (
              <div className="rounded-lg border border-border/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="text-xs">{t('documents.colType')}</TableHead>
                      <TableHead className="text-xs">{t('documents.colRefFile')}</TableHead>
                      <TableHead className="text-xs">{t('documents.colExpiry')}</TableHead>
                      <TableHead className="text-xs">{t('documents.colVerification')}</TableHead>
                      <TableHead className="text-xs text-end">
                        {t('documents.colActions')}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {documents.map((doc) => (
                      <TableRow key={doc.id} className="text-xs">
                        {/* Document Type */}
                        <TableCell>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-foreground">
                              {t(`enums.documentType.${doc.documentType}`, {
                                defaultValue: doc.documentType.replace(/_/g, ' '),
                              })}
                            </span>
                            {doc.isMandatory && (
                              <span className="text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 font-semibold px-1.5 py-0.5 rounded-sm">
                                {t('documents.mandatoryBadge')}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        {/* Reference & File */}
                        <TableCell>
                          <span
                            dir="ltr"
                            className="font-mono text-xs text-foreground inline-block"
                          >
                            {doc.documentNumber || t('common.none')}
                          </span>
                          <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                            <span>{doc.fileName}</span>
                            <span className="text-[10px]">
                              {t('documents.sizeKb', {
                                size: formatLocaleNumber(
                                  Math.max(1, Math.round(doc.fileSizeBytes / 1024)),
                                  i18n.language,
                                ),
                              })}
                            </span>
                          </div>
                          {doc.notes && (
                            <span className="text-[10px] text-muted-foreground block mt-0.5 max-w-xs">
                              {t('documents.notesLabel', { notes: doc.notes })}
                            </span>
                          )}
                        </TableCell>

                        {/* Expiration Date & Badge */}
                        <TableCell>
                          <div className="space-y-1">
                            <span className="font-mono text-xs text-foreground block">
                              {doc.expirationDate
                                ? formatLocaleDate(doc.expirationDate, i18n.language)
                                : t('documents.noExpiration')}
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
                              {t('documents.verified')}
                            </span>
                          ) : doc.verificationStatus === 'REJECTED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                              <XCircle className="h-3 w-3" />
                              {t('documents.rejected')}
                            </span>
                          ) : doc.verificationStatus === 'EXPIRED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                              <ShieldAlert className="h-3 w-3" />
                              {t('documents.expiredStatus')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                              {t('documents.pendingAudit')}
                            </span>
                          )}
                          {doc.verifiedByEmployeeName && (
                            <span className="text-[10px] text-muted-foreground block mt-0.5">
                              {t('common.byAuthor', { name: doc.verifiedByEmployeeName })}
                            </span>
                          )}
                          {doc.rejectionReason && (
                            <span className="text-[10px] text-rose-600 block mt-0.5 max-w-xs">
                              {t('documents.reasonLabel', { reason: doc.rejectionReason })}
                            </span>
                          )}
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-end">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDownload(doc)}
                              disabled={downloadingId === doc.id}
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              title={t('documents.downloadTitle')}
                              aria-label={t('documents.downloadTitle')}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                            {canVerify && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setSelectedVerifyDoc(doc)}
                                className="h-7 w-7 text-primary hover:bg-primary/10"
                                title={t('documents.verifyTitle')}
                                aria-label={t('documents.verifyTitle')}
                              >
                                <ShieldCheck className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeleteTarget(doc)}
                                disabled={deleteMutation.isPending}
                                className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                title={t('documents.deleteTitle')}
                                aria-label={t('documents.deleteTitle')}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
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

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('documents.deleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('documents.deleteConfirmDesc', {
                name: deleteTarget?.fileName || '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deleteTarget) {
                  deleteMutation.mutate(deleteTarget.id)
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? t('common.processing') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
