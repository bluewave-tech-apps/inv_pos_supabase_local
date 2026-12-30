/**
 * User Sales Channel Configuration Card
 * Feature: 022-sales-pricing-channels (US1: T021)
 */

import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, AlertTriangle, Loader2, Store, Save } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  getUserEffectiveChannelPreviewServerFn,
  updateEmployeeSalesChannelsServerFn,
} from '../api/sales-channel-assignments.api'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { translateChannelEnum } from '../utils/sales-channels-i18n'

interface UserSalesChannelConfigCardProps {
  employeeId: string
}

export function UserSalesChannelConfigCard({ employeeId }: UserSalesChannelConfigCardProps) {
  const { t } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['sales-channels', 'user-preview', employeeId],
    queryFn: () => getUserEffectiveChannelPreviewServerFn({ data: { employeeId } }),
  })

  const [defaultChannelId, setDefaultChannelId] = useState<string>('NONE')
  const [allowedChannelIds, setAllowedChannelIds] = useState<string[]>([])

  useEffect(() => {
    if (!data) return
    setDefaultChannelId(data.employeeDefaultChannelId ?? 'NONE')
    setAllowedChannelIds(data.employeeAllowedChannelIds ?? [])
  }, [data])

  const saveMutation = useMutation({
    mutationFn: () =>
      updateEmployeeSalesChannelsServerFn({
        data: {
          employeeId,
          defaultSalesChannelId: defaultChannelId === 'NONE' ? null : defaultChannelId,
          allowedChannelIds,
        },
      }),
    onSuccess: async () => {
      toast.success(t('rbacConfig.user.saveSuccess'))
      await queryClient.invalidateQueries({
        queryKey: ['sales-channels', 'user-preview', employeeId],
      })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t('rbacConfig.user.saveError'))
    },
  })

  const toggleAllowed = (channelId: string, checked: boolean) => {
    setAllowedChannelIds((prev) => {
      if (checked) return Array.from(new Set([...prev, channelId]))
      if (defaultChannelId === channelId) setDefaultChannelId('NONE')
      return prev.filter((id) => id !== channelId)
    })
  }

  return (
    <Card className="border-border bg-card text-foreground">
      <CardHeader className="pb-3 border-b border-border/70">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
              <Store className="h-4 w-4 text-amber-400" />
              {t('rbacConfig.user.title')}
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground mt-0.5">
              {t('rbacConfig.user.description')}
            </CardDescription>
          </div>
          {data?.effective && (
            <Badge
              variant="outline"
              className={
                data.effective.status === 'CONFLICT_REQUIRES_SELECTION'
                  ? 'border-amber-500/40 text-amber-300 bg-amber-500/10'
                  : 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10'
              }
            >
              {t('rbacConfig.user.effectiveBadge', {
                value: data.effective.resolvedChannelName
                  ? `${data.effective.resolvedChannelName} (${translateChannelEnum(t, 'resolutionSources', data.effective.resolutionSource)})`
                  : translateChannelEnum(t, 'resolutionStatuses', data.effective.status),
              })}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-4 space-y-4 text-xs">
        {isLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground py-4">
            <Loader2 className="h-4 w-4 animate-spin text-primary-text" />
            {t('rbacConfig.user.loading')}
          </div>
        ) : !data ? null : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs text-foreground/85">{t('rbacConfig.user.defaultChannelLabel')}</Label>
                <Select value={defaultChannelId} onValueChange={setDefaultChannelId}>
                  <SelectTrigger className="bg-card border-border text-foreground h-9">
                    <SelectValue placeholder={t('rbacConfig.user.defaultChannelPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">{t('rbacConfig.user.inheritOption')}</SelectItem>
                    {data.availableChannels.map((ch) => (
                      <SelectItem key={ch.id} value={ch.id}>
                        {ch.name} ({ch.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-foreground/85">{t('rbacConfig.user.effectivePreviewLabel')}</Label>
                <div className="rounded-lg border border-border bg-card/70 p-2.5 space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                    {data.effective.status === 'CONFLICT_REQUIRES_SELECTION' ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span>
                      {data.effective.resolvedChannelName ?? t('rbacConfig.user.manualSelectionRequired')}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{data.effective.explanation}</p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-foreground/85">
                {t('rbacConfig.user.allowedChannelsLabel')}
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {data.availableChannels.map((ch) => {
                  const checked = allowedChannelIds.includes(ch.id)
                  return (
                    <label
                      key={ch.id}
                      className="flex items-center gap-2 rounded-lg border border-border bg-card/50 px-3 py-2 cursor-pointer hover:border-border-strong"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(val) => toggleAllowed(ch.id, Boolean(val))}
                      />
                      <span className="text-foreground truncate">{ch.name}</span>
                      <span className="ms-auto font-mono text-[10px] text-muted-foreground">
                        {ch.code}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>

            {data.inheritedRoles.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">{t('rbacConfig.user.inheritedRolesLabel')}</Label>
                <div className="flex flex-wrap gap-2">
                  {data.inheritedRoles.map((r) => (
                    <Badge key={r.roleId} variant="secondary" className="text-[11px] font-normal">
                      {t('rbacConfig.user.inheritedRoleItem', {
                        roleName: r.roleName,
                        priority: r.channelPriority,
                        channelName: r.defaultSalesChannelId
                          ? (data.availableChannels.find((c) => c.id === r.defaultSalesChannelId)
                              ?.name ?? r.defaultSalesChannelId)
                          : t('rbacConfig.user.noneValue'),
                      })}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <PermissionGate anyOf={['users.sales_channel.manage', 'sales.channels.assign_users']}>
              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending}
                  className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold gap-1.5"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {t('rbacConfig.user.saveButton')}
                </Button>
              </div>
            </PermissionGate>
          </>
        )}
      </CardContent>
    </Card>
  )
}
