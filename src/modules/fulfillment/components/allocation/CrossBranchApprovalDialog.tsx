/**
 * Cross-Branch Fulfillment Approval Dialog
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/allocation/CrossBranchApprovalDialog
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { AlertTriangle } from 'lucide-react';

interface CrossBranchApprovalDialogProps {
  isOpen: boolean;
  fulfillmentNumber: string;
  sourceBranchName?: string;
  targetWarehouseName?: string;
  isSubmitting?: boolean;
  onClose: () => void;
  onApprove: (reason: string) => Promise<void>;
}

export const CrossBranchApprovalDialog: React.FC<CrossBranchApprovalDialogProps> = ({
  isOpen,
  fulfillmentNumber,
  sourceBranchName,
  targetWarehouseName,
  isSubmitting = false,
  onClose,
  onApprove,
}) => {
  const { t } = useTranslation('fulfillment');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleApprove = async () => {
    if (reason.trim().length < 5) {
      setError(t('components.crossBranchDialog.reasonMinError'));
      return;
    }
    setError(null);
    await onApprove(reason);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-600">
            <AlertTriangle className="h-5 w-5" />
            {t('components.crossBranchDialog.title')}
          </DialogTitle>
          <DialogDescription>
            {t('components.crossBranchDialog.description', {
              fulfillmentNumber,
              sourceBranch: sourceBranchName || t('components.crossBranchDialog.defaultSourceBranch'),
              targetWarehouse:
                targetWarehouseName || t('components.crossBranchDialog.defaultTargetWarehouse'),
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="approval-reason">
              {t('components.crossBranchDialog.reasonLabel')} <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="approval-reason"
              placeholder={t('components.crossBranchDialog.reasonPlaceholder')}
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button onClick={handleApprove} disabled={isSubmitting || reason.trim().length < 5}>
            {isSubmitting
              ? t('components.crossBranchDialog.submitting')
              : t('components.crossBranchDialog.authorizeBtn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
