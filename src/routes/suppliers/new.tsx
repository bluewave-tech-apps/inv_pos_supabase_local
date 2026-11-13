/**
 * New Supplier Onboarding Registration Route
 * Feature: 009-supplier-management (US1: T020)
 * @module routes/suppliers/new
 */

import React, { useState } from 'react';
import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { ArrowLeft, Building2, User, CreditCard, ShieldCheck, AlertCircle } from 'lucide-react';
import { createSupplierServerFn, listSupplierCategoriesServerFn } from '@/modules/suppliers/api/suppliers.api';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import type { SupplierType, PaymentMode } from '@/modules/suppliers/types/supplier.types';

export const Route = createFileRoute('/suppliers/new')({
  component: NewSupplierPage,
});

function NewSupplierPage() {
  const navigate = useNavigate();
  const { hasPermission, isLoading: isAuthLoading } = useAuthorization();

  // Form State
  const [code, setCode] = useState(`SUP-${Date.now().toString().slice(-6)}`);
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [supplierType, setSupplierType] = useState<SupplierType>('COMPANY');
  const [categoryId, setCategoryId] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [commercialRegister, setCommercialRegister] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('CREDIT');
  const [paymentTerms, setPaymentTerms] = useState('Net 30 Days');
  const [creditLimit, setCreditLimit] = useState('0.0000');
  const [creditPeriodDays, setCreditPeriodDays] = useState(30);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ['supplier-categories'],
    queryFn: () => listSupplierCategoriesServerFn({ data: undefined }),
  });

  const createMutation = useMutation({
    mutationFn: (payload: any) => createSupplierServerFn({ data: payload }),
    onSuccess: (created) => {
      navigate({
        to: '/suppliers/$supplierId',
        params: { supplierId: created.id },
      });
    },
    onError: (err: any) => {
      setError(err?.message || 'Failed to register new supplier');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!code.trim() || !name.trim()) {
      setError('Supplier Code and Commercial Name are required.');
      return;
    }

    createMutation.mutate({
      companyId: '1',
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
        <h2 className="text-lg font-semibold text-foreground">Access Denied</h2>
        <p className="text-sm text-muted-foreground">
          You do not have the required permission (<code className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">suppliers.supplier.create</code>) to register new suppliers.
        </p>
        <Button asChild variant="outline">
          <Link to="/suppliers">Return to Supplier Directory</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* Back button */}
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2 text-muted-foreground">
          <Link to="/suppliers">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Supplier Directory
          </Link>
        </Button>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Register New Supplier
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Create a draft vendor profile. Once basic details are registered, add contacts, addresses, and submit for onboarding approval.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 text-rose-800 text-sm border border-rose-200">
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
                <CardTitle className="text-base">Identity & Legal Registration</CardTitle>
              </div>
              <CardDescription className="text-xs">
                Official legal entity designations, machine code, and statutory tax credentials.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Supplier Code <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. SUP-2026-0001"
                    className="font-mono text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Supplier Entity Type <span className="text-destructive">*</span>
                  </label>
                  <select
                    className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                    value={supplierType}
                    onChange={(e) => setSupplierType(e.target.value as SupplierType)}
                  >
                    <option value="COMPANY">Company / Corporation</option>
                    <option value="INDIVIDUAL">Individual / Sole Proprietor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Industry Category
                  </label>
                  <select
                    className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    <option value="">Unassigned Category</option>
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
                    Commercial Trade Name <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Trade name (e.g. Nile Grains Ltd)"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Registered Legal Name
                  </label>
                  <Input
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="Statutory registered name (e.g. Nile Agricultural Trading SAE)"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Tax / VAT Registration Number
                  </label>
                  <Input
                    value={taxNumber}
                    onChange={(e) => setTaxNumber(e.target.value)}
                    placeholder="e.g. EG-100-200-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Commercial Registration / Trade License
                  </label>
                  <Input
                    value={commercialRegister}
                    onChange={(e) => setCommercialRegister(e.target.value)}
                    placeholder="e.g. CR-89472"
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
                <CardTitle className="text-base">Commercial Terms & Credit Governance</CardTitle>
              </div>
              <CardDescription className="text-xs">
                Payment policies, grace periods, and authorized credit exposure limits.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Payment Mode <span className="text-destructive">*</span>
                  </label>
                  <select
                    className="w-full h-9 px-3 rounded-md border border-input bg-transparent text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                  >
                    <option value="CREDIT">Credit Account</option>
                    <option value="CASH">Cash on Delivery / Upfront</option>
                    <option value="BOTH">Cash & Credit</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Approved Credit Limit
                  </label>
                  <Input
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
                    Credit Grace Period (Days)
                  </label>
                  <Input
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
                  Standard Payment Terms Description
                </label>
                <Input
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="e.g. Net 30 Days from Goods Receipt"
                />
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Central Contact & Administrative Notes */}
          <Card className="shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">Central Communications & Notes</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Central Email
                  </label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="orders@supplier.com"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Central Phone
                  </label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+20 2 1234 5678"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Website URL
                  </label>
                  <Input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://www.supplier.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Operational / Administrative Notes
                </label>
                <textarea
                  className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring min-h-[70px]"
                  placeholder="Additional commercial background, special handling requests, or onboarding context..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </CardContent>
            <CardFooter className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" asChild>
                <Link to="/suppliers">Cancel</Link>
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Registering...' : 'Create Draft Supplier'}
              </Button>
            </CardFooter>
          </Card>
        </div>
      </form>
    </div>
  );
}

