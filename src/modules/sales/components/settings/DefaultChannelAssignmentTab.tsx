import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Loader2, Save, Shield } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { setCompanyDefaultSalesChannelServerFn } from '../../api/sales-settings.api'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function DefaultChannelAssignmentTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const { t, i18n } = useTranslation('sales')
  const qc = useQueryClient()
  const [companyChannelId, setCompanyChannelId] = useState<string>(
    hub.companyDefaultSalesChannelId ?? 'NONE'
  )

  const saveMutation = useMutation({
    mutationFn: () =>
      setCompanyDefaultSalesChannelServerFn({
        data: { salesChannelId: companyChannelId === 'NONE' ? null : companyChannelId },
      }),
    onSuccess: () => {
      toast.success(t('settings.defaultChannelTab.toastSaved'))
      void qc.invalidateQueries({ queryKey: ['sales-settings-hub'] })
    },
    onError: (err: any) =>
      toast.error(err?.message || t('settings.defaultChannelTab.toastError')),
  })

  const selectedCompanyCh = hub.salesChannels.find((c) => c.id === companyChannelId)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            {t('settings.defaultChannelTab.title')}
          </CardTitle>
          <CardDescription>
            {t('settings.defaultChannelTab.description')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5">
              <Label>{t('settings.defaultChannelTab.companyDefaultLabel')}</Label>
              <Select value={companyChannelId} onValueChange={setCompanyChannelId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">
                    {t('settings.defaultChannelTab.noDefaultOption')}
                  </SelectItem>
                  {hub.salesChannels.map((ch) => (
                    <SelectItem key={ch.id} value={ch.id}>
                      {ch.code} — {ch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="rounded-md border bg-muted/20 p-3 text-xs flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <div>
                <div className="font-semibold">
                  {t('settings.defaultChannelTab.previewHeading')}
                </div>
                <div className="text-muted-foreground">
                  {selectedCompanyCh
                    ? t('settings.defaultChannelTab.previewConfigured', {
                        code: selectedCompanyCh.code,
                        name: selectedCompanyCh.name,
                      })
                    : t('settings.defaultChannelTab.previewNone')}
                </div>
              </div>
            </div>
          </div>

          <PermissionGate permission="sales.settings.default_channel.manage">
            <div className="flex justify-end">
              <Button size="sm" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 me-1.5 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 me-1.5" />
                )}
                {t('settings.defaultChannelTab.saveButton')}
              </Button>
            </div>
          </PermissionGate>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t('settings.defaultChannelTab.rolesHeading')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {hub.roles.map((r) => {
            const ch = hub.salesChannels.find((c) => c.id === r.defaultSalesChannelId)
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{r.name}</span>
                  <span className="ms-2 font-mono text-muted-foreground">({r.key})</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">
                    {t('settings.defaultChannelTab.priorityBadge', {
                      priority: formatLocaleNumber(r.channelPriority, i18n.language),
                    })}
                  </Badge>
                  <Badge variant={ch ? 'default' : 'secondary'}>
                    {ch
                      ? t('settings.defaultChannelTab.defaultCodeBadge', { code: ch.code })
                      : t('settings.defaultChannelTab.inheritsCompany')}
                  </Badge>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
