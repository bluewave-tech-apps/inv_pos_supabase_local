import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { formatLocaleCurrency, formatLocaleDate } from '@/lib/i18n/format'
import { listChannelOrdersServerFn } from '../../api/sales-channels-orders.api'
import { translateChannelEnum } from '../../utils/sales-channels-i18n'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ShoppingBag, Clock, PackageCheck, AlertCircle } from 'lucide-react'

interface ChannelOrdersTabProps {
  channelId: string
}

export function ChannelOrdersTab({ channelId }: ChannelOrdersTabProps) {
  const { t, i18n } = useTranslation('sales-channels')

  const { data, isLoading, error } = useQuery({
    queryKey: ['sales-channels', channelId, 'orders'],
    queryFn: () => listChannelOrdersServerFn({ data: { channelId, limit: 50 } }),
  })

  if (isLoading) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        {t('core.orders.loading')}
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-8 text-center text-destructive flex items-center justify-center gap-2">
        <AlertCircle className="w-5 h-5" />
        {t('core.orders.loadError', { message: (error as Error).message })}
      </div>
    )
  }

  const orders = data?.orders ?? []

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <ShoppingBag className="w-5 h-5" />
              {t('core.orders.title', { count: data?.total ?? 0 })}
            </CardTitle>
            <CardDescription>
              {t('core.orders.subtitle')}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {orders.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            {t('core.orders.empty')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="py-3 px-4 text-start font-medium">{t('core.orders.columns.orderNumber')}</th>
                  <th className="py-3 px-4 text-start font-medium">{t('core.orders.columns.customer')}</th>
                  <th className="py-3 px-4 text-start font-medium">{t('core.orders.columns.date')}</th>
                  <th className="py-3 px-4 text-start font-medium">{t('fields.status')}</th>
                  <th className="py-3 px-4 text-start font-medium">{t('core.orders.columns.shipmentTrigger')}</th>
                  <th className="py-3 px-4 text-start font-medium">{t('core.orders.columns.reservationExpiry')}</th>
                  <th className="py-3 px-4 text-end font-medium">{t('core.orders.columns.total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-muted/20 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium">{o.orderNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{o.customerName}</div>
                      {o.customerCode && (
                        <div className="text-xs text-muted-foreground font-mono">
                          {o.customerCode}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">
                      {formatLocaleDate(o.orderDate, i18n.language)}
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={
                          o.status === 'CONFIRMED' || o.status === 'FULFILLED'
                            ? 'default'
                            : o.status === 'DRAFT'
                            ? 'secondary'
                            : 'outline'
                        }
                      >
                        {translateChannelEnum(t, 'orderStatuses', o.status)}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                        <PackageCheck className="w-3.5 h-3.5" />
                        {t(`shipmentTriggerStages.${o.shipmentTriggerStage}`, {
                          defaultValue: o.shipmentTriggerStage,
                        })}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Clock className="w-3.5 h-3.5" />
                        {t('core.orders.minutes', { count: o.reservationExpiryMinutes })}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-end font-mono font-medium">
                      {formatLocaleCurrency(o.grandTotal, 'EGP', i18n.language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

