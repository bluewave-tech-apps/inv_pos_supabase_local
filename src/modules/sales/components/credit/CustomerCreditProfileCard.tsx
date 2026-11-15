import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2, Save, Lock, Unlock } from 'lucide-react';
import type { CreditExposureSummary } from '../../services/sales-credit.service';
import {
  upsertCustomerCreditProfileServerFn,
  placeCreditHoldServerFn,
  releaseCreditHoldServerFn,
} from '../../api/sales-credit.api';
import { CreditExposureBadge } from './CreditExposureBadge';

interface CustomerCreditProfileCardProps {
  profile: CreditExposureSummary;
}

export const CustomerCreditProfileCard: React.FC<CustomerCreditProfileCardProps> = ({
  profile,
}) => {
  const queryClient = useQueryClient();
  const [creditLimit, setCreditLimit] = useState(Number(profile.creditLimit).toFixed(2));
  const [termsDays, setTermsDays] = useState(String(profile.paymentTermsDays));
  const [maxOverdueDays, setMaxOverdueDays] = useState(
    String(profile.maxOverdueDaysAllowed)
  );
  const [holdReason, setHoldReason] = useState('');

  const saveMutation = useMutation({
    mutationFn: () =>
      upsertCustomerCreditProfileServerFn({
        data: {
          customerId: profile.customerId,
          creditLimit: Number(creditLimit || 0).toFixed(4),
          paymentTermsDays: Number(termsDays || 30),
          gracePeriodDays: profile.gracePeriodDays,
          maxOverdueDaysAllowed: Number(maxOverdueDays || 15),
        },
      }),
    onSuccess: () => {
      toast.success(`Credit profile updated for ${profile.customerName}.`);
      queryClient.invalidateQueries({ queryKey: ['sales-credit-dashboard'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update credit profile');
    },
  });

  const holdMutation = useMutation({
    mutationFn: () => {
      if (profile.isCreditHold) {
        return releaseCreditHoldServerFn({
          data: {
            customerId: profile.customerId,
            releaseJustification:
              holdReason.trim().length >= 5
                ? holdReason
                : 'Manual credit clearance approved',
          },
        });
      }
      return placeCreditHoldServerFn({
        data: {
          customerId: profile.customerId,
          holdReason:
            holdReason.trim().length >= 5
              ? holdReason
              : 'Manual finance account freeze',
        },
      });
    },
    onSuccess: () => {
      toast.success(
        profile.isCreditHold
          ? `Credit hold released for ${profile.customerName}.`
          : `Credit hold placed on ${profile.customerName}.`
      );
      setHoldReason('');
      queryClient.invalidateQueries({ queryKey: ['sales-credit-dashboard'] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'Failed to update hold state');
    },
  });

  return (
    <Card>
      <CardHeader className="pb-3 border-b flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="text-base">{profile.customerName}</CardTitle>
          <div className="text-xs font-mono text-muted-foreground">
            {profile.customerCode}
          </div>
        </div>
        <CreditExposureBadge
          totalExposure={profile.totalExposure}
          creditLimit={profile.creditLimit}
          isCreditHold={profile.isCreditHold}
        />
      </CardHeader>
      <CardContent className="p-4 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="rounded bg-muted/40 p-2.5">
            <div className="text-muted-foreground">Open Invoices</div>
            <div className="font-mono font-semibold text-sm mt-0.5">
              ${Number(profile.openInvoicesTotal).toFixed(2)}
            </div>
          </div>
          <div className="rounded bg-muted/40 p-2.5">
            <div className="text-muted-foreground">Committed Unbilled</div>
            <div className="font-mono font-semibold text-sm mt-0.5">
              ${Number(profile.committedOrdersTotal).toFixed(2)}
            </div>
          </div>
          <div className="rounded bg-muted/40 p-2.5">
            <div className="text-muted-foreground">Total Exposure</div>
            <div className="font-mono font-semibold text-sm text-amber-700 mt-0.5">
              ${Number(profile.totalExposure).toFixed(2)}
            </div>
          </div>
          <div className="rounded bg-muted/40 p-2.5">
            <div className="text-muted-foreground">Available Credit</div>
            <div className="font-mono font-semibold text-sm text-emerald-700 mt-0.5">
              ${Number(profile.availableCredit).toFixed(2)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="space-y-1">
            <Label className="text-xs">Credit Limit</Label>
            <Input
              type="number"
              min="0"
              step="100"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              className="h-8 font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Terms (Days)</Label>
            <Input
              type="number"
              min="0"
              value={termsDays}
              onChange={(e) => setTermsDays(e.target.value)}
              className="h-8 font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Max Overdue Days</Label>
            <Input
              type="number"
              min="0"
              value={maxOverdueDays}
              onChange={(e) => setMaxOverdueDays(e.target.value)}
              className="h-8 font-mono"
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5 mr-1" />
            )}
            Save Limit
          </Button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t">
          <Input
            placeholder={
              profile.isCreditHold
                ? 'Release justification...'
                : 'Reason to freeze account...'
            }
            value={holdReason}
            onChange={(e) => setHoldReason(e.target.value)}
            className="h-8 text-xs flex-1"
          />
          <Button
            size="sm"
            variant={profile.isCreditHold ? 'default' : 'destructive'}
            onClick={() => holdMutation.mutate()}
            disabled={holdMutation.isPending}
          >
            {profile.isCreditHold ? (
              <>
                <Unlock className="w-3.5 h-3.5 mr-1" />
                Release Hold
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 mr-1" />
                Place Hold
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
