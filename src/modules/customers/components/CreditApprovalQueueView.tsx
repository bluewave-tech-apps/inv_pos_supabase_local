import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  decideCreditLimitApprovalFn,
  listPendingCreditApprovalsFn,
} from '../api/customer-credit.api';

export function CreditApprovalQueueView() {
  const { t } = useTranslation('customers');
  const queryClient = useQueryClient();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['customer-credit-approvals'],
    queryFn: () => listPendingCreditApprovalsFn(),
  });

  const decideMutation = useMutation({
    mutationFn: ({ customerId, decision }: { customerId: string; decision: 'APPROVE' | 'REJECT' }) =>
      decideCreditLimitApprovalFn({
        data: {
          customerId,
          payload: {
            decision,
            reason: reasons[customerId]?.trim() || undefined,
          },
        },
      }),
    onSuccess: () => {
      setErrorMsg(null);
      queryClient.invalidateQueries({ queryKey: ['customer-credit-approvals'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Approval action failed');
    },
  });

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/customers/credit">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('credit.approvalsTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('credit.approvalsSubtitle')}</p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {errorMsg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t('credit.pendingRequests')} ({items.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.code')}</TableHead>
                <TableHead>{t('fields.displayName')}</TableHead>
                <TableHead>{t('credit.currentLimit')}</TableHead>
                <TableHead>{t('credit.requestedLimit')}</TableHead>
                <TableHead>{t('credit.requestedBy')}</TableHead>
                <TableHead>{t('fields.reason')}</TableHead>
                <TableHead className="text-end">{t('actions.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    {t('common.loading')}
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    {t('credit.noPendingApprovals')}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => (
                  <TableRow key={item.profileId}>
                    <TableCell className="font-mono text-xs">{item.customerCode}</TableCell>
                    <TableCell>
                      <Link
                        to="/customers/$customerId"
                        params={{ customerId: item.customerId }}
                        className="font-medium hover:underline"
                      >
                        {item.customerName}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {item.currentLimit} <Badge variant="outline">{item.currencyCode}</Badge>
                    </TableCell>
                    <TableCell className="font-semibold text-primary">
                      {item.pendingCreditLimit ?? '—'}{' '}
                      <Badge variant="outline">{item.currencyCode}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{item.requestedByName ?? '—'}</TableCell>
                    <TableCell>
                      <Input
                        className="h-8 max-w-[180px]"
                        placeholder={t('fields.reason')}
                        value={reasons[item.customerId] ?? ''}
                        onChange={(e) =>
                          setReasons((prev) => ({
                            ...prev,
                            [item.customerId]: e.target.value,
                          }))
                        }
                      />
                    </TableCell>
                    <TableCell className="text-end">
                      <PermissionGate permission="customers.credit.approve">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="default"
                            disabled={decideMutation.isPending}
                            onClick={() =>
                              decideMutation.mutate({
                                customerId: item.customerId,
                                decision: 'APPROVE',
                              })
                            }
                          >
                            <Check className="me-1 h-3.5 w-3.5" />
                            {t('actions.approve')}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={decideMutation.isPending}
                            onClick={() =>
                              decideMutation.mutate({
                                customerId: item.customerId,
                                decision: 'REJECT',
                              })
                            }
                          >
                            <X className="me-1 h-3.5 w-3.5" />
                            {t('actions.reject')}
                          </Button>
                        </div>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
