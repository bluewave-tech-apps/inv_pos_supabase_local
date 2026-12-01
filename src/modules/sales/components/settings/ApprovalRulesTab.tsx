import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Save, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { updateSalesSettingsSectionServerFn } from '../../api/sales-settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function ApprovalRulesTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const qc = useQueryClient()
  const ps = hub.pricingSettings
  const [requirePriceOverrideReason, setRequirePriceOverrideReason] = useState(
    ps.requirePriceOverrideReason
  )
  const [allowSelfApprovalOverride, setAllowSelfApprovalOverride] = useState(
    ps.allowSelfApprovalOverride
  )
  const [allowSelfApprovalMinPrice, setAllowSelfApprovalMinPrice] = useState(
    ps.allowSelfApprovalMinPrice
  )
  const [priceAuditRetentionDays, setPriceAuditRetentionDays] = useState(
    String(ps.priceAuditRetentionDays)
  )

  const mutation = useMutation({
    mutationFn: () =>
      updateSalesSettingsSectionServerFn({
        data: {
          section: 'APPROVAL_RULES',
          settings: {
            requirePriceOverrideReason,
            allowSelfApprovalOverride,
            allowSelfApprovalMinPrice,
            priceAuditRetentionDays: Number(priceAuditRetentionDays) || 2555,
          },
        },
      }),
    onSuccess: () => {
      toast.success('Approval & dual-control governance saved.')
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to save approval rules'),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Commercial Approval &amp; Dual-Control Governance
        </CardTitle>
        <CardDescription>
          Separation of Duties enforcement, mandatory override justification, and pending queues.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-3 text-xs">
          <Badge variant="outline">
            Pending Sales Order Approvals: {hub.pendingApprovalsCount.salesOrder}
          </Badge>
          <Badge variant="outline">
            Pending POS Action Approvals: {hub.pendingApprovalsCount.posAction}
          </Badge>
        </div>

        <div className="space-y-2.5 text-sm">
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={requirePriceOverrideReason}
              onCheckedChange={(v) => setRequirePriceOverrideReason(Boolean(v))}
            />
            <span>Require override justification reason on all manual price changes</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={allowSelfApprovalOverride}
              onCheckedChange={(v) => setAllowSelfApprovalOverride(Boolean(v))}
            />
            <span>Allow Self-Approval for Price Override Exceptions (Dual-Control OFF if checked)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              checked={allowSelfApprovalMinPrice}
              onCheckedChange={(v) => setAllowSelfApprovalMinPrice(Boolean(v))}
            />
            <span>Allow Self-Approval for Minimum Selling Price Exceptions</span>
          </label>
        </div>

        <div className="max-w-xs space-y-1.5">
          <Label className="text-xs">Price Audit Retention Days</Label>
          <Input
            type="number"
            min="30"
            max="36500"
            value={priceAuditRetentionDays}
            onChange={(e) => setPriceAuditRetentionDays(e.target.value)}
            className="h-8 text-xs font-mono"
          />
        </div>

        <PermissionGate permission="sales.settings.approvals.manage">
          <div className="flex justify-end pt-2 border-t">
            <Button size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Save Approval Rules
            </Button>
          </div>
        </PermissionGate>
      </CardContent>
    </Card>
  )
}
