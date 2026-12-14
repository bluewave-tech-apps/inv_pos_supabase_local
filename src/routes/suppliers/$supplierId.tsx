/**
 * Supplier Detail Master-Detail Profile Route Shell
 * Feature: 009-supplier-management (US1: T021)
 * @module routes/suppliers/$supplierId
 */

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useParams } from '@tanstack/react-router'
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Boxes,
  CreditCard,
  FileText,
  History,
  MapPin,
  ShoppingBag,
  Tag,
  Truck,
  Users,
} from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { getSupplierServerFn } from '@/modules/suppliers/api/suppliers.api'
import { SupplierAddressesTab } from '@/modules/suppliers/components/profile/SupplierAddressesTab'
import { SupplierApprovalQueueBanner } from '@/modules/suppliers/components/profile/SupplierApprovalQueueDialog'
import { SupplierAuditTab } from '@/modules/suppliers/components/profile/SupplierAuditTab'
import { SupplierContactsTab } from '@/modules/suppliers/components/profile/SupplierContactsTab'
import { SupplierDocumentsTab } from '@/modules/suppliers/components/profile/SupplierDocumentsTab'
import { SupplierEvaluationTab } from '@/modules/suppliers/components/profile/SupplierEvaluationTab'
import { SupplierFinancialsTab } from '@/modules/suppliers/components/profile/SupplierFinancialsTab'
import { SupplierOverviewTab } from '@/modules/suppliers/components/profile/SupplierOverviewTab'
import { SupplierPricingTab } from '@/modules/suppliers/components/profile/SupplierPricingTab'
import { SupplierProductsTab } from '@/modules/suppliers/components/profile/SupplierProductsTab'
import { SupplierPurchasingTab } from '@/modules/suppliers/components/profile/SupplierPurchasingTab'

export const Route = createFileRoute('/suppliers/$supplierId')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('suppliers:seo.detailTitle'),
      description: i18n.t('suppliers:seo.detailDesc'),
    }),
  }),
  component: SupplierDetailPage,
})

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
  | 'audit'

function isForbiddenError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const anyErr = err as { statusCode?: number; code?: string; message?: string }
  if (anyErr.statusCode === 403 || anyErr.code === 'FORBIDDEN') return true
  if (typeof anyErr.message === 'string') {
    const upper = anyErr.message.toUpperCase()
    return (
      upper.includes('FORBIDDEN') || upper.includes('UNAUTHORIZED') || upper.includes('PERMISSION')
    )
  }
  return false
}

function SupplierDetailPage() {
  const { t, i18n: activeI18n } = useTranslation('suppliers')
  const { supplierId } = useParams({ from: '/suppliers/$supplierId' })
  const [activeTab, setActiveTab] = useState<TabType>('overview')
  const { hasPermission, isLoading: isAuthLoading } = useAuthorization()

  const {
    data: supplier,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['supplier-detail', supplierId],
    queryFn: () => getSupplierServerFn({ data: supplierId }),
  })

  if (isLoading || (isAuthLoading && !supplier)) {
    return (
      <div className="p-12 text-center text-muted-foreground text-sm">
        {t('detailPage.loading')}
      </div>
    )
  }

  // Enforce 403 / RBAC check BEFORE 404 Not Found
  if (
    (!isAuthLoading &&
      !hasPermission('suppliers.supplier.view') &&
      !hasPermission('suppliers.supplier.manage')) ||
    isForbiddenError(error)
  ) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="inline-flex p-3 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/50">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">
          {t('detailPage.accessDeniedTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('detailPage.accessDeniedDesc', { perm: 'suppliers.supplier.view' })}
        </p>
        <Button asChild variant="outline">
          <Link to="/suppliers">{t('detailPage.returnToDirectory')}</Link>
        </Button>
      </div>
    )
  }

  if (error || !supplier) {
    return (
      <div className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="inline-flex p-3 rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/50">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">{t('detailPage.notFoundTitle')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('detailPage.notFoundDesc', { id: supplierId })}
        </p>
        <Button asChild variant="outline">
          <Link to="/suppliers">{t('detailPage.returnToDirectory')}</Link>
        </Button>
      </div>
    )
  }

  const allTabs: Array<{
    id: TabType
    label: string
    icon: React.ElementType
    count?: number
    isVisible: boolean
  }> = [
    { id: 'overview', label: t('tabs.overview'), icon: Truck, isVisible: true },
    {
      id: 'contacts',
      label: t('tabs.contacts'),
      icon: Users,
      count: supplier.contactsCount,
      isVisible: true,
    },
    {
      id: 'addresses',
      label: t('tabs.addresses'),
      icon: MapPin,
      count: supplier.addressesCount,
      isVisible: true,
    },
    {
      id: 'financials',
      label: t('tabs.financials'),
      icon: CreditCard,
      count: supplier.bankAccountsCount,
      isVisible:
        hasPermission('suppliers.financial.manage') ||
        hasPermission('suppliers.bank.view') ||
        hasPermission('suppliers.bank.manage') ||
        hasPermission('suppliers.supplier.manage'),
    },
    {
      id: 'products',
      label: t('tabs.products'),
      icon: Boxes,
      count: supplier.productsCount,
      isVisible: true,
    },
    {
      id: 'pricing',
      label: t('tabs.pricing'),
      icon: Tag,
      isVisible:
        hasPermission('suppliers.price.manage') || hasPermission('suppliers.supplier.manage'),
    },
    {
      id: 'documents',
      label: t('tabs.documents'),
      icon: FileText,
      count: supplier.documentsCount,
      isVisible:
        hasPermission('suppliers.document.view') ||
        hasPermission('suppliers.document.manage') ||
        hasPermission('suppliers.document.verify') ||
        hasPermission('suppliers.supplier.manage'),
    },
    {
      id: 'evaluation',
      label: t('tabs.evaluation'),
      icon: Award,
      isVisible:
        hasPermission('suppliers.evaluation.view') ||
        hasPermission('suppliers.evaluation.manage') ||
        hasPermission('suppliers.supplier.manage'),
    },
    { id: 'purchasing', label: t('tabs.purchasing'), icon: ShoppingBag, isVisible: true },
    { id: 'audit', label: t('tabs.audit'), icon: History, isVisible: true },
  ]

  const tabs = allTabs.filter((tabItem) => tabItem.isVisible)

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Navigation & Supplier Header */}
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 -ms-2 text-muted-foreground">
          <Link to="/suppliers">
            <ArrowLeft className="h-4 w-4 me-1.5 rtl:rotate-180" />
            {t('detailPage.backToDirectory')}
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
                {supplier.categoryName || t('detailPage.unassignedCategory')} •{' '}
                {t('detailPage.modePrefix', {
                  mode: t(`enums.paymentMode.${supplier.paymentMode}`),
                })}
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
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                type="button"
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
                    className={`ms-1 px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                      isActive
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {formatLocaleNumber(tab.count, activeI18n.language)}
                  </span>
                )}
              </button>
            )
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
  )
}
