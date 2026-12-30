import React from 'react'
import { Link } from '@tanstack/react-router'
import { Plus, Ticket } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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

const CAMPAIGN_TYPE_KEY: Record<string, string> = {
  UNIQUE_BULK_CODES: 'campaigns.typeUniqueBulkOption',
  SINGLE_SHARED_CODE: 'campaigns.typeSingleSharedOption',
  CUSTOMER_SPECIFIC: 'campaigns.typeCustomerSpecificOption',
  POS_INSTANT_COUPON: 'campaigns.typePosInstantOption',
}

interface CouponCampaignsTableProps {
  campaigns: any[]
  isLoading: boolean
  onGenerateMore: (campaignId: string, count: number) => Promise<void>
}

export function CouponCampaignsTable({
  campaigns,
  isLoading,
  onGenerateMore,
}: CouponCampaignsTableProps) {
  const { t, i18n } = useTranslation('promotions')

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-xl flex items-center gap-2">
            <Ticket className="h-5 w-5" />
            {t('campaigns.tableTitle')}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {t('campaigns.tableSubtitle')}
          </p>
        </div>
        <PermissionGate permission="promotions.coupon_campaign.create">
          <Link to="/promotions/coupon-campaigns/create">
            <Button className="gap-1.5">
              <Plus className="h-4 w-4" />
              {t('campaigns.createCampaignBtn')}
            </Button>
          </Link>
        </PermissionGate>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('campaigns.colCampaign')}</TableHead>
                <TableHead>{t('campaigns.colLinkedPromotion')}</TableHead>
                <TableHead>{t('campaigns.colType')}</TableHead>
                <TableHead>{t('campaigns.colCodesGenerated')}</TableHead>
                <TableHead>{t('campaigns.colMaxUses')}</TableHead>
                <TableHead>{t('campaigns.colValidity')}</TableHead>
                <TableHead>{t('campaigns.colAction')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    {t('campaigns.loadingCampaigns')}
                  </TableCell>
                </TableRow>
              ) : campaigns.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    {t('campaigns.emptyCampaigns')}
                  </TableCell>
                </TableRow>
              ) : (
                campaigns.map((c) => (
                  <TableRow key={String(c.id)}>
                    <TableCell>
                      <div className="font-medium">{c.name}</div>
                      {c.isPrivate && (
                        <Badge variant="outline" className="text-xs mt-0.5">
                          {t('campaigns.privateVipBadge')}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs">{c.promotion?.code ?? c.promotionId}</span>
                      <div className="text-xs text-muted-foreground">{c.promotion?.name}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      {CAMPAIGN_TYPE_KEY[c.campaignType]
                        ? t(CAMPAIGN_TYPE_KEY[c.campaignType])
                        : String(c.campaignType).replace(/_/g, ' ')}
                    </TableCell>
                    <TableCell className="font-mono">{c.totalCodesCount}</TableCell>
                    <TableCell className="font-mono">{c.maxUsesPerCoupon}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatLocaleDate(c.validFrom, i18n.language)}{' '}
                      <span className="inline-block rtl:rotate-180">→</span>{' '}
                      {formatLocaleDate(c.validTo, i18n.language)}
                    </TableCell>
                    <TableCell>
                      <PermissionGate permission="promotions.coupon.generate">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onGenerateMore(String(c.id), 25)}
                        >
                          {t('campaigns.generateMore25')}
                        </Button>
                      </PermissionGate>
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

