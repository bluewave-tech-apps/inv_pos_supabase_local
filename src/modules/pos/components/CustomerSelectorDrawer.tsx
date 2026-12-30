import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Users,
  UserPlus,
  Search,
  CheckCircle2,
  Coins,
  Percent,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { createCustomerServerFn, listCustomersServerFn } from '../api/pos-checkout.api';
import { usePOSCartStore } from '../stores/pos-cart.store';

type QuickCreateForm = {
  code?: string;
  name: string;
  phone?: string;
  email?: string;
};

export interface CustomerSelectorDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CustomerSelectorDrawer({ open, onOpenChange }: CustomerSelectorDrawerProps) {
  const { t } = useTranslation('pos');
  const [search, setSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const queryClient = useQueryClient();

  const { customerId, setCustomer } = usePOSCartStore();

  const quickCreateSchema = useMemo(
    () =>
      z.object({
        code: z.string().trim().max(50).optional().or(z.literal('')),
        name: z.string().trim().min(2, t('registerOps.customerSelector.nameRequired')).max(200),
        phone: z.string().trim().optional(),
        email: z.string().email(t('registerOps.customerSelector.invalidEmail')).optional().or(z.literal('')),
      }),
    [t]
  );

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ['pos-customers-search', search],
    enabled: open,
    queryFn: () =>
      listCustomersServerFn({
        data: { search: search.trim() || undefined, onlyActive: true, limit: 30 },
      }),
  });

  const form = useForm<QuickCreateForm>({
    resolver: zodResolver(quickCreateSchema),
    defaultValues: { code: '', name: '', phone: '', email: '' },
  });

  const createMutation = useMutation({
    mutationFn: (values: QuickCreateForm) =>
      createCustomerServerFn({
        data: {
          code: values.code?.trim() || `CUS-${Date.now().toString().slice(-6)}`,
          name: values.name,
          phone: values.phone || null,
          email: values.email || null,
          creditLimit: '0.0000',
          paymentTermsDays: 0,
        },
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['pos-customers-search'] });
      setCustomer({
        customerId: created.id,
        customerName: created.name,
        discountPercent: created.discountPercent,
        availableStoreCredit: created.availableCreditBalance,
        applyGroupDiscountToCart: true,
      });
      form.reset();
      setShowCreateForm(false);
      onOpenChange(false);
    },
  });

  const walkinCustomer = customers.find((c) => c.isWalkin);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[85dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              {t('registerOps.customerSelector.title')}
            </span>
            <PermissionGate anyOf={['pos.customer.quick_create', 'customers.pos.quick_create']}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCreateForm((v) => !v)}
              >
                <UserPlus className="h-3.5 w-3.5 me-1" />
                {showCreateForm
                  ? t('registerOps.customerSelector.browseList')
                  : t('registerOps.customerSelector.quickCreate')}
              </Button>
            </PermissionGate>
          </DialogTitle>
          <DialogDescription>
            {t('registerOps.customerSelector.description')}
          </DialogDescription>
        </DialogHeader>

        {showCreateForm ? (
          <form
            onSubmit={form.handleSubmit((vals) => createMutation.mutate(vals))}
            className="space-y-3 pt-2"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>{t('registerOps.customerSelector.codeLabel')}</Label>
                <Input
                  {...form.register('code')}
                  placeholder={t('registerOps.customerSelector.codePlaceholder')}
                />
                {form.formState.errors.code && (
                  <p className="text-xs text-destructive">{form.formState.errors.code.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label>{t('registerOps.customerSelector.fullNameLabel')}</Label>
                <Input
                  {...form.register('name')}
                  placeholder={t('registerOps.customerSelector.fullNamePlaceholder')}
                />
                {form.formState.errors.name && (
                  <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>{t('registerOps.customerSelector.phoneLabel')}</Label>
                <Input {...form.register('phone')} placeholder="+20..." />
              </div>
              <div className="space-y-1">
                <Label>{t('registerOps.customerSelector.emailLabel')}</Label>
                <Input
                  {...form.register('email')}
                  type="email"
                  placeholder={t('registerOps.customerSelector.emailPlaceholder')}
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>
            </div>
            {createMutation.error && (
              <p className="text-xs text-destructive">
                {createMutation.error instanceof Error
                  ? createMutation.error.message
                  : t('registerOps.customerSelector.createFailed')}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowCreateForm(false)}>
                {t('registerOps.customerSelector.cancel')}
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending
                  ? t('registerOps.customerSelector.saving')
                  : t('registerOps.customerSelector.saveAndSelect')}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-3 flex-1 overflow-hidden flex flex-col">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('registerOps.customerSelector.searchPlaceholder')}
                  className="ps-9"
                />
              </div>
              {walkinCustomer && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setCustomer({
                      customerId: walkinCustomer.id,
                      customerName: walkinCustomer.name,
                      discountPercent: walkinCustomer.discountPercent,
                      availableStoreCredit: walkinCustomer.availableCreditBalance,
                      applyGroupDiscountToCart: true,
                    });
                    onOpenChange(false);
                  }}
                >
                  <UserCheck className="h-3.5 w-3.5 me-1" />
                  {t('registerOps.customerSelector.walkin')}
                </Button>
              )}
              {customerId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCustomer({
                      customerId: null,
                      customerName: null,
                      discountPercent: '0.00',
                      availableStoreCredit: '0.0000',
                    });
                    onOpenChange(false);
                  }}
                >
                  {t('registerOps.customerSelector.clear')}
                </Button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pe-1 max-h-[340px]">
              {isLoading ? (
                <p className="text-xs text-muted-foreground p-4 text-center">
                  {t('registerOps.customerSelector.loading')}
                </p>
              ) : customers.length === 0 ? (
                <p className="text-xs text-muted-foreground p-4 text-center">
                  {t('registerOps.customerSelector.empty')}
                </p>
              ) : (
                customers.map((c) => {
                  const isSelected = customerId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCustomer({
                          customerId: c.id,
                          customerName: c.name,
                          discountPercent: c.discountPercent,
                          availableStoreCredit: c.availableCreditBalance,
                          applyGroupDiscountToCart: true,
                        });
                        onOpenChange(false);
                      }}
                      className={`w-full text-start rounded-md border p-3 transition-colors hover:bg-accent/50 flex items-center justify-between gap-2 ${
                        isSelected ? 'border-primary bg-primary/5' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm">{c.name}</span>
                          {c.isWalkin && (
                            <Badge variant="secondary" className="text-[10px]">
                              {t('registerOps.customerSelector.walkin')}
                            </Badge>
                          )}
                          {c.isCreditHold && (
                            <Badge variant="destructive" className="text-[10px] gap-1">
                              <ShieldAlert className="h-2.5 w-2.5" />
                              {t('registerOps.customerSelector.creditHoldBadge')}
                            </Badge>
                          )}
                          {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
                        </div>
                        <p className="text-xs font-mono text-muted-foreground">
                          {c.code} {c.phone ? `· ${c.phone}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {Number(c.discountPercent) > 0 && (
                          <Badge variant="secondary" className="text-[11px] gap-1">
                            <Percent className="h-3 w-3" />
                            {Number(c.discountPercent).toFixed(0)}%
                          </Badge>
                        )}
                        {Number(c.availableCreditBalance) > 0 && (
                          <Badge variant="outline" className="text-[11px] gap-1">
                            <Coins className="h-3 w-3" />
                            ${Number(c.availableCreditBalance).toFixed(2)}
                          </Badge>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
