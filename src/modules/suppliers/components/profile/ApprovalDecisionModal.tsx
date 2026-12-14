/**
 * Formal Approval / Rejection Decision Modal
 * Feature: 009-supplier-management (US7: T053)
 * @module modules/suppliers/components/profile/ApprovalDecisionModal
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
import { AlertCircle, ShieldCheck, XCircle } from 'lucide-react';
import { executeApprovalDecisionServerFn } from '../../api/supplier-approvals.api';

interface ApprovalDecisionModalProps {
  supplierId: string;
  documentType:
    | 'SUPPLIER_ONBOARDING'
    | 'SUPPLIER_BANK_ACCOUNT'
    | 'SUPPLIER_CREDIT_LIMIT'
    | 'SUPPLIER_PRICE_SCHEDULE'
    | 'SUPPLIER_SUSPENSION';
  documentId: string;
  decision: 'APPROVED' | 'REJECTED';
  isOpen: boolean;
  onClose: () => void;
}

export const ApprovalDecisionModal: React.FC<ApprovalDecisionModalProps> = ({
  supplierId,
  documentType,
  documentId,
  decision,
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation('suppliers');
  const queryClient = useQueryClient();
  const [comments, setComments] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isReject = decision === 'REJECTED';

  useEffect(() => {
    if (isOpen) {
      setComments('');
      setErrorMsg(null);
    }
  }, [isOpen, decision, documentId]);

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      return await executeApprovalDecisionServerFn({
        data: {
          documentType,
          documentId,
          decision,
          comments: comments.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['suppliers-list'] });
      queryClient.invalidateQueries({ queryKey: ['supplier-audit-trail', supplierId] });
      toast.success(t('approvals.successToast'));
      onClose();
    },
    onError: (err: unknown) => {
      const rawMsg = err instanceof Error && err.message ? err.message : '';
      const friendly = rawMsg.includes('SeparationOfDutiesError')
        ? t('errors.selfApprovalForbidden')
        : rawMsg || t('approvals.failedError');
      setErrorMsg(friendly);
      toast.error(friendly);
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            {isReject ? (
              <XCircle className="h-5 w-5 text-rose-600" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
            )}
            <span>
              {isReject ? t('approvals.modalRejectTitle') : t('approvals.modalApproveTitle')}
            </span>
          </DialogTitle>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-4 py-2">
          <p className="text-xs text-muted-foreground">
            {isReject ? t('approvals.modalRejectDesc') : t('approvals.modalApproveDesc')}
          </p>

          <div>
            <Label htmlFor="comments" className="text-xs">
              {t('approvals.notesLabel')}{' '}
              {isReject && <span className="text-destructive">*</span>}
            </Label>
            <Textarea
              id="comments"
              value={comments}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setComments(e.target.value)}
              placeholder={
                isReject
                  ? t('approvals.rejectPlaceholder')
                  : t('approvals.approvePlaceholder')
              }
              className="mt-1 text-xs min-h-[80px]"
              required={isReject}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={mutation.isPending}
            className="text-xs"
          >
            {t('common.cancel')}
          </Button>
          <Button
            size="sm"
            variant={isReject ? 'destructive' : 'default'}
            disabled={mutation.isPending || (isReject && !comments.trim())}
            onClick={() => mutation.mutate()}
            className="text-xs"
          >
            {mutation.isPending
              ? t('common.processing')
              : isReject
                ? t('approvals.confirmRejection')
                : t('approvals.grantApproval')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
