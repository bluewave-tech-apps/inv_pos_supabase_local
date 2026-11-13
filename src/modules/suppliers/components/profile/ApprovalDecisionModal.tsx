/**
 * Formal Approval / Rejection Decision Modal
 * Feature: 009-supplier-management (US7: T053)
 * @module modules/suppliers/components/profile/ApprovalDecisionModal
 */

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
  const queryClient = useQueryClient();
  const [comments, setComments] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isReject = decision === 'REJECTED';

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
      queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-audit-trail', supplierId] });
      onClose();
    },
    onError: (err: any) => {
      setErrorMsg(err.message || 'Approval action failed');
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            {isReject ? (
              <XCircle className="h-5 w-5 text-rose-600" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
            )}
            <span>
              {isReject ? 'Reject Approval Request' : 'Confirm Formal Approval'}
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
            {isReject
              ? 'Please provide a formal rejection justification. This will be recorded immutably in the compliance audit trail.'
              : 'You are issuing formal sign-off for this vendor document. Separation of duties prohibits self-approval of requests you created unless holding bypass privileges.'}
          </p>

          <div>
            <Label htmlFor="comments" className="text-xs">
              Reviewer Notes / Justification {isReject && <span className="text-destructive">*</span>}
            </Label>
            <Textarea
              id="comments"
              value={comments}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setComments(e.target.value)}
              placeholder={isReject ? 'State reason for rejection...' : 'Optional approval notes...'}
              className="mt-1 text-xs min-h-[80px]"
              required={isReject}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            Cancel
          </Button>
          <Button
            size="sm"
            variant={isReject ? 'destructive' : 'default'}
            disabled={mutation.isPending || (isReject && !comments.trim())}
            onClick={() => mutation.mutate()}
            className="text-xs"
          >
            {mutation.isPending
              ? 'Processing...'
              : isReject
              ? 'Confirm Rejection'
              : 'Grant Approval'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
