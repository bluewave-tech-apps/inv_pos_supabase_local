/**
 * Unified 9-Tab Commercial Sales, Pricing & Channels Settings Hub
 * Feature: 022-sales-pricing-channels (US6: T065)
 */

import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Loader2, Settings2 } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getSalesSettingsHubServerFn } from '@/modules/sales/api/sales-settings.api'
import { GeneralSettingsTab } from '@/modules/sales/components/settings/GeneralSettingsTab'
import { SalesChannelsTab } from '@/modules/sales/components/settings/SalesChannelsTab'
import { DefaultChannelAssignmentTab } from '@/modules/sales/components/settings/DefaultChannelAssignmentTab'
import { PriceOverridePoliciesTab } from '@/modules/sales/components/settings/PriceOverridePoliciesTab'
import { MinimumPricePoliciesTab } from '@/modules/sales/components/settings/MinimumPricePoliciesTab'
import { CustomerPricingSettingsTab } from '@/modules/sales/components/settings/CustomerPricingSettingsTab'
import { PromotionSettingsTab } from '@/modules/sales/components/settings/PromotionSettingsTab'
import { PriceAuditTab } from '@/modules/sales/components/settings/PriceAuditTab'
import { ApprovalRulesTab } from '@/modules/sales/components/settings/ApprovalRulesTab'

export const Route = createFileRoute('/sales/settings')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales:seo.settingsTitle'),
      description: i18n.t('sales:seo.settingsDesc'),
    }),
  }),
  errorComponent: ({ error }) => (
    <div className="p-6 text-sm text-destructive">
      {i18n.t('sales:settings.errorPrefix', { message: (error as Error).message })}
    </div>
  ),
  component: SalesSettingsHubPage,
})

function SalesSettingsHubPage() {
  const { t } = useTranslation('sales')
  const { data: hub, isLoading, error } = useQuery({
    queryKey: ['sales-settings-hub'],
    queryFn: () => getSalesSettingsHubServerFn(),
  })

  return (
    <ScreenGuard screenKey="sales.settings">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Settings2 className="h-6 w-6 text-primary" />
            {t('settings.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('settings.pageSubtitle')}
          </p>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-12">
            <Loader2 className="h-5 w-5 animate-spin" /> {t('settings.loadingHub')}
          </div>
        ) : error || !hub ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {(error as Error)?.message || t('settings.loadError')}
          </div>
        ) : (
          <Tabs defaultValue="general" className="space-y-4">
            <TabsList className="flex flex-wrap h-auto gap-1 justify-start">
              <TabsTrigger value="general">{t('settings.tabTriggers.general')}</TabsTrigger>
              <TabsTrigger value="channels">{t('settings.tabTriggers.channels')}</TabsTrigger>
              <TabsTrigger value="default-channel">{t('settings.tabTriggers.defaultChannel')}</TabsTrigger>
              <TabsTrigger value="override-policies">{t('settings.tabTriggers.overridePolicies')}</TabsTrigger>
              <TabsTrigger value="minimum-prices">{t('settings.tabTriggers.minimumPrices')}</TabsTrigger>
              <TabsTrigger value="customer-pricing">{t('settings.tabTriggers.customerPricing')}</TabsTrigger>
              <TabsTrigger value="promotions">{t('settings.tabTriggers.promotions')}</TabsTrigger>
              <TabsTrigger value="price-audit">{t('settings.tabTriggers.priceAudit')}</TabsTrigger>
              <TabsTrigger value="approval-rules">{t('settings.tabTriggers.approvalRules')}</TabsTrigger>
            </TabsList>

            <TabsContent value="general">
              <GeneralSettingsTab hub={hub} />
            </TabsContent>
            <TabsContent value="channels">
              <SalesChannelsTab hub={hub} />
            </TabsContent>
            <TabsContent value="default-channel">
              <DefaultChannelAssignmentTab hub={hub} />
            </TabsContent>
            <TabsContent value="override-policies">
              <PriceOverridePoliciesTab hub={hub} />
            </TabsContent>
            <TabsContent value="minimum-prices">
              <MinimumPricePoliciesTab hub={hub} />
            </TabsContent>
            <TabsContent value="customer-pricing">
              <CustomerPricingSettingsTab hub={hub} />
            </TabsContent>
            <TabsContent value="promotions">
              <PromotionSettingsTab hub={hub} />
            </TabsContent>
            <TabsContent value="price-audit">
              <PriceAuditTab hub={hub} />
            </TabsContent>
            <TabsContent value="approval-rules">
              <ApprovalRulesTab hub={hub} />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </ScreenGuard>
  )
}
