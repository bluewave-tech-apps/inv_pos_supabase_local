import React, { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Building2, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { listCustomerGroupsFn, listCustomerTagsFn } from '../api/customer-groups-tags.api';
import type { CustomerDto, CustomerType, DuplicateCheckResult } from '../types/customer.types';
import { DuplicateMatchWarningDialog } from './DuplicateMatchWarningDialog';

const CustomerFormSchema = z.object({
  customerType: z.enum(['INDIVIDUAL', 'BUSINESS']),
  displayName: z.string().trim().min(1, 'Display name is required').max(150),
  customerCode: z.string().trim().max(50).optional().or(z.literal('')),
  customerGroupId: z.string().optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  taxNumber: z.string().trim().max(50).optional().or(z.literal('')),
  source: z.enum(['MANUAL', 'POS', 'ONLINE', 'PHONE', 'IMPORT', 'API']).default('MANUAL'),
  notes: z.string().max(2000).optional().or(z.literal('')),
  firstName: z.string().trim().max(100).optional().or(z.literal('')),
  lastName: z.string().trim().max(100).optional().or(z.literal('')),
  dateOfBirth: z.string().optional().or(z.literal('')),
  nationalId: z.string().trim().max(60).optional().or(z.literal('')),
  legalName: z.string().trim().max(200).optional().or(z.literal('')),
  tradeName: z.string().trim().max(200).optional().or(z.literal('')),
  commercialRegistrationNumber: z.string().trim().max(100).optional().or(z.literal('')),
  businessType: z.string().trim().max(80).optional().or(z.literal('')),
  website: z.string().trim().max(255).optional().or(z.literal('')),
});

type CustomerFormValues = z.infer<typeof CustomerFormSchema>;

interface CustomerFormProps {
  mode: 'create' | 'edit';
  initialCustomer?: CustomerDto;
  onSubmitPayload: (payload: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
  isSubmitting?: boolean;
}

export function CustomerForm({
  mode,
  initialCustomer,
  onSubmitPayload,
  onCancel,
  isSubmitting,
}: CustomerFormProps) {
  const { t } = useTranslation('customers');
  const formId = useId();
  const fieldId = (name: string) => `${formId}-${name}`;
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    initialCustomer?.tags.map((tg) => tg.id) ?? []
  );
  const [duplicateResult, setDuplicateResult] = useState<DuplicateCheckResult | null>(null);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<Record<string, unknown> | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: groups = [] } = useQuery({
    queryKey: ['customer-groups', 'active'],
    queryFn: () => listCustomerGroupsFn({ data: { onlyActive: true } }),
  });

  const { data: tags = [] } = useQuery({
    queryKey: ['customer-tags', 'active'],
    queryFn: () => listCustomerTagsFn({ data: { onlyActive: true } }),
  });

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(CustomerFormSchema),
    defaultValues: {
      customerType: initialCustomer?.customerType ?? 'INDIVIDUAL',
      displayName: initialCustomer?.displayName ?? '',
      customerCode: initialCustomer?.customerCode ?? '',
      customerGroupId: initialCustomer?.customerGroupId ?? '',
      phone: initialCustomer?.phone ?? '',
      email: initialCustomer?.email ?? '',
      taxNumber: initialCustomer?.taxNumber ?? '',
      source: initialCustomer?.source ?? 'MANUAL',
      notes: initialCustomer?.notes ?? '',
      firstName: initialCustomer?.individualDetails?.firstName ?? '',
      lastName: initialCustomer?.individualDetails?.lastName ?? '',
      dateOfBirth: initialCustomer?.individualDetails?.dateOfBirth ?? '',
      nationalId: initialCustomer?.individualDetails?.nationalId ?? '',
      legalName: initialCustomer?.businessDetails?.legalName ?? '',
      tradeName: initialCustomer?.businessDetails?.tradeName ?? '',
      commercialRegistrationNumber:
        initialCustomer?.businessDetails?.commercialRegistrationNumber ?? '',
      businessType: initialCustomer?.businessDetails?.businessType ?? '',
      website: initialCustomer?.businessDetails?.website ?? '',
    },
  });

  const activeType = form.watch('customerType');

  const buildPayload = (vals: CustomerFormValues, overrideReason?: string) => {
    const base: Record<string, unknown> = {
      displayName: vals.displayName,
      customerGroupId: vals.customerGroupId || null,
      phone: vals.phone || null,
      email: vals.email || null,
      taxNumber: vals.taxNumber || null,
      source: vals.source,
      notes: vals.notes || null,
      tagIds: selectedTagIds,
      ...(overrideReason
        ? { duplicateOverride: { confirmed: true, reason: overrideReason } }
        : {}),
    };

    if (mode === 'create') {
      base.customerType = vals.customerType;
      if (vals.customerCode) base.customerCode = vals.customerCode;
    }

    if (vals.customerType === 'INDIVIDUAL') {
      base.individualDetails = {
        firstName: vals.firstName || vals.displayName.split(/\s+/)[0] || vals.displayName,
        lastName:
          vals.lastName || vals.displayName.split(/\s+/).slice(1).join(' ') || '-',
        dateOfBirth: vals.dateOfBirth || null,
        nationalId: vals.nationalId || null,
      };
    } else {
      base.businessDetails = {
        legalName: vals.legalName || vals.displayName,
        tradeName: vals.tradeName || null,
        commercialRegistrationNumber: vals.commercialRegistrationNumber || null,
        businessType: vals.businessType || null,
        website: vals.website || null,
      };
    }

    return base;
  };

  const submitInternal = async (payload: Record<string, unknown>) => {
    setFormError(null);
    try {
      await onSubmitPayload(payload);
    } catch (err: any) {
      if (
        (err?.code === 'DUPLICATE_WARNING' || err?.code === 'DUPLICATE_BLOCKED') &&
        err?.details
      ) {
        setDuplicateResult(err.details);
        setPendingPayload(payload);
        setDuplicateOpen(true);
        return;
      }
      setFormError(err?.message || 'Failed to save customer');
    }
  };

  const handleFormSubmit = form.handleSubmit(async (vals) => {
    if (vals.customerType === 'INDIVIDUAL' && (!vals.firstName || !vals.lastName)) {
      if (!vals.firstName) {
        form.setError('firstName', { message: 'First name is required' });
      }
      if (!vals.lastName) {
        form.setError('lastName', { message: 'Last name is required' });
      }
      if (!vals.firstName || !vals.lastName) return;
    }
    if (vals.customerType === 'BUSINESS' && !vals.legalName) {
      form.setError('legalName', { message: 'Legal name is required' });
      return;
    }
    await submitInternal(buildPayload(vals));
  });

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  return (
    <form onSubmit={handleFormSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle as="h1" className="text-base">
            {mode === 'create' ? t('nav.create', 'New Customer') : t('actions.edit', 'Edit Customer')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs
            value={activeType}
            onValueChange={(v) => {
              if (mode === 'create') {
                form.setValue('customerType', v as CustomerType);
              }
            }}
          >
            <TabsList className="grid w-full max-w-md grid-cols-2">
              <TabsTrigger value="INDIVIDUAL" disabled={mode === 'edit' && activeType !== 'INDIVIDUAL'}>
                <User className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t('types.INDIVIDUAL', 'Individual')}
              </TabsTrigger>
              <TabsTrigger value="BUSINESS" disabled={mode === 'edit' && activeType !== 'BUSINESS'}>
                <Building2 className="h-4 w-4 me-1.5" aria-hidden="true" />
                {t('types.BUSINESS', 'Business')}
              </TabsTrigger>
            </TabsList>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('displayName')}>
                  {t('fields.displayName', 'Display Name')} *
                </Label>
                <Input
                  id={fieldId('displayName')}
                  autoComplete="name"
                  aria-invalid={Boolean(form.formState.errors.displayName)}
                  aria-describedby={
                    form.formState.errors.displayName ? fieldId('displayName-error') : undefined
                  }
                  {...form.register('displayName')}
                  placeholder="Display / Account Name"
                />
                {form.formState.errors.displayName && (
                  <p id={fieldId('displayName-error')} role="alert" className="text-xs text-destructive">
                    {form.formState.errors.displayName.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={fieldId('customerCode')}>
                  {t('fields.customerCode', 'Customer Code')}
                </Label>
                <Input
                  id={fieldId('customerCode')}
                  {...form.register('customerCode')}
                  disabled={mode === 'edit'}
                  placeholder="Auto-generated CUS-*"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={fieldId('customerGroupId')}>
                  {t('fields.group', 'Customer Group')}
                </Label>
                <Select
                  value={form.watch('customerGroupId') || 'NONE'}
                  onValueChange={(v) => form.setValue('customerGroupId', v === 'NONE' ? '' : v)}
                >
                  <SelectTrigger id={fieldId('customerGroupId')}>
                    <SelectValue placeholder="Select group" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No Group</SelectItem>
                    {groups.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name} ({g.discountPercent}%)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <TabsContent value="INDIVIDUAL" className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4">
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('firstName')}>
                  {t('fields.firstName', 'First Name')} *
                </Label>
                <Input
                  id={fieldId('firstName')}
                  autoComplete="given-name"
                  aria-invalid={Boolean(form.formState.errors.firstName)}
                  aria-describedby={
                    form.formState.errors.firstName ? fieldId('firstName-error') : undefined
                  }
                  {...form.register('firstName')}
                  placeholder="First name"
                />
                {form.formState.errors.firstName && (
                  <p id={fieldId('firstName-error')} role="alert" className="text-xs text-destructive">
                    {form.formState.errors.firstName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('lastName')}>
                  {t('fields.lastName', 'Last Name')} *
                </Label>
                <Input
                  id={fieldId('lastName')}
                  autoComplete="family-name"
                  aria-invalid={Boolean(form.formState.errors.lastName)}
                  aria-describedby={
                    form.formState.errors.lastName ? fieldId('lastName-error') : undefined
                  }
                  {...form.register('lastName')}
                  placeholder="Last name"
                />
                {form.formState.errors.lastName && (
                  <p id={fieldId('lastName-error')} role="alert" className="text-xs text-destructive">
                    {form.formState.errors.lastName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('dateOfBirth')}>
                  {t('fields.dateOfBirth', 'Date of Birth')}
                </Label>
                <Input
                  id={fieldId('dateOfBirth')}
                  autoComplete="bday"
                  {...form.register('dateOfBirth')}
                  type="date"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('nationalId')}>
                  {t('fields.nationalId', 'National ID')}
                </Label>
                <Input
                  id={fieldId('nationalId')}
                  {...form.register('nationalId')}
                  placeholder="National / Passport ID"
                />
              </div>
            </TabsContent>

            <TabsContent value="BUSINESS" className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('legalName')}>
                  {t('fields.legalName', 'Legal Name')} *
                </Label>
                <Input
                  id={fieldId('legalName')}
                  autoComplete="organization"
                  aria-invalid={Boolean(form.formState.errors.legalName)}
                  aria-describedby={
                    form.formState.errors.legalName ? fieldId('legalName-error') : undefined
                  }
                  {...form.register('legalName')}
                  placeholder="Registered legal entity name"
                />
                {form.formState.errors.legalName && (
                  <p id={fieldId('legalName-error')} role="alert" className="text-xs text-destructive">
                    {form.formState.errors.legalName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('tradeName')}>
                  {t('fields.tradeName', 'Trade Name')}
                </Label>
                <Input
                  id={fieldId('tradeName')}
                  {...form.register('tradeName')}
                  placeholder="Commercial trade name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('commercialRegistrationNumber')}>
                  {t('fields.commercialRegistrationNumber', 'Commercial Registration No.')}
                </Label>
                <Input
                  id={fieldId('commercialRegistrationNumber')}
                  {...form.register('commercialRegistrationNumber')}
                  placeholder="CR Number"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={fieldId('businessType')}>
                  {t('fields.businessType', 'Business Type')}
                </Label>
                <Input
                  id={fieldId('businessType')}
                  {...form.register('businessType')}
                  placeholder="Retail, Wholesale, B2B..."
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor={fieldId('website')}>{t('fields.website', 'Website')}</Label>
                <Input
                  id={fieldId('website')}
                  type="url"
                  autoComplete="url"
                  {...form.register('website')}
                  placeholder="https://..."
                />
              </div>
            </TabsContent>
          </Tabs>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor={fieldId('phone')}>{t('fields.phone', 'Phone')}</Label>
              <Input
                id={fieldId('phone')}
                type="tel"
                autoComplete="tel"
                {...form.register('phone')}
                placeholder="+20..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={fieldId('email')}>{t('fields.email', 'Email')}</Label>
              <Input
                id={fieldId('email')}
                autoComplete="email"
                aria-invalid={Boolean(form.formState.errors.email)}
                aria-describedby={form.formState.errors.email ? fieldId('email-error') : undefined}
                {...form.register('email')}
                type="email"
                placeholder="customer@example.com"
              />
              {form.formState.errors.email && (
                <p id={fieldId('email-error')} role="alert" className="text-xs text-destructive">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={fieldId('taxNumber')}>
                {t('fields.taxNumber', 'Tax Number / VAT ID')}
              </Label>
              <Input
                id={fieldId('taxNumber')}
                {...form.register('taxNumber')}
                placeholder="Tax / VAT ID"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={fieldId('source')}>
                {t('fields.source', 'Acquisition Source')}
              </Label>
              <Select
                value={form.watch('source')}
                onValueChange={(v) => form.setValue('source', v as any)}
              >
                <SelectTrigger id={fieldId('source')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['MANUAL', 'POS', 'ONLINE', 'PHONE', 'IMPORT', 'API'].map((src) => (
                    <SelectItem key={src} value={src}>
                      {t(`sources.${src}`, src)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {tags.length > 0 && (
            <div className="space-y-1.5 pt-2">
              <span id={fieldId('tags-label')} className="text-sm font-medium leading-none">
                {t('fields.tags', 'Tags')}
              </span>
              <div
                role="group"
                aria-labelledby={fieldId('tags-label')}
                className="flex flex-wrap gap-2"
              >
                {tags.map((tg) => {
                  const selected = selectedTagIds.includes(tg.id);
                  return (
                    <button
                      key={tg.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleTag(tg.id)}
                      className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <Badge variant={selected ? 'default' : 'outline'} className="cursor-pointer">
                        {tg.name}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5 pt-2">
            <Label htmlFor={fieldId('notes')}>{t('fields.notes', 'Notes')}</Label>
            <Textarea
              id={fieldId('notes')}
              {...form.register('notes')}
              rows={2}
              placeholder="Internal notes..."
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={onCancel}>
              {t('actions.cancel', 'Cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting} isLoading={isSubmitting}>
              {mode === 'create'
                ? t('actions.create', 'Create Customer')
                : t('actions.save', 'Save Changes')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <DuplicateMatchWarningDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        duplicateResult={duplicateResult}
        isSubmitting={isSubmitting}
        onOverrideConfirm={async (reason) => {
          if (!pendingPayload) return;
          setDuplicateOpen(false);
          await submitInternal({
            ...pendingPayload,
            duplicateOverride: { confirmed: true, reason },
          });
        }}
      />
    </form>
  );
}
