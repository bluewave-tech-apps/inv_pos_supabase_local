import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Eye, Plus, Trash2 } from 'lucide-react';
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
  createCustomerGroupFn,
  deleteCustomerGroupFn,
  listCustomerGroupsFn,
  listPriceListOptionsFn,
} from '../api/customer-groups-tags.api';

export function GroupsManagementView() {
  const { t } = useTranslation('customers');
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultPriceListId, setDefaultPriceListId] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0.00');
  const [allowCreditSales, setAllowCreditSales] = useState(false);
  const [defaultCreditLimit, setDefaultCreditLimit] = useState('0.0000');
  const [priority, setPriority] = useState('1');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['customer-groups', 'list', search],
    queryFn: () => listCustomerGroupsFn({ data: { search: search || undefined } }),
  });

  const { data: priceLists = [] } = useQuery({
    queryKey: ['price-lists', 'customer-groups-options'],
    queryFn: () => listPriceListOptionsFn(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createCustomerGroupFn({
        data: {
          code: code.trim().toUpperCase(),
          name: name.trim(),
          description: description.trim() || null,
          defaultPriceListId: defaultPriceListId || null,
          discountPercent: discountPercent || '0.00',
          allowCreditSales,
          defaultCreditLimit: defaultCreditLimit || '0.0000',
          priority: Number(priority) || 1,
          isActive: true,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-groups'] });
      setDialogOpen(false);
      setCode('');
      setName('');
      setDescription('');
      setDefaultPriceListId('');
      setDiscountPercent('0.00');
      setAllowCreditSales(false);
      setDefaultCreditLimit('0.0000');
      setPriority('1');
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create group');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (groupId: string) => deleteCustomerGroupFn({ data: { groupId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customer-groups'] });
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
            <h1 className="text-2xl font-bold tracking-tight">{t('groups.title')}</h1>
            <p className="text-sm text-muted-foreground">{t('groups.subtitle')}</p>
          </div>
        </div>

        <PermissionGate permission="customers.groups.manage">
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="me-1.5 h-4 w-4" />
            {t('groups.create')}
          </Button>
        </PermissionGate>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle className="text-base">{t('groups.listTitle')}</CardTitle>
          <Input
            className="max-w-xs"
            placeholder={t('actions.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.code')}</TableHead>
                <TableHead>{t('fields.name')}</TableHead>
                <TableHead>{t('groups.defaultPriceList')}</TableHead>
                <TableHead>{t('groups.defaultCredit')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead className="text-end">{t('actions.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    {t('common.loading')}
                  </TableCell>
                </TableRow>
              ) : groups.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                    {t('groups.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                groups.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-mono text-xs">{g.code}</TableCell>
                    <TableCell>
                      <div className="font-medium">{g.name}</div>
                      {g.description && (
                        <div className="text-xs text-muted-foreground">{g.description}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {g.defaultPriceListName ?? g.defaultPriceListId ?? '—'}
                    </TableCell>
                    <TableCell className="text-sm">
                      {g.allowCreditSales
                        ? `${g.defaultCreditLimit} (${g.discountPercent}% disc.)`
                        : t('common.cashOnly')}
                    </TableCell>
                    <TableCell>
                      <Badge variant={g.isActive ? 'default' : 'secondary'}>
                        {g.isActive ? t('common.active') : t('common.inactive')}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" asChild>
                          <Link to="/customers/groups/$groupId" params={{ groupId: g.id }}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                        <PermissionGate permission="customers.groups.manage">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(g.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </PermissionGate>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('groups.create')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {errorMsg && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {errorMsg}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t('fields.code')} *</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="VIP" />
              </div>
              <div className="space-y-1.5">
                <Label>{t('fields.name')} *</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VIP Wholesale"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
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
                    <SelectValue placeholder={t('common.none')} />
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
            </div>
            <div className="grid grid-cols-2 gap-3">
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
                <Label>{t('groups.priority')}</Label>
                <Input
                  type="number"
                  min="1"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label>{t('groups.allowCreditByDefault')}</Label>
              <Switch checked={allowCreditSales} onCheckedChange={setAllowCreditSales} />
            </div>
            {allowCreditSales && (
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
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t('actions.cancel')}
            </Button>
            <Button
              disabled={!code.trim() || !name.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {t('actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
