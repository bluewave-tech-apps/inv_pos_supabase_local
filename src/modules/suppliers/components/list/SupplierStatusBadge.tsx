/**
 * Supplier Status & Compliance Badge Components
 * Feature: 009-supplier-management (US1: T017)
 * @module modules/suppliers/components/list/SupplierStatusBadge
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { SupplierStatus, ComplianceStatus } from '../../types/supplier.types';

interface SupplierStatusBadgeProps {
  status: SupplierStatus;
  className?: string;
}

export const SupplierStatusBadge: React.FC<SupplierStatusBadgeProps> = ({
  status,
  className,
}) => {
  const { t } = useTranslation('suppliers');

  const getStyles = () => {
    switch (status) {
      case 'DRAFT':
        return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300';
      case 'PENDING_APPROVAL':
        return 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300';
      case 'ACTIVE':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300';
      case 'INACTIVE':
        return 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400';
      case 'SUSPENDED':
        return 'bg-orange-50 text-orange-800 border-orange-300 dark:bg-orange-950/50 dark:text-orange-300';
      case 'BLOCKED':
        return 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border shadow-xs',
        getStyles(),
        className
      )}
    >
      {t(`enums.supplierStatus.${status}`, { defaultValue: status })}
    </span>
  );
};

interface ComplianceStatusBadgeProps {
  status: ComplianceStatus;
  className?: string;
}

export const ComplianceStatusBadge: React.FC<ComplianceStatusBadgeProps> = ({
  status,
  className,
}) => {
  const { t } = useTranslation('suppliers');

  const getStyles = () => {
    switch (status) {
      case 'COMPLIANT':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300';
      case 'PENDING':
        return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300';
      case 'NON_COMPLIANT':
        return 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300';
      case 'EXPIRED_DOCUMENTS':
        return 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border',
        getStyles(),
        className
      )}
    >
      {t(`enums.complianceStatus.${status}`, { defaultValue: status })}
    </span>
  );
};

