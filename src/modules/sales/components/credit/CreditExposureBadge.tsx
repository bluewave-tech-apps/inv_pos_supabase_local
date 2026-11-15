import React from 'react';
import { Badge } from '@/components/ui/badge';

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
  const exposure = Number(totalExposure);
  const limit = Number(creditLimit);
  const ratio = limit > 0 ? exposure / limit : exposure > 0 ? 1 : 0;

  if (isCreditHold) {
    return (
      <Badge variant="destructive" className="font-mono">
        HOLD (${exposure.toFixed(0)} / ${limit.toFixed(0)})
      </Badge>
    );
  }

  if (ratio >= 0.9) {
    return (
      <Badge variant="destructive" className="font-mono">
        {(ratio * 100).toFixed(0)}% Used
      </Badge>
    );
  }

  if (ratio >= 0.7) {
    return (
      <Badge variant="secondary" className="font-mono text-amber-700 bg-amber-100">
        {(ratio * 100).toFixed(0)}% Used
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="font-mono text-emerald-700">
      {(ratio * 100).toFixed(0)}% Used
    </Badge>
  );
};
