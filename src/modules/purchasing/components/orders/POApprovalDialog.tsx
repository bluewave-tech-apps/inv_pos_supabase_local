/**
 * Purchase Order Approval & Rejection Modal Dialogs
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/POApprovalDialog
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';

interface POApprovalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (comments: string) => void;
  poNumber: string;
  isSubmitting?: boolean;
}

export const POApprovalDialog: React.FC<POApprovalDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  poNumber,
  isSubmitting = false,
}) => {
  const { t } = useTranslation('purchasing');
  const [comments, setComments] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setComments('');
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(comments);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-primary">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              {t('approval.approveTitle')}
            </DialogTitle>
            <DialogDescription>
              {t('approval.approveConfirmDesc', { poNumber })}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">
              {t('approval.commentsOptional')}
            </label>
            <Input
              placeholder={t('approval.commentsPlaceholder')}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSubmitting ? t('approval.approving') : t('approval.confirmApproval')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface PORejectionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  poNumber: string;
  isSubmitting?: boolean;
}

export const PORejectionDialog: React.FC<PORejectionDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  poNumber,
  isSubmitting = false,
}) => {
  const { t } = useTranslation('purchasing');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setReason('');
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) return;
    onConfirm(trimmed);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <XCircle className="w-5 h-5" />
              {t('approval.rejectTitle')}
            </DialogTitle>
            <DialogDescription>
              {t('approval.rejectConfirmDesc', { poNumber })}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">
              {t('approval.mandatoryReasonLabel')}
            </label>
            <Input
              placeholder={t('approval.rejectReasonPlaceholder')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              minLength={3}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={isSubmitting || reason.trim().length < 3}
            >
              {isSubmitting ? t('approval.rejecting') : t('approval.confirmRejection')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface POReturnDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (comments: string) => void;
  poNumber: string;
  isSubmitting?: boolean;
}

export const POReturnDialog: React.FC<POReturnDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  poNumber,
  isSubmitting = false,
}) => {
  const { t } = useTranslation('purchasing');
  const [comments, setComments] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setComments('');
    }
  }, [isOpen]);

  const trimmedComments = comments.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmedComments.length < 3) return;
    onConfirm(trimmedComments);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600">
              <RotateCcw className="w-5 h-5" />
              {t('approval.returnTitle')}
            </DialogTitle>
            <DialogDescription>
              {t('approval.returnConfirmDesc', { poNumber })}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <label className="text-xs font-medium text-muted-foreground block mb-1.5">
              {t('approval.correctionInstructionsLabel')}
            </label>
            <Input
              placeholder={t('approval.correctionPlaceholder')}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              required
              minLength={3}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              className="bg-amber-600 hover:bg-amber-700 text-white"
              disabled={isSubmitting || trimmedComments.length < 3}
            >
              {isSubmitting ? t('approval.returning') : t('approval.returnOrderButton')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

