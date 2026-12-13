import React, { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';
import {
  FileText,
  Search,
  Eye,
  Plus,
  CheckCircle2,
  FilePlus2,
} from 'lucide-react';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { formatLocaleCurrency } from '@/lib/i18n/format';
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n';
import {
  listSalesInvoicesGovServerFn,
  issueInvoiceServerFn,
} from '../../api/sales-invoices.api';
import { InvoiceCreateModal } from './InvoiceCreateModal';

export const InvoicesListView: React.FC = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['sales-invoices', search, status, paymentStatus],
    queryFn: () =>
      listSalesInvoicesGovServerFn({
        data: {
          search: search || undefined,
          status: status || undefined,
          paymentStatus: paymentStatus || undefined,
          page: 1,
          pageSize: 50,
        },
      }),
  });

  const issueMutation = useMutation({
    mutationFn: (invoiceId: string) => issueInvoiceServerFn({ data: { invoiceId } }),
    onSuccess: (res) => {
      toast.success(
        t('sales:invoices.list.toastIssued', { invoiceNumber: res.invoiceNumber })
      );
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t('sales:invoices.list.toastIssueError'));
    },
  });

  const invoices = data?.items || [];

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FileText className="w-6 h-6 text-primary" />
            {t('salesInvoices.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('salesInvoices.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <PermissionGate permission="sales.invoices.create">
            <Button variant="outline" onClick={() => setCreateOpen(true)}>
              <FilePlus2 className="w-4 h-4 me-1.5" />
              {t('salesInvoices.allocateFromOrder')}
            </Button>
          </PermissionGate>
          <PermissionGate anyOf={['sales.orders.create', 'sales.order.create']}>
            <Link to="/sales/orders/create">
              <Button>
                <Plus className="w-4 h-4 me-1.5" />
                {t('salesInvoices.newSalesOrder')}
              </Button>
            </Link>
          </PermissionGate>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t('salesInvoices.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="">{t('salesInvoices.allLifecycleStatuses')}</option>
            <option value="DRAFT">{translateSalesEnum(t, 'invoiceStatus', 'DRAFT')}</option>
            <option value="POSTED">{translateSalesEnum(t, 'invoiceStatus', 'POSTED')}</option>
            <option value="REVERSED">{translateSalesEnum(t, 'invoiceStatus', 'REVERSED')}</option>
            <option value="CANCELLED">{translateSalesEnum(t, 'invoiceStatus', 'CANCELLED')}</option>
          </select>
          <select
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-xs"
          >
            <option value="">{t('salesInvoices.allPaymentStatuses')}</option>
            <option value="PAID">{translateSalesEnum(t, 'paymentStatus', 'PAID')}</option>
            <option value="PARTIALLY_PAID">
              {translateSalesEnum(t, 'paymentStatus', 'PARTIALLY_PAID')}
            </option>
            <option value="UNPAID">{translateSalesEnum(t, 'paymentStatus', 'UNPAID')}</option>
            <option value="REFUNDED">{translateSalesEnum(t, 'paymentStatus', 'REFUNDED')}</option>
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('salesInvoices.colInvoice')}</TableHead>
                <TableHead>{t('salesInvoices.colOrder')}</TableHead>
                <TableHead>{t('salesInvoices.colCustomer')}</TableHead>
                <TableHead>{t('salesInvoices.colStatus')}</TableHead>
                <TableHead>{t('salesInvoices.colPayment')}</TableHead>
                <TableHead className="text-end">{t('salesInvoices.colTotal')}</TableHead>
                <TableHead className="text-end">{t('salesInvoices.colOutstanding')}</TableHead>
                <TableHead className="text-end">{t('salesInvoices.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    {t('salesInvoices.loading')}
                  </TableCell>
                </TableRow>
              ) : invoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    {t('salesInvoices.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                invoices.map((inv: any) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono font-medium">{inv.invoiceNumber}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {inv.salesOrderNumber ||
                        (inv.salesOrderId
                          ? t('sales:common.orderNumberPrefix', { id: inv.salesOrderId })
                          : '—')}
                    </TableCell>
                    <TableCell>{inv.customerName}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          inv.status === 'POSTED'
                            ? 'default'
                            : inv.status === 'DRAFT'
                              ? 'secondary'
                              : 'outline'
                        }
                      >
                        {translateSalesEnum(t, 'invoiceStatus', inv.status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={inv.paymentStatus === 'PAID' ? 'default' : 'outline'}>
                        {translateSalesEnum(t, 'paymentStatus', inv.paymentStatus)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end font-mono font-semibold">
                      {formatLocaleCurrency(inv.grandTotal, 'EGP', i18n.language)}
                    </TableCell>
                    <TableCell className="text-end font-mono text-amber-600 font-medium">
                      {formatLocaleCurrency(inv.outstandingAmount, 'EGP', i18n.language)}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="inline-flex items-center gap-1">
                        {inv.status === 'DRAFT' && (
                          <PermissionGate permission="sales.invoices.issue">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={issueMutation.isPending}
                              onClick={() => issueMutation.mutate(inv.id)}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 me-1" />
                              {t('salesInvoices.issueAction')}
                            </Button>
                          </PermissionGate>
                        )}
                        <Link to="/sales/invoices/$invoiceId" params={{ invoiceId: inv.id }}>
                          <Button variant="ghost" size="sm">
                            <Eye className="w-4 h-4 me-1" />
                            {t('salesInvoices.viewAction')}
                          </Button>
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <InvoiceCreateModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(invoiceId) =>
          navigate({ to: '/sales/invoices/$invoiceId', params: { invoiceId } })
        }
      />
    </div>
  );
};
