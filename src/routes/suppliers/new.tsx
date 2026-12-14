/**
 * New Supplier Onboarding Registration Route
 * Feature: 009-supplier-management (US1: T020)
 * @module routes/suppliers/new
 */

import React, { useEffect, useState } from 'react';
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import i18n from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { ArrowLeft, Building2, User, CreditCard, AlertCircle } from 'lucide-react';
import { createSupplierServerFn, listSupplierCategoriesServerFn } from '@/modules/suppliers/api/suppliers.api';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import type { SupplierType, PaymentMode } from '@/modules/suppliers/types/supplier.types';
import type { CreateSupplierRequestInput } from '@/modules/suppliers/schemas/supplier.schema';

export const Route = createFileRoute('/suppliers/new')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('suppliers:seo.newTitle'),
      description: i18n.t('suppliers:seo.newDesc'),
      path: '/suppliers/new',
    }),
  }),
  component: NewSupplierPage,
});

function NewSupplierPage() {
  const { t } = useTranslation('suppliers');
  const navigate = useNavigate();
  const { hasPermission, isLoading: isAuthLoading } = useAuthorization();

  // Deterministic initial SSR state (client generates default code after mount)
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [supplierType, setSupplierType] = useState<SupplierType>('COMPANY');
  const [categoryId, setCategoryId] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [commercialRegister, setCommercialRegister] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CREDIT');
  const [paymentTerms, setPaymentTerms] = useState(() =>
    i18n.t('suppliers:newPage.defaultPaymentTerms')
  );
  const [creditLimit, setCreditLimit] = useState('0.0000');
  const [creditPeriodDays, setCreditPeriodDays] = useState(30);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCode((prev) => prev || `SUP-${Date.now().toString().slice(-6)}`);
  }, []);

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ['supplier-categories'],
    queryFn: () => listSupplierCategoriesServerFn({ data: undefined }),
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateSupplierRequestInput) =>
      createSupplierServerFn({ data: payload }),
    onSuccess: (created) => {
      toast.success(t('dialogs.createTitle'));
      navigate({
        to: '/suppliers/$supplierId',
        params: { supplierId: created.id },
      });
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('newPage.failedError');
      setError(msg);
      toast.error(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!code.trim() || !name.trim()) {
      setError(t('newPage.validationRequired'));
      return;
    }

    createMutation.mutate({
      code: code.trim(),
      name: name.trim(),
      legalName: legalName.trim() || null,
      supplierType,
      categoryId: categoryId || null,
      taxNumber: taxNumber.trim() || null,
      commercialRegister: commercialRegister.trim() || null,
      paymentMode,
      paymentTerms: paymentTerms.trim() || null,
      creditLimit: paymentMode === 'CASH' ? '0.0000' : creditLimit || '0.0000',
      creditPeriodDays: paymentMode === 'CASH' ? 0 : Number(creditPeriodDays) || 0,
      email: email.trim() || null,
      phone: phone.trim() || null,
      website: website.trim() || null,
      notes: notes.trim() || null,
    });
  };

  if (!isAuthLoading && !hasPermission('suppliers.supplier.create')) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="inline-flex p-3 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/50">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">
          {t('newPage.accessDeniedTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('newPage.accessDeniedDesc', { perm: 'suppliers.supplier.create' })}
        </p>
        <Button asChild variant="outline">
          <Link to="/suppliers">{t('newPage.returnToDirectory')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Back button */}
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 -ms-2 text-muted-foreground">
          <Link to="/suppliers">
            <ArrowLeft className="h-4 w-4 me-1.5 rtl:rotate-180" />
            {t('newPage.backToDirectory')}
          </Link>
        </Button>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {t('newPage.heading')}
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {t('newPage.description')}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 text-sm border border-rose-200 dark:border-rose-900"
        >
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="space-y-6">
          {/* Card 1: Identity & Legal Registration */}
          <Card className="shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">{t('newPage.identityCardTitle')}</CardTitle>
              </div>
              <CardDescription className="text-xs">
                {t('newPage.identityCardDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.codeLabel')} <span className="text-destructive">*</span>
                  </label>
                  <Input
                    dir="ltr"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder={t('newPage.codePlaceholder')}
                    className="font-mono text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.entityTypeLabel')} <span className="text-destructive">*</span>
                  </label>
                  <select
                    className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                    value={supplierType}
                    onChange={(e) => setSupplierType(e.target.value as SupplierType)}
                  >
                    <option value="COMPANY">{t('enums.supplierType.COMPANY')}</option>
                    <option value="INDIVIDUAL">{t('enums.supplierType.INDIVIDUAL')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.categoryLabel')}
                  </label>
                  <select
                    className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    <option value="">{t('newPage.unassignedCategory')}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.nameLabel')} <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('newPage.namePlaceholder')}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.legalNameLabel')}
                  </label>
                  <Input
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder={t('newPage.legalNamePlaceholder')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.taxLabel')}
                  </label>
                  <Input
                    dir="ltr"
                    value={taxNumber}
                    onChange={(e) => setTaxNumber(e.target.value)}
                    placeholder={t('newPage.taxPlaceholder')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.crLabel')}
                  </label>
                  <Input
                    dir="ltr"
                    value={commercialRegister}
                    onChange={(e) => setCommercialRegister(e.target.value)}
                    placeholder={t('newPage.crPlaceholder')}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Commercial Terms & Credit Control */}
          <Card className="shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">{t('newPage.financialCardTitle')}</CardTitle>
              </div>
              <CardDescription className="text-xs">
                {t('newPage.financialCardDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.paymentModeLabel')} <span className="text-destructive">*</span>
                  </label>
                  <select
                    className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  >
                    <option value="CREDIT">{t('newPage.creditModeOption')}</option>
                    <option value="CASH">{t('newPage.cashModeOption')}</option>
                    <option value="BOTH">{t('newPage.bothModeOption')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.creditLimitLabel')}
                  </label>
                  <Input
                    dir="ltr"
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={paymentMode === 'CASH'}
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.creditPeriodLabel')}
                  </label>
                  <Input
                    dir="ltr"
                    type="number"
                    min="0"
                    disabled={paymentMode === 'CASH'}
                    value={creditPeriodDays}
                    onChange={(e) => setCreditPeriodDays(parseInt(e.target.value, 10) || 0)}
                    placeholder="30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  {t('newPage.paymentTermsLabel')}
                </label>
                <Input
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder={t('newPage.paymentTermsPlaceholder')}
                />
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Central Contact & Administrative Notes */}
          <Card className="shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">{t('newPage.contactCardTitle')}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.emailLabel')}
                  </label>
                  <Input
                    dir="ltr"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('newPage.emailPlaceholder')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.phoneLabel')}
                  </label>
                  <Input
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t('newPage.phonePlaceholder')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    {t('newPage.websiteLabel')}
                  </label>
                  <Input
                    dir="ltr"
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder={t('newPage.websitePlaceholder')}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  {t('newPage.notesLabel')}
                </label>
                <textarea
                  className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring min-h-[70px]"
                  placeholder={t('newPage.notesPlaceholder')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </CardContent>
            <CardFooter className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" asChild>
                <Link to="/suppliers">{t('common.cancel')}</Link>
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? t('newPage.submitting') : t('newPage.submit')}
              </Button>
            </CardFooter>
          </Card>
        </div>
      </form>
    </div>
  );
}

