import React, { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { listCustomerGroupsFn } from '../api/customer-groups-tags.api';
import { getCustomerSettingsFn, updateCustomerSettingsFn } from '../api/customers.api';
import type { CustomerSettingDto, DuplicateCheckPolicy } from '../types/customer.types';

export function CustomerSettingsView() {
  const { t } = useTranslation('customers');
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['customer-settings'],
    queryFn: () => getCustomerSettingsFn(),
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['customer-groups', 'settings'],
    queryFn: () => listCustomerGroupsFn({ data: { onlyActive: true } }),
  });

  const [form, setForm] = useState<Omit<CustomerSettingDto, 'id' | 'companyId' | 'walkinCustomerId' | 'updatedAt'> | null>(
    null
  );
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm({
        approvalRequired: settings.approvalRequired,
        phoneRequired: settings.phoneRequired,
        emailRequired: settings.emailRequired,
        groupRequired: settings.groupRequired,
        duplicatePhoneCheck: settings.duplicatePhoneCheck,
        duplicateEmailCheck: settings.duplicateEmailCheck,
        duplicateTaxNumberCheck: settings.duplicateTaxNumberCheck,
        allowDuplicateOverride: settings.allowDuplicateOverride,
        autoCodeEnabled: settings.autoCodeEnabled,
        creditEnabled: settings.creditEnabled,
        creditApprovalRequired: settings.creditApprovalRequired,
        addressRequiredForDelivery: settings.addressRequiredForDelivery,
        defaultGroupId: settings.defaultGroupId,
      });
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!form) throw new Error('Settings not loaded');
      return updateCustomerSettingsFn({ data: form });
    },
    onSuccess: () => {
      setSavedBanner(true);
      queryClient.invalidateQueries({ queryKey: ['customer-settings'] });
    },
  });

  if (isLoading || !form) {
    return (
      <div className="p-6 text-sm text-muted-foreground">{t('common.loading')}</div>
    );
  }

  const policies: DuplicateCheckPolicy[] = ['DISABLED', 'WARNING', 'BLOCK'];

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
            <h1 className="text-2xl font-bold tracking-tight">{t('settings.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('settings.subtitle')}</p>
          </div>
        </div>

        <PermissionGate permission="customers.settings.manage">
          <Button
            size="sm"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <Save className="me-1.5 h-4 w-4" />
            {t('actions.saveChanges')}
          </Button>
        </PermissionGate>
      </div>

      {savedBanner && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {t('settings.saved')}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('settings.validationRules')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(
              [
                ['approvalRequired', t('settings.approvalRequired')],
                ['autoCodeEnabled', t('settings.autoCodeEnabled')],
                ['phoneRequired', t('settings.phoneRequired')],
                ['emailRequired', t('settings.emailRequired')],
                ['groupRequired', t('settings.groupRequired')],
                ['addressRequiredForDelivery', t('settings.addressRequiredForDelivery')],
                ['creditEnabled', t('settings.creditEnabled')],
                ['creditApprovalRequired', t('settings.creditApprovalRequired')],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between rounded border p-3">
                <Label>{label}</Label>
                <Switch
                  checked={Boolean(form[key])}
                  onCheckedChange={(v) => setForm((f) => (f ? { ...f, [key]: v } : f))}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('settings.duplicatePolicies')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>{t('settings.duplicatePhoneCheck')}</Label>
              <Select
                value={form.duplicatePhoneCheck}
                onValueChange={(v) =>
                  setForm((f) => (f ? { ...f, duplicatePhoneCheck: v as DuplicateCheckPolicy } : f))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {policies.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t('settings.duplicateEmailCheck')}</Label>
              <Select
                value={form.duplicateEmailCheck}
                onValueChange={(v) =>
                  setForm((f) => (f ? { ...f, duplicateEmailCheck: v as DuplicateCheckPolicy } : f))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {policies.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>{t('settings.duplicateTaxCheck')}</Label>
              <Select
                value={form.duplicateTaxNumberCheck}
                onValueChange={(v) =>
                  setForm((f) =>
                    f ? { ...f, duplicateTaxNumberCheck: v as DuplicateCheckPolicy } : f
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {policies.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between rounded border p-3">
              <Label>{t('settings.allowDuplicateOverride')}</Label>
              <Switch
                checked={form.allowDuplicateOverride}
                onCheckedChange={(v) =>
                  setForm((f) => (f ? { ...f, allowDuplicateOverride: v } : f))
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t('settings.defaultGroup')}</Label>
              <Select
                value={form.defaultGroupId ?? 'NONE'}
                onValueChange={(v) =>
                  setForm((f) => (f ? { ...f, defaultGroupId: v === 'NONE' ? null : v } : f))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">{t('common.none')}</SelectItem>
                  {groups.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name} ({g.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
