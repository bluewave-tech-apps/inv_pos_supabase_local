/**
 * Compliance Document Verification Dialog
 * Feature: 009-supplier-management (US6: T067)
 * @module modules/suppliers/components/profile/DocumentVerificationDialog
 */

import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { AlertCircle, ShieldCheck, CheckCircle2, XCircle } from 'lucide-react';
import { verifySupplierDocumentServerFn } from '../../api/supplier-documents.api';
import { formatLocaleDate } from '@/lib/i18n/format';
import type { SupplierDocumentDTO } from '../../types/supplier.types';

interface DocumentVerificationDialogProps {
  supplierId: string;
  document: SupplierDocumentDTO | null;
  isOpen: boolean;
  onClose: () => void;
}

export const DocumentVerificationDialog: React.FC<DocumentVerificationDialogProps> = ({
  supplierId,
  document,
  isOpen,
  onClose,
}) => {
  const { t, i18n } = useTranslation('suppliers');
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<'VERIFIED' | 'REJECTED'>('VERIFIED');
  const [rejectionReason, setRejectionReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDecision('VERIFIED');
      setRejectionReason('');
      setErrorMsg(null);
    }
  }, [isOpen, document?.id]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!document) return;
      setErrorMsg(null);
      return await verifySupplierDocumentServerFn({
        data: {
          documentId: document.id,
          decision,
          rejectionReason: decision === 'REJECTED' ? rejectionReason.trim() : undefined,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-documents', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('documents.verifyDialog.successToast'));
      onClose();
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('documents.verifyDialog.failedError');
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  if (!document) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <span>{t('documents.verifyDialog.title')}</span>
          </DialogTitle>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-4 py-2">
          <div className="p-3 rounded-lg bg-muted/40 border text-xs space-y-1">
            <div className="font-semibold text-foreground">
              {t(`enums.documentType.${document.documentType}`, {
                defaultValue: document.documentType,
              })}
            </div>
            <div className="text-muted-foreground">
              {t('documents.verifyDialog.meta', {
                fileName: document.fileName,
                ref: document.documentNumber || t('common.na'),
              })}
            </div>
            {document.expirationDate && (
              <div className="text-muted-foreground">
                {t('documents.verifyDialog.expiresMeta', {
                  date: formatLocaleDate(document.expirationDate, i18n.language),
                })}
              </div>
            )}
          </div>

          <div>
            <Label className="text-xs">{t('documents.verifyDialog.decisionLabel')}</Label>
            <div className="grid grid-cols-2 gap-2 mt-1.5">
              <button
                type="button"
                onClick={() => setDecision('VERIFIED')}
                className={`py-2 px-3 text-xs font-semibold rounded-md border flex items-center justify-center gap-1.5 transition-colors ${
                  decision === 'VERIFIED'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-input hover:bg-muted/60 text-muted-foreground'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('documents.verifyDialog.markVerified')}
              </button>

              <button
                type="button"
                onClick={() => setDecision('REJECTED')}
                className={`py-2 px-3 text-xs font-semibold rounded-md border flex items-center justify-center gap-1.5 transition-colors ${
                  decision === 'REJECTED'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'border-input hover:bg-muted/60 text-muted-foreground'
                }`}
              >
                <XCircle className="h-3.5 w-3.5" />
                {t('documents.verifyDialog.rejectDocument')}
              </button>
            </div>
          </div>

          {decision === 'REJECTED' && (
            <div>
              <Label htmlFor="rejectionReason" className="text-xs">
                {t('documents.verifyDialog.rejectionReasonLabel')}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="rejectionReason"
                value={rejectionReason}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setRejectionReason(e.target.value)
                }
                placeholder={t('documents.verifyDialog.rejectionReasonPlaceholder')}
                className="mt-1 text-xs min-h-[70px]"
                required
              />
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={mutation.isPending}
            onClick={onClose}
            className="text-xs"
          >
            {t('common.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={mutation.isPending || (decision === 'REJECTED' && !rejectionReason.trim())}
            onClick={() => mutation.mutate()}
            className="text-xs"
          >
            {mutation.isPending ? t('common.saving') : t('documents.verifyDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
