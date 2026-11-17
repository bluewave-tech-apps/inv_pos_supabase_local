import React from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { ShieldAlert, UserCheck } from 'lucide-react';
import type {
  CustomerApprovalStatus,
  CustomerStatus,
  CustomerType,
} from '../types/customer.types';

export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  const { t } = useTranslation('customers');
  const variant =
    status === 'ACTIVE'
      ? 'default'
      : status === 'BLOCKED'
        ? 'destructive'
        : 'secondary';
  return <Badge variant={variant}>{t(`statuses.${status}`, status)}</Badge>;
}

export function CustomerApprovalBadge({
  approvalStatus,
}: {
  approvalStatus: CustomerApprovalStatus;
}) {
  const { t } = useTranslation('customers');
  if (approvalStatus === 'NOT_REQUIRED') return null;

  const variant =
    approvalStatus === 'APPROVED'
      ? 'default'
      : approvalStatus === 'REJECTED'
        ? 'destructive'
        : 'outline';

  return (
    <Badge variant={variant} className="border-amber-500/60">
      {t(`approvalStatuses.${approvalStatus}`, approvalStatus)}
    </Badge>
  );
}

export function CustomerTypeBadge({ customerType }: { customerType: CustomerType }) {
  const { t } = useTranslation('customers');
  return (
    <Badge variant="outline">
      {t(`types.${customerType}`, customerType)}
    </Badge>
  );
}

export function CustomerWalkinBadge() {
  const { t } = useTranslation('customers');
  return (
    <Badge variant="secondary" className="gap-1">
      <UserCheck className="h-3 w-3" />
      {t('fields.walkinBadge', 'Walk-in Default')}
    </Badge>
  );
}

export function CustomerCreditHoldBadge() {
  return (
    <Badge variant="destructive" className="gap-1">
      <ShieldAlert className="h-3 w-3" />
      Credit Hold
    </Badge>
  );
}
