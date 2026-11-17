import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import type { CustomerDto } from '../types/customer.types';

interface ApprovalActionBarProps {
  customer: CustomerDto;
  onDecide: (decision: 'APPROVE' | 'REJECT', reason?: string) => void;
  isLoading?: boolean;
}

export function ApprovalActionBar({
  customer,
  onDecide,
  isLoading,
}: ApprovalActionBarProps) {
  const { t } = useTranslation('customers');
  const [reason, setReason] = useState('');

  if (customer.approvalStatus !== 'PENDING') return null;

  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <h4 className="font-semibold text-sm">Customer Approval Required</h4>
        <p className="text-xs text-muted-foreground">
          This customer is currently PENDING approval and cannot participate in new transactions until approved.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional note / rejection reason..."
          className="w-56 h-8 text-xs"
        />
        <PermissionGate permission="customers.approve">
          <Button
            size="sm"
            disabled={isLoading}
            onClick={() => onDecide('APPROVE', reason || undefined)}
            className="gap-1"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t('actions.approve', 'Approve Customer')}
          </Button>
        </PermissionGate>
        <PermissionGate permission="customers.reject">
          <Button
            size="sm"
            variant="destructive"
            disabled={isLoading}
            onClick={() => onDecide('REJECT', reason || 'Rejected by reviewer')}
            className="gap-1"
          >
            <XCircle className="h-3.5 w-3.5" />
            {t('actions.reject', 'Reject Customer')}
          </Button>
        </PermissionGate>
      </div>
    </div>
  );
}
