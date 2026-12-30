import React from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ExternalLink, Store } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { translateSalesEnum } from '@/modules/sales/utils/sales-i18n'
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function SalesChannelsTab({ hub }: { hub: SalesSettingsHubPayload }) {
  const { t } = useTranslation('sales')

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Store className="h-4 w-4 text-primary" />
            {t('settings.channelsTab.title', { count: hub.salesChannels.length })}
          </CardTitle>
          <CardDescription>
            {t('settings.channelsTab.description')}
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link to="/sales-channels">
            <ExternalLink className="h-3.5 w-3.5 me-1.5" />
            {t('settings.channelsTab.manageButton')}
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        <div className="border rounded-md overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('settings.channelsTab.colCode')}</TableHead>
                <TableHead>{t('settings.channelsTab.colName')}</TableHead>
                <TableHead>{t('settings.channelsTab.colType')}</TableHead>
                <TableHead>{t('settings.channelsTab.colPromoMap')}</TableHead>
                <TableHead>{t('settings.channelsTab.colStatus')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hub.salesChannels.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-xs text-muted-foreground h-20">
                    {t('settings.channelsTab.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                hub.salesChannels.map((ch) => (
                  <TableRow key={ch.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {ch.code}
                      {ch.isCompanyDefault && (
                        <Badge className="ms-2 text-[10px]">
                          {t('settings.channelsTab.companyDefaultBadge')}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{ch.name}</TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline">
                        {translateSalesEnum(t, 'salesChannelCode', ch.channelTypeCode)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono">
                      {ch.promotionChannelMap
                        ? translateSalesEnum(t, 'salesChannelCode', ch.promotionChannelMap)
                        : '—'}
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge variant={ch.status === 'ACTIVE' ? 'default' : 'secondary'}>
                        {translateSalesEnum(t, 'channelStatus', ch.status)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
