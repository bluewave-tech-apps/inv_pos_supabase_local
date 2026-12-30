import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface CreditHoldBannerProps {
  reason?: string | null;
  onOverrideClick?: () => void;
  actionLabel?: string;
}

export const CreditHoldBanner: React.FC<CreditHoldBannerProps> = ({
  reason,
  onOverrideClick,
  actionLabel,
}) => {
  const { t } = useTranslation('sales');

  return (
    <div className="rounded-lg border border-rose-300 bg-rose-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-900">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold text-sm">{t('credit.holdBanner.title')}</div>
          <p className="text-xs text-rose-800 mt-0.5">
            {reason || t('credit.holdBanner.defaultReason')}
          </p>
        </div>
      </div>
      {onOverrideClick && (
        <Button size="sm" variant="destructive" onClick={onOverrideClick}>
          <ShieldCheck className="w-4 h-4 me-1.5" />
          {actionLabel ?? t('credit.holdBanner.defaultActionLabel')}
        </Button>
      )}
    </div>
  );
};
