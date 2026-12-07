/**
 * Unified 9-Tab Commercial Sales, Pricing & Channels Settings Hub
 * Feature: 022-sales-pricing-channels (US6: T065)
 */

import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Settings2 } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
      title: 'Sales, Pricing & Channels Settings',
      description:
        'Configure sales channels, default assignments, price override limits, minimum selling price floors, customer pricing, promotions, approvals, and immutable price audit logs.',
    }),
  }),
  errorComponent: ({ error }) => (
    <div className="p-6 text-sm text-destructive">
      Failed to load Sales Settings Hub: {(error as Error).message}
    </div>
  ),
  component: SalesSettingsHubPage,
})

function SalesSettingsHubPage() {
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
            Sales, Pricing &amp; Channels Settings Hub
          </h1>
          <p className="text-sm text-muted-foreground">
            Unified governance across channels, negotiated customer agreements, price override caps,
            minimum floor protection, promotions, approvals, and immutable audit logs.
          </p>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-12">
            <Loader2 className="h-5 w-5 animate-spin" /> Loading Sales Settings Hub...
          </div>
        ) : error || !hub ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {(error as Error)?.message || 'Unable to load settings hub.'}
          </div>
        ) : (
          <Tabs defaultValue="general" className="space-y-4">
            <TabsList className="flex flex-wrap h-auto gap-1 justify-start">
              <TabsTrigger value="general">1. General</TabsTrigger>
              <TabsTrigger value="channels">2. Channels</TabsTrigger>
              <TabsTrigger value="default-channel">3. Default Assignment</TabsTrigger>
              <TabsTrigger value="override-policies">4. Override Limits</TabsTrigger>
              <TabsTrigger value="minimum-prices">5. Minimum Prices</TabsTrigger>
              <TabsTrigger value="customer-pricing">6. Customer Pricing</TabsTrigger>
              <TabsTrigger value="promotions">7. Promotions</TabsTrigger>
              <TabsTrigger value="price-audit">8. Price Audit</TabsTrigger>
              <TabsTrigger value="approval-rules">9. Approval Rules</TabsTrigger>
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
