/**
 * Document Expiration Status Badge
 * Feature: 009-supplier-management (US6: T067)
 * @module modules/suppliers/components/profile/DocumentExpirationBadge
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Clock, CheckCircle2, ShieldAlert } from 'lucide-react';
import { formatLocaleNumber } from '@/lib/i18n/format';

interface DocumentExpirationBadgeProps {
  expirationDate: string | null;
  isExpired: boolean;
  daysUntilExpiration: number | null;
}

export const DocumentExpirationBadge: React.FC<DocumentExpirationBadgeProps> = ({
  expirationDate,
  isExpired,
  daysUntilExpiration,
}) => {
  const { t, i18n } = useTranslation('suppliers');

  if (!expirationDate) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-full">
        <span>{t('documents.expiry.noExpiration')}</span>
      </span>
    );
  }

  if (isExpired || (daysUntilExpiration !== null && daysUntilExpiration <= 0)) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-400 px-2 py-0.5 rounded-full">
        <ShieldAlert className="h-3 w-3 text-rose-600" />
        <span>
          {t('documents.expiry.expiredAgo', {
            days: formatLocaleNumber(Math.abs(daysUntilExpiration || 0), i18n.language),
          })}
        </span>
      </span>
    );
  }

  if (daysUntilExpiration !== null && daysUntilExpiration <= 7) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50/80 dark:bg-rose-950/30 px-2 py-0.5 rounded-full">
        <AlertTriangle className="h-3 w-3" />
        <span>
          {t('documents.expiry.expiresIn', {
            days: formatLocaleNumber(daysUntilExpiration, i18n.language),
          })}
        </span>
      </span>
    );
  }

  if (daysUntilExpiration !== null && daysUntilExpiration <= 30) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400 px-2 py-0.5 rounded-full">
        <Clock className="h-3 w-3" />
        <span>
          {t('documents.expiry.expiresIn', {
            days: formatLocaleNumber(daysUntilExpiration, i18n.language),
          })}
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400 px-2 py-0.5 rounded-full">
      <CheckCircle2 className="h-3 w-3" />
      <span>
        {t('documents.expiry.valid', {
          days: formatLocaleNumber(daysUntilExpiration ?? 0, i18n.language),
        })}
      </span>
    </span>
  );
};

