import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeft, GitMerge } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { listCustomersFn } from '../api/customers.api';
import {
  listCustomerMergeHistoryFn,
  mergeCustomersFn,
} from '../api/customer-advanced.api';

export function CustomerMergeWizard() {
  const { t } = useTranslation('customers');
  const queryClient = useQueryClient();
  const [sourceCustomerId, setSourceCustomerId] = useState('');
  const [masterCustomerId, setMasterCustomerId] = useState('');
  const [reason, setReason] = useState('');
  const [lastResult, setLastResult] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: listData } = useQuery({
    queryKey: ['customers', 'merge-candidates'],
    queryFn: () => listCustomersFn({ data: { page: 1, pageSize: 100 } }),
  });

  const { data: history = [] } = useQuery({
    queryKey: ['customers', 'merge-history'],
    queryFn: () => listCustomerMergeHistoryFn(),
  });

  const mergeMutation = useMutation({
    mutationFn: () =>
      mergeCustomersFn({
        data: {
          sourceCustomerId,
          masterCustomerId,
          reason: reason.trim(),
        },
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setLastResult(
        `Merged customer #${res.sourceCustomerId} into #${res.masterCustomerId}`
      );
      setSourceCustomerId('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Merge failed');
    },
  });

  const candidates = (listData?.items ?? []).filter(
    (c) => !c.isWalkin && c.status !== 'MERGED'
  );

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/customers">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('merge.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('merge.subtitle')}</p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {errorMsg}
        </div>
      )}
      {lastResult && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {lastResult}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <GitMerge className="h-4 w-4" />
            {t('merge.wizardTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t('merge.warning')}</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t('merge.sourceCustomer')} *</Label>
              <Select value={sourceCustomerId} onValueChange={setSourceCustomerId}>
                <SelectTrigger>
                  <SelectValue placeholder={t('merge.selectSource')} />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.customerCode} — {c.displayName} ({c.phone ?? c.email ?? 'no contact'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t('merge.masterCustomer')} *</Label>
              <Select value={masterCustomerId} onValueChange={setMasterCustomerId}>
                <SelectTrigger>
                  <SelectValue placeholder={t('merge.selectMaster')} />
                </SelectTrigger>
                <SelectContent>
                  {candidates
                    .filter((c) => c.id !== sourceCustomerId)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.customerCode} — {c.displayName} ({c.phone ?? c.email ?? 'no contact'})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t('fields.reason')} *</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('merge.reasonPlaceholder')}
            />
          </div>

          <PermissionGate permission="customers.merge">
            <Button
              disabled={
                !sourceCustomerId ||
                !masterCustomerId ||
                sourceCustomerId === masterCustomerId ||
                reason.trim().length < 5 ||
                mergeMutation.isPending
              }
              onClick={() => mergeMutation.mutate()}
            >
              <GitMerge className="me-1.5 h-4 w-4" />
              {t('merge.execute')}
            </Button>
          </PermissionGate>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('merge.historyTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('merge.noHistory')}</p>
          ) : (
            history.map((h: any) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
              >
                <div>
                  <Badge variant="outline" className="me-2 font-mono text-xs">
                    #{h.sourceCustomerId} → #{h.targetCustomerId ?? h.masterCustomerId}
                  </Badge>
                  <span>{h.reason ?? '—'}</span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(h.mergedAt ?? h.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
