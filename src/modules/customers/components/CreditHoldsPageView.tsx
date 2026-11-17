import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  listCustomerCreditHoldsFn,
  releaseCustomerCreditHoldFn,
} from '../api/customer-credit.api';
import { CustomerStatusBadge } from './CustomerStatusBadge';

export function CreditHoldsPageView() {
  const { t } = useTranslation('customers');
  const queryClient = useQueryClient();
  const [releaseTarget, setReleaseTarget] = useState<{ customerId: string; customerName: string } | null>(
    null
  );
  const [reason, setReason] = useState('');

  const { data: holds = [], isLoading } = useQuery({
    queryKey: ['customer-credit-holds'],
    queryFn: () => listCustomerCreditHoldsFn(),
  });

  const releaseMutation = useMutation({
    mutationFn: () => {
      if (!releaseTarget) throw new Error('No target selected');
      return releaseCustomerCreditHoldFn({
        data: { customerId: releaseTarget.customerId, payload: { reason } },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-credit-holds'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setReleaseTarget(null);
      setReason('');
    },
  });

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/customers">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('credit.holdsTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('credit.holdsSubtitle')}</p>
          </div>
        </div>

        <PermissionGate permission="customers.credit.approve">
          <Button variant="outline" size="sm" asChild>
            <Link to="/customers/credit-approvals">{t('nav.creditApprovals')}</Link>
          </Button>
        </PermissionGate>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4 text-destructive" />
            {t('credit.activeHolds')} ({holds.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.code')}</TableHead>
                <TableHead>{t('fields.displayName')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('credit.limit')}</TableHead>
                <TableHead>{t('fields.reason')}</TableHead>
                <TableHead>{t('credit.placedBy')}</TableHead>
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
              ) : holds.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    {t('credit.noActiveHolds')}
                  </TableCell>
                </TableRow>
              ) : (
                holds.map((h) => (
                  <TableRow key={h.profileId}>
                    <TableCell className="font-mono text-xs">{h.customerCode}</TableCell>
                    <TableCell>
                      <Link
                        to="/customers/$customerId"
                        params={{ customerId: h.customerId }}
                        className="font-medium hover:underline"
                      >
                        {h.customerName}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <CustomerStatusBadge status={h.customerStatus as any} />
                    </TableCell>
                    <TableCell>
                      {h.creditLimit} <Badge variant="outline">{h.currencyCode}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{h.creditHoldReason ?? '—'}</TableCell>
                    <TableCell className="text-sm">{h.holdPlacedByName ?? '—'}</TableCell>
                    <TableCell className="text-end">
                      <PermissionGate permission="customers.credit.release">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setReleaseTarget({
                              customerId: h.customerId,
                              customerName: h.customerName,
                            })
                          }
                        >
                          <CheckCircle2 className="me-1.5 h-3.5 w-3.5" />
                          {t('credit.releaseHold')}
                        </Button>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={Boolean(releaseTarget)} onOpenChange={(o) => !o && setReleaseTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('credit.releaseHold')} — {releaseTarget?.customerName}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>{t('fields.reason')} *</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('credit.releaseReasonPlaceholder')}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReleaseTarget(null)}>
              {t('actions.cancel')}
            </Button>
            <Button
              disabled={reason.trim().length < 2 || releaseMutation.isPending}
              onClick={() => releaseMutation.mutate()}
            >
              {t('credit.confirmRelease')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
