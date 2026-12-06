import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Ban, Eye, Search } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { formatLocaleDate } from '@/lib/i18n/format'

interface CouponCodesTableProps {
  coupons: any[]
  isLoading: boolean
  onSearch: (q: string) => void
  onDisable: (couponId: string, reason: string) => Promise<void>
}

export function CouponCodesTable({
  coupons,
  isLoading,
  onSearch,
  onDisable,
}: CouponCodesTableProps) {
  const { t, i18n } = useTranslation('promotions')
  const [query, setQuery] = useState('')

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t('coupons.registryTitle')}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {t('coupons.registrySubtitle')}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative max-w-md">
          <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="ps-9 font-mono uppercase"
            placeholder={t('coupons.searchPlaceholder')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              onSearch(e.target.value)
            }}
          />
        </div>

        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('coupons.colCode')}</TableHead>
                <TableHead>{t('coupons.colCampaign')}</TableHead>
                <TableHead>{t('coupons.colStatus')}</TableHead>
                <TableHead>{t('coupons.colRedemptionsCap')}</TableHead>
                <TableHead>{t('coupons.colReserved')}</TableHead>
                <TableHead>{t('coupons.colValidUntil')}</TableHead>
                <TableHead>{t('coupons.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    {t('coupons.loadingCodes')}
                  </TableCell>
                </TableRow>
              ) : coupons.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    {t('coupons.emptyCodes')}
                  </TableCell>
                </TableRow>
              ) : (
                coupons.map((c) => (
                  <TableRow key={String(c.id)}>
                    <TableCell className="font-mono font-bold">{c.code}</TableCell>
                    <TableCell className="text-xs">{c.campaign?.name ?? c.campaignId}</TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {t(`couponStatus.${c.status}`, { defaultValue: c.status })}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {c.currentRedemptions} / {c.maxRedemptions}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{c.reservedCount}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatLocaleDate(c.validTo, i18n.language)}
                    </TableCell>
                    <TableCell className="flex items-center gap-1">
                      <Link to="/promotions/coupons/$couponId" params={{ couponId: String(c.id) }}>
                        <Button variant="ghost" size="icon">
                          <Eye className="h-4 w-4" />
                        </Button>
                      </Link>
                      {c.status !== 'DISABLED' && (
                        <PermissionGate permission="promotions.coupon.disable">
                          <Button
                            variant="ghost"
                            size="icon"
                            title={t('coupons.disableCouponTooltip')}
                            onClick={() => onDisable(String(c.id), t('coupons.disabledByOperatorReason'))}
                          >
                            <Ban className="h-4 w-4 text-destructive" />
                          </Button>
                        </PermissionGate>
                      )}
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

