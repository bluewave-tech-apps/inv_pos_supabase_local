import React from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';

interface CreditExposureBadgeProps {
  totalExposure: string | number;
  creditLimit: string | number;
  isCreditHold?: boolean;
}

export const CreditExposureBadge: React.FC<CreditExposureBadgeProps> = ({
  totalExposure,
  creditLimit,
  isCreditHold = false,
}) => {
  const { t, i18n } = useTranslation('sales');
  const exposure = Number(totalExposure);
  const limit = Number(creditLimit);
  const ratio = limit > 0 ? exposure / limit : exposure > 0 ? 1 : 0;
  const percent = formatLocaleNumber(Math.round(ratio * 100), i18n.language);

  if (isCreditHold) {
    return (
      <Badge variant="destructive" className="font-mono">
        {t('credit.exposureBadge.hold', {
          exposure: formatLocaleCurrency(exposure, 'EGP', i18n.language),
          limit: formatLocaleCurrency(limit, 'EGP', i18n.language),
        })}
      </Badge>
    );
  }

  if (ratio >= 0.9) {
    return (
      <Badge variant="destructive" className="font-mono">
        {t('credit.exposureBadge.usedPercent', { percent })}
      </Badge>
    );
  }

  if (ratio >= 0.7) {
    return (
      <Badge variant="secondary" className="font-mono text-amber-700 bg-amber-100">
        {t('credit.exposureBadge.usedPercent', { percent })}
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="font-mono text-emerald-700">
      {t('credit.exposureBadge.usedPercent', { percent })}
    </Badge>
  );
};
