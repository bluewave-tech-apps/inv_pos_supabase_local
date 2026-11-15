import React from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RotateCcw } from 'lucide-react';
import { getInvoiceReturnSummaryServerFn } from '../../api/sales-returns.api';

interface SalesReturnReconciliationCardProps {
  salesInvoiceId: string;
}

export const SalesReturnReconciliationCard: React.FC<
  SalesReturnReconciliationCardProps
> = ({ salesInvoiceId }) => {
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
          Returns & Inspection Reconciliation
        </CardTitle>
        <Link to="/returns/new">
          <Button variant="outline" size="sm">
            Initiate Return
          </Button>
        </Link>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        {data.returns.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No returns recorded against this invoice.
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
                    Sellable Restocked: <span className="font-mono text-emerald-700">{Number(ret.sellableQty).toFixed(2)}</span> · Quarantined / Damaged: <span className="font-mono text-amber-700">{Number(ret.quarantinedOrDamagedQty).toFixed(2)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{ret.status}</Badge>
                  <span className="font-mono font-semibold">
                    ${Number(ret.totalRefundAmount).toFixed(2)}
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
