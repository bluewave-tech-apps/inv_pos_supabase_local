import React, { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Ban,
  CheckCircle,
  Pencil,
  Archive,
  Building2,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import {
  changeCustomerStatusFn,
  decideCustomerApprovalFn,
  getCustomerFn,
} from '../api/customers.api';
import { useCustomerUIStore } from '../stores/customer-ui.store';
import type { CustomerStatusAction } from '../types/customer.types';
import { ApprovalActionBar } from './ApprovalActionBar';
import { CreditProfileTab } from './CreditProfileTab';
import { CustomerAddressesTab } from './CustomerAddressesTab';
import { CustomerContactsTab } from './CustomerContactsTab';
import {
  CustomerApprovalBadge,
  CustomerCreditHoldBadge,
  CustomerStatusBadge,
  CustomerTypeBadge,
  CustomerWalkinBadge,
} from './CustomerStatusBadge';
import { NotesDocsTab } from './NotesDocsTab';
import { CustomerPricingTab } from './CustomerPricingTab';
import { StatusChangeDialog } from './StatusChangeDialog';
import { TimelineTab } from './TimelineTab';

export function CustomerDetailsView({ customerId }: { customerId: string }) {
  const { t } = useTranslation('customers');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeDetailTab, setActiveDetailTab } = useCustomerUIStore();
  const [statusAction, setStatusAction] = useState<CustomerStatusAction | null>(null);

  const { data: customer, isLoading, error } = useQuery({
    queryKey: ['customer', customerId],
    queryFn: () => getCustomerFn({ data: { customerId } }),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['customer', customerId] });

  const statusMut = useMutation({
    mutationFn: ({ action, reason }: { action: CustomerStatusAction; reason: string }) =>
      changeCustomerStatusFn({ data: { customerId, payload: { action, reason } } }),
    onSuccess: () => {
      setStatusAction(null);
      refresh();
    },
  });

  const approveMut = useMutation({
    mutationFn: ({ decision, reason }: { decision: 'APPROVE' | 'REJECT'; reason?: string }) =>
      decideCustomerApprovalFn({ data: { customerId, payload: { decision, reason } } }),
    onSuccess: refresh,
  });

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading customer profile...</div>;
  }

  if (error || !customer) {
    return (
      <div className="p-6 space-y-3">
        <p className="text-sm text-destructive">
          {error instanceof Error ? error.message : 'Customer not found.'}
        </p>
        <Button variant="outline" onClick={() => navigate({ to: '/customers' })}>
          <ArrowLeft className="h-4 w-4 me-1 rtl:rotate-180" aria-hidden="true" /> Back to Customers
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" asChild>
              <Link to="/customers" aria-label={t('actions.backToCustomers', 'Back to customers')}>
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </Button>
            {customer.customerType === 'BUSINESS' ? (
              <Building2 className="h-5 w-5 text-primary" aria-hidden="true" />
            ) : (
              <User className="h-5 w-5 text-primary" aria-hidden="true" />
            )}
            <h1 className="text-2xl font-bold">{customer.displayName}</h1>
            <span className="font-mono text-sm text-muted-foreground">
              {customer.customerCode}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 ps-10">
            <CustomerTypeBadge customerType={customer.customerType} />
            <CustomerStatusBadge status={customer.status} />
            <CustomerApprovalBadge approvalStatus={customer.approvalStatus} />
            {customer.isWalkin && <CustomerWalkinBadge />}
            {customer.isCreditHold && <CustomerCreditHoldBadge />}
            {customer.customerGroupName && (
              <Badge variant="secondary">{customer.customerGroupName}</Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!customer.isWalkin && customer.status !== 'MERGED' && (
            <>
              <PermissionGate permission="customers.update">
                <Button variant="outline" size="sm" asChild>
                  <Link to="/customers/$customerId/edit" params={{ customerId: customer.id }}>
                    <Pencil className="h-3.5 w-3.5 me-1" aria-hidden="true" /> {t('actions.edit', 'Edit')}
                  </Link>
                </Button>
              </PermissionGate>
              {customer.status === 'ACTIVE' && (
                <>
                  <PermissionGate permission="customers.deactivate">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setStatusAction('DEACTIVATE')}
                    >
                      {t('actions.deactivate', 'Deactivate')}
                    </Button>
                  </PermissionGate>
                  <PermissionGate permission="customers.block">
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => setStatusAction('BLOCK')}
                    >
                      <Ban className="h-3.5 w-3.5 me-1" aria-hidden="true" /> {t('actions.block', 'Block')}
                    </Button>
                  </PermissionGate>
                </>
              )}
              {customer.status === 'INACTIVE' && (
                <PermissionGate permission="customers.activate">
                  <Button size="sm" onClick={() => setStatusAction('ACTIVATE')}>
                    <CheckCircle className="h-3.5 w-3.5 me-1" aria-hidden="true" /> {t('actions.activate', 'Activate')}
                  </Button>
                </PermissionGate>
              )}
              {customer.status === 'BLOCKED' && (
                <PermissionGate permission="customers.unblock">
                  <Button size="sm" onClick={() => setStatusAction('UNBLOCK')}>
                    <CheckCircle className="h-3.5 w-3.5 me-1" aria-hidden="true" /> {t('actions.unblock', 'Unblock')}
                  </Button>
                </PermissionGate>
              )}
              <PermissionGate permission="customers.archive">
                <Button variant="ghost" size="sm" onClick={() => setStatusAction('ARCHIVE')}>
                  <Archive className="h-3.5 w-3.5 me-1" aria-hidden="true" /> {t('actions.archive', 'Archive')}
                </Button>
              </PermissionGate>
            </>
          )}
        </div>
      </div>

      <ApprovalActionBar
        customer={customer}
        isLoading={approveMut.isPending}
        onDecide={(decision, reason) => approveMut.mutate({ decision, reason })}
      />

      <Tabs value={activeDetailTab} onValueChange={setActiveDetailTab}>
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="overview">{t('tabs.overview', 'Overview')}</TabsTrigger>
          <TabsTrigger value="addresses">{t('tabs.addresses', 'Addresses')}</TabsTrigger>
          <TabsTrigger value="contacts">{t('tabs.contacts', 'Contacts')}</TabsTrigger>
          <TabsTrigger value="credit">{t('tabs.credit', 'Credit & AR')}</TabsTrigger>
          <TabsTrigger value="pricing">{t('tabs.pricing', 'Pricing')}</TabsTrigger>
          <TabsTrigger value="notes">{t('tabs.notesDocs', 'Notes & Documents')}</TabsTrigger>
          <TabsTrigger value="timeline">{t('tabs.timeline', 'Activity Timeline')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle as="h2" className="text-sm">Profile Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Phone:</span>
                  <span>{customer.phone || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Email:</span>
                  <span>{customer.email || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tax / VAT ID:</span>
                  <span>{customer.taxNumber || '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Source:</span>
                  <span>{customer.source}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Store Credit Balance:</span>
                  <span className="font-mono">{customer.availableStoreCredit}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle as="h2" className="text-sm">
                  {customer.customerType === 'BUSINESS' ? 'Business Details' : 'Individual Details'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {customer.customerType === 'BUSINESS' && customer.businessDetails ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Legal Name:</span>
                      <span>{customer.businessDetails.legalName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Trade Name:</span>
                      <span>{customer.businessDetails.tradeName || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">CR Number:</span>
                      <span>{customer.businessDetails.commercialRegistrationNumber || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Business Type:</span>
                      <span>{customer.businessDetails.businessType || '—'}</span>
                    </div>
                  </>
                ) : customer.individualDetails ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">First Name:</span>
                      <span>{customer.individualDetails.firstName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Last Name:</span>
                      <span>{customer.individualDetails.lastName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Date of Birth:</span>
                      <span>{customer.individualDetails.dateOfBirth || '—'}</span>
                    </div>
                  </>
                ) : null}
                {customer.tags.length > 0 && (
                  <div className="pt-2 flex flex-wrap gap-1.5">
                    {customer.tags.map((tg) => (
                      <Badge key={tg.id} variant="outline">
                        {tg.name}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="addresses" className="pt-4">
          <CustomerAddressesTab customerId={customer.id} />
        </TabsContent>

        <TabsContent value="contacts" className="pt-4">
          <CustomerContactsTab customerId={customer.id} />
        </TabsContent>

        <TabsContent value="credit" className="pt-4">
          <PermissionGate permission="customers.credit.view">
            <CreditProfileTab customerId={customer.id} isWalkin={customer.isWalkin} />
          </PermissionGate>
        </TabsContent>

        <TabsContent value="pricing" className="pt-4">
          <PermissionGate
            anyOf={['sales.pricing.customer_specific.view', 'sales.pricing.view']}
          >
            <CustomerPricingTab customerId={customer.id} />
          </PermissionGate>
        </TabsContent>

        <TabsContent value="notes" className="pt-4">
          <NotesDocsTab customerId={customer.id} />
        </TabsContent>

        <TabsContent value="timeline" className="pt-4">
          <TimelineTab customerId={customer.id} />
        </TabsContent>
      </Tabs>

      <StatusChangeDialog
        open={Boolean(statusAction)}
        onOpenChange={(o) => !o && setStatusAction(null)}
        action={statusAction}
        customerName={customer.displayName}
        isSubmitting={statusMut.isPending}
        onConfirm={(action, reason) => statusMut.mutate({ action, reason })}
      />
    </div>
  );
}
