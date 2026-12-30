import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatLocaleCurrency, formatLocaleDateTime } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';

interface AllocationRecord {
  id: string;
  paymentTransactionId: string;
  paymentNumber: string;
  paymentMethod: string;
  paymentReference?: string | null;
  allocatedAmount: string;
  allocatedAt: string;
}

interface InvoicePaymentHistoryTableProps {
  allocations: AllocationRecord[];
  title?: string;
}

export const InvoicePaymentHistoryTable: React.FC<InvoicePaymentHistoryTableProps> = ({
  allocations,
  title,
}) => {
  const { t, i18n } = useTranslation('sales');

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="text-base">
          {title ?? t('payments.history.defaultTitle')}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('payments.history.colPaymentNumber')}</TableHead>
              <TableHead>{t('payments.history.colMethod')}</TableHead>
              <TableHead>{t('payments.history.colReference')}</TableHead>
              <TableHead>{t('payments.history.colAllocatedAt')}</TableHead>
              <TableHead className="text-end">{t('payments.history.colAllocatedAmount')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {allocations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                  {t('payments.history.empty')}
                </TableCell>
              </TableRow>
            ) : (
              allocations.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono font-medium">
                    {row.paymentNumber}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {translateSalesEnum(t, 'paymentMethod', row.paymentMethod)}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.paymentReference || '—'}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatLocaleDateTime(row.allocatedAt, i18n.language)}
                  </TableCell>
                  <TableCell className="text-end font-mono font-semibold text-emerald-700">
                    {formatLocaleCurrency(row.allocatedAmount, 'EGP', i18n.language)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};
