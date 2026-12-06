/**
 * Role Sales Channel Configuration Panel
 * Feature: 022-sales-pricing-channels (US1: T022)
 */

import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Save, Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import {
  getRoleSalesChannelsConfigServerFn,
  updateRoleSalesChannelsServerFn,
} from '../api/sales-channel-assignments.api'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'

interface RoleSalesChannelConfigTabProps {
  roleId: string
}

export function RoleSalesChannelConfigTab({ roleId }: RoleSalesChannelConfigTabProps) {
  const { t } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['sales-channels', 'role-config', roleId],
    queryFn: () => getRoleSalesChannelsConfigServerFn({ data: { roleId } }),
  })

  const [defaultChannelId, setDefaultChannelId] = useState<string>('NONE')
  const [channelPriority, setChannelPriority] = useState<string>('0')
  const [allowedChannelIds, setAllowedChannelIds] = useState<string[]>([])

  useEffect(() => {
    if (!data) return
    setDefaultChannelId(data.defaultChannelId ?? 'NONE')
    setChannelPriority(String(data.role.channelPriority ?? 0))
    setAllowedChannelIds(data.allowedChannelIds ?? [])
  }, [data])

  const saveMutation = useMutation({
    mutationFn: () =>
      updateRoleSalesChannelsServerFn({
        data: {
          roleId,
          defaultSalesChannelId: defaultChannelId === 'NONE' ? null : defaultChannelId,
          channelPriority: Number(channelPriority) || 0,
          allowedChannelIds,
        },
      }),
    onSuccess: async () => {
      toast.success(t('rbacConfig.role.saveSuccess'))
      await queryClient.invalidateQueries({
        queryKey: ['sales-channels', 'role-config', roleId],
      })
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : t('rbacConfig.role.saveError'))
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
        <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
          <Store className="h-4 w-4 text-amber-400" />
          {t('rbacConfig.role.title')}
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          {t('rbacConfig.role.description')}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4 space-y-4 text-xs">
        {isLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground py-4">
            <Loader2 className="h-4 w-4 animate-spin text-primary-text" />
            {t('rbacConfig.role.loading')}
          </div>
        ) : !data ? null : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs text-foreground/85">{t('rbacConfig.role.defaultChannelLabel')}</Label>
                <Select value={defaultChannelId} onValueChange={setDefaultChannelId}>
                  <SelectTrigger className="bg-card border-border text-foreground h-9">
                    <SelectValue placeholder={t('rbacConfig.role.defaultChannelPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">{t('rbacConfig.role.noneFallback')}</SelectItem>
                    {data.availableChannels.map((ch) => (
                      <SelectItem key={ch.id} value={ch.id}>
                        {ch.name} ({ch.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-foreground/85">
                  {t('rbacConfig.role.priorityLabel')}
                </Label>
                <Input
                  type="number"
                  value={channelPriority}
                  onChange={(e) => setChannelPriority(e.target.value)}
                  className="bg-card border-border text-foreground h-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-foreground/85">{t('rbacConfig.role.allowedChannelsLabel')}</Label>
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

            <PermissionGate anyOf={['roles.sales_channel.manage', 'sales.channels.assign_roles']}>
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
                  {t('rbacConfig.role.saveButton')}
                </Button>
              </div>
            </PermissionGate>
          </>
        )}
      </CardContent>
    </Card>
  )
}
