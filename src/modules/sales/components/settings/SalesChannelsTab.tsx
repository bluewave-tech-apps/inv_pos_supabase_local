import React from 'react'
import { Link } from '@tanstack/react-router'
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
import type { SalesSettingsHubPayload } from '../../services/sales-settings.service'

export function SalesChannelsTab({ hub }: { hub: SalesSettingsHubPayload }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Store className="h-4 w-4 text-primary" />
            Configured Sales Channels ({hub.salesChannels.length})
          </CardTitle>
          <CardDescription>
            Active commercial channels mapped to promotion targets, warehouses, and price lists.
          </CardDescription>
        </div>
        <Button size="sm" variant="outline" asChild>
          <Link to="/sales-channels">
            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
            Manage Channels
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        <div className="border rounded-md overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Promotion Channel Map</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {hub.salesChannels.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-xs text-muted-foreground h-20">
                    No active sales channels found.
                  </TableCell>
                </TableRow>
              ) : (
                hub.salesChannels.map((ch) => (
                  <TableRow key={ch.id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {ch.code}
                      {ch.isCompanyDefault && (
                        <Badge className="ml-2 text-[10px]">Company Default</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{ch.name}</TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="outline">{ch.channelTypeCode}</Badge>
                    </TableCell>
                    <TableCell className="text-xs font-mono">
                      {ch.promotionChannelMap ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge variant={ch.status === 'ACTIVE' ? 'default' : 'secondary'}>
                        {ch.status}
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
