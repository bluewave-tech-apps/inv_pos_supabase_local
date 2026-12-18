import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, Unlock, Pencil, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  decideCreditLimitApprovalFn,
  getCustomerCreditProfileFn,
  placeCustomerCreditHoldFn,
  releaseCustomerCreditHoldFn,
  updateCustomerCreditProfileFn,
} from '../api/customer-credit.api';
import { CreditLimitEditDialog } from './CreditLimitEditDialog';

export function CreditProfileTab({
  customerId,
  isWalkin,
}: {
  customerId: string;
  isWalkin: boolean;
}) {
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [holdReason, setHoldReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['customer-credit', customerId],
    queryFn: () => getCustomerCreditProfileFn({ data: { customerId } }),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['customer-credit', customerId] });
    queryClient.invalidateQueries({ queryKey: ['customer', customerId] });
  };

  const updateMutation = useMutation({
    mutationFn: (payload: any) =>
      updateCustomerCreditProfileFn({ data: { customerId, payload } }),
    onSuccess: refresh,
  });

  const approveMutation = useMutation({
    mutationFn: (decision: 'APPROVE' | 'REJECT') =>
      decideCreditLimitApprovalFn({
        data: { customerId, payload: { decision, reason: `${decision} via credit tab` } },
      }),
    onSuccess: refresh,
  });

  const holdMutation = useMutation({
    mutationFn: (reason: string) =>
      placeCustomerCreditHoldFn({ data: { customerId, payload: { reason } } }),
    onSuccess: () => {
      setHoldReason('');
      refresh();
    },
  });

  const releaseMutation = useMutation({
    mutationFn: (reason: string) =>
      releaseCustomerCreditHoldFn({ data: { customerId, payload: { reason } } }),
    onSuccess: () => {
      setHoldReason('');
      refresh();
    },
  });

  if (isLoading || !data) {
    return <p className="text-sm text-muted-foreground">Loading live Finance credit exposure...</p>;
  }

  const { exposure, history } = data;

  return (
    <div className="space-y-4">
      {isWalkin && (
        <div className="rounded-md border p-3 text-xs text-muted-foreground bg-muted/40">
          Permanent Walk-in Customer is strictly cash-only and cannot receive credit limits.
        </div>
      )}

      {exposure.approvalStatus === 'PENDING' && exposure.pendingCreditLimit && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm">
              Pending Credit Limit Change: {Number(exposure.pendingCreditLimit).toLocaleString()}{' '}
              {exposure.currencyCode}
            </h4>
            <p className="text-xs text-muted-foreground">
              Maker-checker requires a distinct approver before this limit becomes active.
            </p>
          </div>
          <PermissionGate permission="customers.credit.approve">
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => approveMutation.mutate('APPROVE')}
                disabled={approveMutation.isPending}
              >
                <CheckCircle2 className="h-3.5 w-3.5 me-1" aria-hidden="true" /> Approve
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => approveMutation.mutate('REJECT')}
                disabled={approveMutation.isPending}
              >
                <XCircle className="h-3.5 w-3.5 me-1" aria-hidden="true" /> Reject
              </Button>
            </div>
          </PermissionGate>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Credit Limit</div>
            <div className="text-lg font-bold font-mono">
              {Number(exposure.creditLimit).toLocaleString()} {exposure.currencyCode}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Outstanding AR</div>
            <div className="text-lg font-bold font-mono">
              {Number(exposure.outstandingBalance).toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Committed Orders</div>
            <div className="text-lg font-bold font-mono">
              {Number(exposure.committedOrdersTotal).toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Available Credit</div>
            <div className="text-lg font-bold font-mono text-emerald-600">
              {Number(exposure.availableCredit).toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Overdue Balance</div>
            <div className="text-lg font-bold font-mono text-destructive">
              {Number(exposure.overdueBalance).toLocaleString()} ({exposure.overdueInvoicesCount})
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            Credit Governance & Hold Status
            {exposure.isCreditHold ? (
              <Badge variant="destructive">Credit Hold Active</Badge>
            ) : (
              <Badge variant="secondary">Normal Standing</Badge>
            )}
          </CardTitle>
          {!isWalkin && (
            <PermissionGate permission="customers.credit.update">
              <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5 me-1" aria-hidden="true" /> Edit Credit Profile
              </Button>
            </PermissionGate>
          )}
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground">Credit Sales:</span>{' '}
              <span className="font-medium">{exposure.allowCreditSales ? 'Enabled' : 'Disabled'}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Payment Terms:</span>{' '}
              <span className="font-medium">
                {exposure.paymentTerms || `NET_${exposure.paymentTermsDays}`}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Grace Period:</span>{' '}
              <span className="font-medium">{exposure.gracePeriodDays} days</span>
            </div>
            <div>
              <span className="text-muted-foreground">Max Overdue Allowed:</span>{' '}
              <span className="font-medium">{exposure.maxOverdueDaysAllowed} days</span>
            </div>
          </div>

          {!isWalkin && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
              <Input
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
                placeholder="Reason for placing/releasing credit hold (min 3 chars)..."
                className="max-w-sm h-8 text-xs"
              />
              {!exposure.isCreditHold ? (
                <PermissionGate permission="customers.credit.hold">
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={holdReason.trim().length < 3 || holdMutation.isPending}
                    onClick={() => holdMutation.mutate(holdReason.trim())}
                  >
                    <Lock className="h-3.5 w-3.5 me-1" aria-hidden="true" /> Place Credit Hold
                  </Button>
                </PermissionGate>
              ) : (
                <PermissionGate permission="customers.credit.release">
                  <Button
                    size="sm"
                    disabled={holdReason.trim().length < 3 || releaseMutation.isPending}
                    onClick={() => releaseMutation.mutate(holdReason.trim())}
                  >
                    <Unlock className="h-3.5 w-3.5 me-1" aria-hidden="true" /> Release Credit Hold
                  </Button>
                </PermissionGate>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Credit Limit History</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-xs text-muted-foreground">No credit limit changes recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {history.map((h) => (
                <div key={h.id} className="flex items-center justify-between border-b pb-2">
                  <div>
                    <Badge variant="outline" className="me-2">
                      {h.action}
                    </Badge>
                    <span className="font-mono">
                      {Number(h.previousLimit).toLocaleString()} →{' '}
                      {Number(h.newLimit).toLocaleString()}
                    </span>
                    {h.reason && <span className="text-muted-foreground ms-2">({h.reason})</span>}
                  </div>
                  <div className="text-muted-foreground">
                    {new Date(h.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <CreditLimitEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        exposure={exposure}
        isSubmitting={updateMutation.isPending}
        onSave={async (input) => {
          await updateMutation.mutateAsync(input);
        }}
      />
    </div>
  );
}
