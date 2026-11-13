import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Ban, Eye, Search } from 'lucide-react'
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
  const [query, setQuery] = useState('')

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Coupon Codes Registry</CardTitle>
        <p className="text-sm text-muted-foreground">
          Inspect issued coupons, capacity/reservation counts, customer assignments, and redemptions.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9 font-mono uppercase"
            placeholder="Search coupon code..."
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
                <TableHead>Code</TableHead>
                <TableHead>Campaign</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Redemptions / Cap</TableHead>
                <TableHead>Reserved</TableHead>
                <TableHead>Valid Until</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Loading coupon codes...
                  </TableCell>
                </TableRow>
              ) : coupons.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    No coupon codes found.
                  </TableCell>
                </TableRow>
              ) : (
                coupons.map((c) => (
                  <TableRow key={String(c.id)}>
                    <TableCell className="font-mono font-bold">{c.code}</TableCell>
                    <TableCell className="text-xs">{c.campaign?.name ?? c.campaignId}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{c.status}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {c.currentRedemptions} / {c.maxRedemptions}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{c.reservedCount}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(c.validTo).toLocaleDateString()}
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
                            title="Disable coupon"
                            onClick={() => onDisable(String(c.id), 'Disabled by operator')}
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

