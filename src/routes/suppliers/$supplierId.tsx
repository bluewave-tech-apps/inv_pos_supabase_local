/**
 * Supplier Detail Master-Detail Profile Route Shell
 * Feature: 009-supplier-management (US1: T021)
 * @module routes/suppliers/$supplierId
 */

import React, { useState } from 'react';
import { createFileRoute, Link, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  Truck,
  Users,
  MapPin,
  CreditCard,
  Boxes,
  Tag,
  FileText,
  Award,
  ShoppingBag,
  History,
  AlertCircle,
} from 'lucide-react';
import { getSupplierServerFn } from '@/modules/suppliers/api/suppliers.api';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { SupplierOverviewTab } from '@/modules/suppliers/components/profile/SupplierOverviewTab';
import { SupplierContactsTab } from '@/modules/suppliers/components/profile/SupplierContactsTab';
import { SupplierAddressesTab } from '@/modules/suppliers/components/profile/SupplierAddressesTab';
import { SupplierFinancialsTab } from '@/modules/suppliers/components/profile/SupplierFinancialsTab';
import { SupplierProductsTab } from '@/modules/suppliers/components/profile/SupplierProductsTab';
import { SupplierPricingTab } from '@/modules/suppliers/components/profile/SupplierPricingTab';
import { SupplierDocumentsTab } from '@/modules/suppliers/components/profile/SupplierDocumentsTab';
import { SupplierPurchasingTab } from '@/modules/suppliers/components/profile/SupplierPurchasingTab';
import { SupplierEvaluationTab } from '@/modules/suppliers/components/profile/SupplierEvaluationTab';
import { SupplierAuditTab } from '@/modules/suppliers/components/profile/SupplierAuditTab';
import { SupplierApprovalQueueBanner } from '@/modules/suppliers/components/profile/SupplierApprovalQueueDialog';

export const Route = createFileRoute('/suppliers/$supplierId')({
  component: SupplierDetailPage,
});

type TabType =
  | 'overview'
  | 'contacts'
  | 'addresses'
  | 'financials'
  | 'products'
  | 'pricing'
  | 'documents'
  | 'evaluation'
  | 'purchasing'
  | 'audit';

function SupplierDetailPage() {
  const { supplierId } = useParams({ from: '/suppliers/$supplierId' });
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const { hasPermission, isLoading: isAuthLoading } = useAuthorization();

  const {
    data: supplier,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['supplier-detail', supplierId],
    queryFn: () => getSupplierServerFn({ data: supplierId }),
  });

  if (isLoading) {
    return (
      <div className="p-12 text-center text-muted-foreground text-sm">
        Loading supplier profile...
      </div>
    );
  }

  if (error || !supplier) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="inline-flex p-3 rounded-full bg-rose-50 text-rose-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Supplier Not Found</h2>
        <p className="text-sm text-muted-foreground">
          The requested vendor profile (ID: {supplierId}) does not exist or has been removed.
        </p>
        <Button asChild variant="outline">
          <Link to="/suppliers">Return to Directory</Link>
        </Button>
      </div>
    );
  }

  if (!isAuthLoading && !hasPermission('suppliers.supplier.view') && !hasPermission('suppliers.supplier.manage')) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="inline-flex p-3 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/50">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Access Denied</h2>
        <p className="text-sm text-muted-foreground">
          You do not have the required permission (<code>suppliers.supplier.view</code>) to view this vendor profile.
        </p>
        <Button asChild variant="outline">
          <Link to="/suppliers">Return to Directory</Link>
        </Button>
      </div>
    );
  }

  const allTabs: Array<{ id: TabType; label: string; icon: React.ElementType; count?: number; isVisible: boolean }> = [
    { id: 'overview', label: 'Overview', icon: Truck, isVisible: true },
    { id: 'contacts', label: 'Contacts', icon: Users, count: supplier.contactsCount, isVisible: true },
    { id: 'addresses', label: 'Addresses', icon: MapPin, count: supplier.addressesCount, isVisible: true },
    {
      id: 'financials',
      label: 'Financial & Banking',
      icon: CreditCard,
      count: supplier.bankAccountsCount,
      isVisible: hasPermission('suppliers.financial.manage') || hasPermission('suppliers.bank.view') || hasPermission('suppliers.bank.manage') || hasPermission('suppliers.supplier.manage'),
    },
    { id: 'products', label: 'Products & UOM', icon: Boxes, count: supplier.productsCount, isVisible: true },
    {
      id: 'pricing',
      label: 'Tiered Pricing',
      icon: Tag,
      isVisible: hasPermission('suppliers.price.manage') || hasPermission('suppliers.supplier.manage'),
    },
    {
      id: 'documents',
      label: 'Compliance Docs',
      icon: FileText,
      count: supplier.documentsCount,
      isVisible: hasPermission('suppliers.document.view') || hasPermission('suppliers.document.manage') || hasPermission('suppliers.supplier.manage'),
    },
    {
      id: 'evaluation',
      label: 'Evaluation & Scorecard',
      icon: Award,
      isVisible: hasPermission('suppliers.evaluation.view') || hasPermission('suppliers.evaluation.manage') || hasPermission('suppliers.supplier.manage'),
    },
    { id: 'purchasing', label: 'Purchasing & Orders', icon: ShoppingBag, isVisible: true },
    { id: 'audit', label: 'Audit Trail', icon: History, isVisible: true },
  ];

  const tabs = allTabs.filter((t) => t.isVisible);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Navigation & Supplier Header */}
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2 text-muted-foreground">
          <Link to="/suppliers">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Back to Supplier Directory
          </Link>
        </Button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              <Truck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  {supplier.name}
                </h1>
                <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-muted text-muted-foreground font-semibold">
                  {supplier.code}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {supplier.legalName ? `${supplier.legalName} • ` : ''}
                {supplier.categoryName || 'Unassigned Category'} • Mode: {supplier.paymentMode}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Pending Approval Alert Banner */}
      <SupplierApprovalQueueBanner supplier={supplier} />

      {/* Profile Tab Navigation Bar */}
      <div className="border-b border-border">
        <nav className="flex space-x-1 overflow-x-auto scrollbar-none py-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                      isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab Panels */}
      <div>
        {activeTab === 'overview' && <SupplierOverviewTab supplier={supplier} />}
        {activeTab === 'contacts' && <SupplierContactsTab supplierId={supplierId} />}
        {activeTab === 'addresses' && <SupplierAddressesTab supplierId={supplierId} />}
        {activeTab === 'financials' && <SupplierFinancialsTab supplier={supplier} />}
        {activeTab === 'products' && <SupplierProductsTab supplier={supplier} />}
        {activeTab === 'pricing' && <SupplierPricingTab supplier={supplier} />}
        {activeTab === 'documents' && <SupplierDocumentsTab supplier={supplier} />}
        {activeTab === 'evaluation' && <SupplierEvaluationTab supplier={supplier} />}
        {activeTab === 'purchasing' && <SupplierPurchasingTab supplier={supplier} />}
        {activeTab === 'audit' && <SupplierAuditTab supplier={supplier} />}
      </div>
    </div>
  );
}
