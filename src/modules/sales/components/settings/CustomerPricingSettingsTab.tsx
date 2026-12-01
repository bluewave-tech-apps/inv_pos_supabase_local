import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ExternalLink, Loader2, Save, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { updateSalesSettingsSectionServerFn } from '../../api/sales-settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function CustomerPricingSettingsTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const qc = useQueryClient()
  const ps = hub.pricingSettings
  const [customerPricingEnabled, setCustomerPricingEnabled] = useState(ps.customerPricingEnabled)
  const [customerGroupPricingEnabled, setCustomerGroupPricingEnabled] = useState(
    ps.customerGroupPricingEnabled
  )
  const [customerPricingRequiresApproval, setCustomerPricingRequiresApproval] = useState(
    ps.customerPricingRequiresApproval
  )

  const mutation = useMutation({
    mutationFn: () =>
      updateSalesSettingsSectionServerFn({
        data: {
          section: 'CUSTOMER_PRICING',
          settings: {
            customerPricingEnabled,
            customerGroupPricingEnabled,
            customerPricingRequiresApproval,
          },
        },
      }),
    onSuccess: () => {
      toast.success('Customer pricing governance saved.')
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to save settings'),
  })

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Customer &amp; Group Pricing ({hub.customerPricingRulesCount} active rules)
          </CardTitle>
          <CardDescription>
            Negotiated agreements resolve with precedence: Customer+Variant → Customer+Product →
            Group+Variant → Group+Product → Price List.
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link to="/customers">
            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
            Manage Customer Rules
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2.5 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={customerPricingEnabled}
              onCheckedChange={(v) => setCustomerPricingEnabled(Boolean(v))}
            />
            <span>Enable negotiated customer-specific &amp; customer-group pricing rules</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={customerGroupPricingEnabled}
              onCheckedChange={(v) => setCustomerGroupPricingEnabled(Boolean(v))}
            />
            <span>Enable Customer Group default discount fallback</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={customerPricingRequiresApproval}
              onCheckedChange={(v) => setCustomerPricingRequiresApproval(Boolean(v))}
            />
            <span>Require manager approval before activating new customer agreements</span>
          </label>
        </div>

        <PermissionGate permission="sales.settings.customer_pricing.manage">
          <div className="flex justify-end pt-2 border-t">
            <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Save Customer Pricing Settings
            </Button>
          </div>
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
