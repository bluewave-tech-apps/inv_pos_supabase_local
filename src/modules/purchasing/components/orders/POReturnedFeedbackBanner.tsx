/**
 * Returned-for-Correction Feedback Banner for Draft Purchase Orders
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/orders/POReturnedFeedbackBanner
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { RotateCcw, FileEdit, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type {
  PurchaseOrderApprovalDTO,
  PurchaseOrderStatus,
} from '@/modules/purchasing/types/purchasing.types';

interface POReturnedFeedbackBannerProps {
  status: PurchaseOrderStatus;
  approvals?: PurchaseOrderApprovalDTO[];
  orderId?: string;
  showEditLink?: boolean;
}

export const POReturnedFeedbackBanner: React.FC<POReturnedFeedbackBannerProps> = ({
  status,
  approvals = [],
  orderId,
  showEditLink = false,
}) => {
  if (status !== 'DRAFT' || approvals.length === 0) {
    return null;
  }

  const latestEvent = approvals[approvals.length - 1];
  if (!latestEvent || latestEvent.decision !== 'RETURNED_FOR_CORRECTION') {
    return null;
  }

  return (
    <div className="p-4 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 font-semibold text-sm text-amber-700 dark:text-amber-300">
          <RotateCcw className="w-4 h-4 shrink-0" />
          <span>Returned for Correction</span>
          <span className="text-xs font-normal text-muted-foreground flex items-center gap-1 ml-1">
            <User className="w-3 h-3" />
            {latestEvent.approverName || 'Approver'} ·{' '}
            {new Date(latestEvent.decidedAt).toLocaleString()}
          </span>
        </div>
        {latestEvent.comments && (
          <p className="text-sm text-foreground/90 bg-background/60 px-3 py-2 rounded border border-amber-500/20">
            {latestEvent.comments}
          </p>
        )}
      </div>

      {showEditLink && orderId && (
        <Link to="/purchasing/orders/$orderId/edit" params={{ orderId }} className="shrink-0">
          <Button
            size="sm"
            className="bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5"
          >
            <FileEdit className="w-4 h-4" />
            Edit Draft PO
          </Button>
        </Link>
      )}
    </div>
  );
};
