import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  createPriceOverridePolicyServerFn,
  deactivatePriceOverridePolicyServerFn,
  getEffectiveOverrideLimitPreviewServerFn,
  listPriceOverridePoliciesServerFn,
} from '@/modules/pricing/api/price-override-policy.api'
import { updateSalesSettingsSectionServerFn } from '../../api/sales-settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function PriceOverridePoliciesTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const qc = useQueryClient()
  const [scopeType, setScopeType] = useState<'COMPANY' | 'SALES_CHANNEL' | 'ROLE'>('COMPANY')
  const [salesChannelId, setSalesChannelId] = useState<string>('ALL')
  const [roleId, setRoleId] = useState<string>('')
  const [maxDiscountPercent, setMaxDiscountPercent] = useState('5')
  const [isHardCap, setIsHardCap] = useState(false)
  const [requireReason, setRequireReason] = useState(true)
  const [allowPriceIncrease, setAllowPriceIncrease] = useState(true)

  const { data: policies = [], isLoading } = useQuery({
    queryKey: ['price-override-policies'],
    queryFn: () => listPriceOverridePoliciesServerFn(),
  })

  const { data: preview } = useQuery({
    queryKey: ['effective-override-preview', salesChannelId],
    queryFn: () =>
      getEffectiveOverrideLimitPreviewServerFn({
        data: { salesChannelId: salesChannelId === 'ALL' ? null : salesChannelId },
      }),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      createPriceOverridePolicyServerFn({
        data: {
          scopeType,
          salesChannelId: scopeType === 'SALES_CHANNEL' && salesChannelId !== 'ALL' ? salesChannelId : null,
          roleId: scopeType === 'ROLE' && roleId ? roleId : null,
          maxDiscountPercent,
          isHardCap,
          requireReason,
          allowPriceIncrease,
          allowPriceDecrease: true,
          requireApprovalAboveLimit: true,
          isActive: true,
        },
      }),
    onSuccess: () => {
      toast.success('Override policy created.')
      void qc.invalidateQueries({ queryKey: ['price-override-policies'] })
      void qc.invalidateQueries({ queryKey: ['effective-override-preview'] })
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to create policy'),
  })

  const deactivateMutation = useMutation({
    mutationFn: (policyId: string) => deactivatePriceOverridePolicyServerFn({ data: { policyId } }),
    onSuccess: () => {
      toast.success('Override policy deactivated.')
      void qc.invalidateQueries({ queryKey: ['price-override-policies'] })
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to deactivate policy'),
  })

  const toggleOverrideMutation = useMutation({
    mutationFn: (allowPriceOverride: boolean) =>
      updateSalesSettingsSectionServerFn({
        data: {
          section: 'PRICE_OVERRIDE',
          settings: { allowPriceOverride },
        },
      }),
    onSuccess: () => {
      toast.success('Override global toggle updated.')
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
  })

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Multi-Scope Price Override Limits &amp; Hard Caps
          </CardTitle>
          <CardDescription>
            Control unapproved price override percentages by Company, Channel, Role, User, Product, or Variant.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border bg-muted/20 p-3 text-xs">
            <div>
              <div className="font-semibold">Your Effective Override Limit Preview</div>
              <div className="text-muted-foreground">
                Max Discount: <strong>{preview?.effectiveMaxDiscountPercent ?? '—'}%</strong> •
                Price Increase: <strong>{preview?.allowPriceIncrease ? 'Allowed' : 'Approval Req'}</strong> •
                Reason Required: <strong>{preview?.requireReason ? 'Yes' : 'No'}</strong>
              </div>
            </div>
            <PermissionGate permission="sales.settings.price_override.manage">
              <label className="flex items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={hub.pricingSettings.allowPriceOverride}
                  onCheckedChange={(v) => toggleOverrideMutation.mutate(Boolean(v))}
                />
                <span>Allow Manual Price Overrides</span>
              </label>
            </PermissionGate>
          </div>

          <PermissionGate permission="sales.settings.price_override.manage">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end border rounded-md p-3">
              <div className="space-y-1">
                <Label className="text-xs">Scope</Label>
                <Select value={scopeType} onValueChange={(v: any) => setScopeType(v)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="COMPANY">Company</SelectItem>
                    <SelectItem value="SALES_CHANNEL">Sales Channel</SelectItem>
                    <SelectItem value="ROLE">Role</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {scopeType === 'SALES_CHANNEL' && (
                <div className="space-y-1">
                  <Label className="text-xs">Channel</Label>
                  <Select value={salesChannelId} onValueChange={setSalesChannelId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Select Channel</SelectItem>
                      {hub.salesChannels.map((ch) => (
                        <SelectItem key={ch.id} value={ch.id}>
                          {ch.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {scopeType === 'ROLE' && (
                <div className="space-y-1">
                  <Label className="text-xs">Role</Label>
                  <Select value={roleId} onValueChange={setRoleId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Choose role" />
                    </SelectTrigger>
                    <SelectContent>
                      {hub.roles.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs">Max Unapproved Disc %</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={maxDiscountPercent}
                  onChange={(e) => setMaxDiscountPercent(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="flex flex-col gap-1 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox checked={isHardCap} onCheckedChange={(v) => setIsHardCap(Boolean(v))} />
                  <span>Hard Cap Ceiling</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <Checkbox
                    checked={allowPriceIncrease}
                    onCheckedChange={(v) => setAllowPriceIncrease(Boolean(v))}
                  />
                  <span>Allow Increase</span>
                </label>
              </div>

              <div>
                <Button
                  size="sm"
                  className="h-8 text-xs w-full"
                  disabled={createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                >
                  {createMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5 mr-1" />
                  )}
                  Add Policy
                </Button>
              </div>
            </div>
          </PermissionGate>

          {isLoading ? (
            <div className="text-xs text-muted-foreground py-3">Loading policies...</div>
          ) : (
            <div className="space-y-2">
              {policies.map((pol) => (
                <div
                  key={pol.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{pol.scopeType}</Badge>
                    <span className="font-mono font-bold">Max {pol.maxDiscountPercent}%</span>
                    {pol.isHardCap && <Badge variant="destructive">Hard Cap</Badge>}
                    {pol.requireReason && <Badge variant="secondary">Reason Req</Badge>}
                    {!pol.isActive && <Badge variant="secondary">Inactive</Badge>}
                  </div>
                  <PermissionGate permission="sales.settings.price_override.manage">
                    {pol.isActive && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={deactivateMutation.isPending}
                        onClick={() => deactivateMutation.mutate(pol.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </PermissionGate>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
