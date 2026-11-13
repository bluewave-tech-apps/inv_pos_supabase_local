import React from 'react'
import { Link } from '@tanstack/react-router'
import { Plus, Ticket } from 'lucide-react'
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
  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-xl flex items-center gap-2">
            <Ticket className="h-5 w-5" />
            Coupon Campaigns
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Manage bulk, shared, and customer-restricted coupon generation campaigns.
          </p>
        </div>
        <PermissionGate permission="promotions.coupon_campaign.create">
          <Link to="/promotions/coupon-campaigns/create">
            <Button className="gap-1.5">
              <Plus className="h-4 w-4" />
              Create Campaign
            </Button>
          </Link>
        </PermissionGate>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Linked Promotion</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Codes Generated</TableHead>
                <TableHead>Max Uses / Code</TableHead>
                <TableHead>Validity</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Loading campaigns...
                  </TableCell>
                </TableRow>
              ) : campaigns.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    No coupon campaigns created yet.
                  </TableCell>
                </TableRow>
              ) : (
                campaigns.map((c) => (
                  <TableRow key={String(c.id)}>
                    <TableCell>
                      <div className="font-medium">{c.name}</div>
                      {c.isPrivate && (
                        <Badge variant="outline" className="text-xs mt-0.5">
                          Private VIP
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-xs">{c.promotion?.code ?? c.promotionId}</span>
                      <div className="text-xs text-muted-foreground">{c.promotion?.name}</div>
                    </TableCell>
                    <TableCell className="text-xs">{String(c.campaignType).replace(/_/g, ' ')}</TableCell>
                    <TableCell className="font-mono">{c.totalCodesCount}</TableCell>
                    <TableCell className="font-mono">{c.maxUsesPerCoupon}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(c.validFrom).toLocaleDateString()} →{' '}
                      {new Date(c.validTo).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <PermissionGate permission="promotions.coupon.generate">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onGenerateMore(String(c.id), 25)}
                        >
                          +25 Codes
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

