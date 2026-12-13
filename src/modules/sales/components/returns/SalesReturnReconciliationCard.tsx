import React from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RotateCcw } from 'lucide-react';
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
import { getInvoiceReturnSummaryServerFn } from '../../api/sales-returns.api';

interface SalesReturnReconciliationCardProps {
  salesInvoiceId: string;
}

export const SalesReturnReconciliationCard: React.FC<
  SalesReturnReconciliationCardProps
> = ({ salesInvoiceId }) => {
  const { t, i18n } = useTranslation('sales');
  const { data, isLoading } = useQuery({
    queryKey: ['invoice-return-summary', salesInvoiceId],
    queryFn: () => getInvoiceReturnSummaryServerFn({ data: { salesInvoiceId } }),
  });

  if (isLoading || !data) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="border-b flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-primary" />
          {t('returns.card.title')}
        </CardTitle>
        <Link to="/returns/new">
          <Button variant="outline" size="sm">
            {t('returns.card.initiateReturn')}
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        {data.returns.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('returns.card.empty')}
          </p>
        ) : (
          <div className="divide-y">
            {data.returns.map((ret) => (
              <div
                key={ret.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div>
                  <span className="font-mono font-semibold">{ret.returnNumber}</span>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {t('returns.card.sellableRestocked', {
                      qty: formatLocaleNumber(ret.sellableQty, i18n.language, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      }),
                    })}{' '}
                    ·{' '}
                    {t('returns.card.quarantinedDamaged', {
                      qty: formatLocaleNumber(ret.quarantinedOrDamagedQty, i18n.language, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      }),
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">
                    {translateSalesEnum(t, 'returnStatus', ret.status)}
                  </Badge>
                  <span className="font-mono font-semibold">
                    {formatLocaleCurrency(ret.totalRefundAmount, 'EGP', i18n.language)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
