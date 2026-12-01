import React, { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Save } from 'lucide-react';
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
import { Switch } from '@/components/ui/switch';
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
  getCustomerGroupFn,
  listGroupCustomersFn,
  listPriceListOptionsFn,
  updateCustomerGroupFn,
} from '../api/customer-groups-tags.api';
import { CustomerStatusBadge } from './CustomerStatusBadge';
import { CustomerPricingTab } from './CustomerPricingTab';

export function GroupDetailsView({ groupId }: { groupId: string }) {
  const { t } = useTranslation('customers');
  const queryClient = useQueryClient();

  const { data: group, isLoading } = useQuery({
    queryKey: ['customer-groups', 'detail', groupId],
    queryFn: () => getCustomerGroupFn({ data: { groupId } }),
  });

  const { data: members } = useQuery({
    queryKey: ['customer-groups', 'members', groupId],
    queryFn: () => listGroupCustomersFn({ data: { groupId, page: 1, pageSize: 50 } }),
  });

  const { data: priceLists = [] } = useQuery({
    queryKey: ['price-lists', 'customer-group-options'],
    queryFn: () => listPriceListOptionsFn(),
  });

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultPriceListId, setDefaultPriceListId] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0.00');
  const [allowCreditSales, setAllowCreditSales] = useState(false);
  const [defaultCreditLimit, setDefaultCreditLimit] = useState('0.0000');
  const [priority, setPriority] = useState('1');
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (group) {
      setName(group.name);
      setDescription(group.description ?? '');
      setDefaultPriceListId(group.defaultPriceListId ?? '');
      setDiscountPercent(group.discountPercent);
      setAllowCreditSales(group.allowCreditSales);
      setDefaultCreditLimit(group.defaultCreditLimit);
      setPriority(String(group.priority));
      setIsActive(group.isActive);
    }
  }, [group]);

  const updateMutation = useMutation({
    mutationFn: () =>
      updateCustomerGroupFn({
        data: {
          groupId,
          payload: {
            name: name.trim(),
            description: description.trim() || null,
            defaultPriceListId: defaultPriceListId || null,
            discountPercent: discountPercent || '0.00',
            allowCreditSales,
            defaultCreditLimit: defaultCreditLimit || '0.0000',
            priority: Number(priority) || 1,
            isActive,
          },
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-groups'] });
    },
  });

  if (isLoading || !group) {
    return (
      <div className="p-6 text-sm text-muted-foreground">{t('common.loading')}</div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/customers/groups">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{group.name}</h1>
              <Badge variant="outline" className="font-mono text-xs">
                {group.code}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">{group.description ?? t('groups.subtitle')}</p>
          </div>
        </div>

        <PermissionGate permission="customers.groups.manage">
          <Button
            size="sm"
            disabled={updateMutation.isPending}
            onClick={() => updateMutation.mutate()}
          >
            <Save className="me-1.5 h-4 w-4" />
            {t('actions.saveChanges')}
          </Button>
        </PermissionGate>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('groups.defaults')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>{t('fields.name')}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t('fields.description')}</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t('groups.defaultPriceList')}</Label>
            <Select
              value={defaultPriceListId || 'NONE'}
              onValueChange={(v) => setDefaultPriceListId(v === 'NONE' ? '' : v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">{t('common.none')}</SelectItem>
                {(priceLists ?? []).map((pl) => (
                  <SelectItem key={pl.id} value={pl.id}>
                    {pl.name} ({pl.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t('groups.discountPercent')}</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t('groups.defaultCreditLimit')}</Label>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={defaultCreditLimit}
              onChange={(e) => setDefaultCreditLimit(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t('groups.priority')}</Label>
            <Input
              type="number"
              min="1"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <Label>{t('groups.allowCreditByDefault')}</Label>
            <Switch checked={allowCreditSales} onCheckedChange={setAllowCreditSales} />
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <Label>{t('common.active')}</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </CardContent>
      </Card>

      <CustomerPricingTab
        customerGroupId={groupId}
        title="Customer Group Specific Pricing Rules"
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t('groups.members')} ({members?.total ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.code')}</TableHead>
                <TableHead>{t('fields.displayName')}</TableHead>
                <TableHead>{t('fields.phone')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(members?.items ?? []).map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono text-xs">{c.customerCode}</TableCell>
                  <TableCell>
                    <Link
                      to="/customers/$customerId"
                      params={{ customerId: c.id }}
                      className="font-medium hover:underline"
                    >
                      {c.displayName}
                    </Link>
                  </TableCell>
                  <TableCell>{c.phone ?? '—'}</TableCell>
                  <TableCell>
                    <CustomerStatusBadge status={c.status} />
                  </TableCell>
                </TableRow>
              ))}
              {(!members || members.items.length === 0) && (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                    {t('groups.noMembers')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
