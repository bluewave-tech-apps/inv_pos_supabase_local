/**
 * Supplier Approval Queue Banner & Action Controls
 * Feature: 009-supplier-management (US7: T053)
 * @module modules/suppliers/components/profile/SupplierApprovalQueueDialog
 */

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ShieldAlert, CheckCircle2, XCircle, Lock } from 'lucide-react';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { ApprovalDecisionModal } from './ApprovalDecisionModal';
import type { SupplierDetailDTO } from '../../types/supplier.types';

interface SupplierApprovalQueueBannerProps {
  supplier: SupplierDetailDTO;
}

export const SupplierApprovalQueueBanner: React.FC<SupplierApprovalQueueBannerProps> = ({
  supplier,
}) => {
  const { hasPermission } = useAuthorization();
  const canApprove =
    hasPermission('suppliers.supplier.approve') ||
    hasPermission('suppliers.supplier.manage');

  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    decision: 'APPROVED' | 'REJECTED';
  }>({
    isOpen: false,
    decision: 'APPROVED',
  });

  if (supplier.status !== 'PENDING_APPROVAL') {
    return null;
  }

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-900/40 text-amber-900 dark:text-amber-200">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold">Vendor Onboarding Awaiting Managerial Approval</h4>
            <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
              This supplier profile has been submitted for enterprise activation. Under separation of duties, the submitter cannot self-authorize this request unless holding bypass privileges.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canApprove ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setModalState({ isOpen: true, decision: 'REJECTED' })}
                className="h-8 text-xs text-rose-700 hover:text-rose-800 hover:bg-rose-50 border-rose-200 gap-1.5"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject Onboarding
              </Button>

              <Button
                size="sm"
                onClick={() => setModalState({ isOpen: true, decision: 'APPROVED' })}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve & Activate
              </Button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-800/70 dark:text-amber-400 bg-amber-100/60 dark:bg-amber-900/40 px-2.5 py-1 rounded-md font-medium">
              <Lock className="h-3.5 w-3.5" />
              Requires approval permission
            </span>
          )}
        </div>
      </div>

      <ApprovalDecisionModal
        supplierId={supplier.id}
        documentType="SUPPLIER_ONBOARDING"
        documentId={supplier.id}
        decision={modalState.decision}
        isOpen={modalState.isOpen}
        onClose={() => setModalState((prev) => ({ ...prev, isOpen: false }))}
      />
    </>
  );
};

