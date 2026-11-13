import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Link2, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  listExternalMappingsServerFn,
  upsertExternalMappingServerFn,
  deleteExternalMappingServerFn,
} from '../../api/sales-channels-integrations.api'

interface ExternalMappingsQueueProps {
  channelId: string
}

export function ExternalMappingsQueue({ channelId }: ExternalMappingsQueueProps) {
  const queryClient = useQueryClient()
  const [filterType, setFilterType] = useState<string>('ALL')
  const [isModalOpen, setIsModalOpen] = useState(false)

  const [entityType, setEntityType] = useState<'PRODUCT' | 'VARIANT' | 'ORDER'>('VARIANT')
  const [internalEntityId, setInternalEntityId] = useState('')
  const [externalEntityId, setExternalEntityId] = useState('')
  const [externalReference, setExternalReference] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['sales-channels', 'mappings', channelId, filterType],
    queryFn: () =>
      listExternalMappingsServerFn({
        data: {
          channelId,
          entityType: filterType === 'ALL' ? undefined : (filterType as any),
        },
      }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'mappings', channelId] })
  }

  const upsertMutation = useMutation({
    mutationFn: async () => {
      return upsertExternalMappingServerFn({
        data: {
          channelId,
          entityType,
          internalEntityId,
          externalEntityId,
          externalReference: externalReference || null,
        },
      })
    },
    onSuccess: () => {
      invalidate()
      setIsModalOpen(false)
      setInternalEntityId('')
      setExternalEntityId('')
      setExternalReference('')
      setErrorMessage(null)
    },
    onError: (err: any) => {
      setErrorMessage(err?.message || 'Failed to save mapping.')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (mappingId: string) =>
      deleteExternalMappingServerFn({ data: { channelId, mappingId } }),
    onSuccess: () => invalidate(),
  })

  const mappings = query.data ?? []

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div className="space-y-1">
          <CardTitle className="text-base flex items-center gap-2">
            <Link2 className="h-5 w-5 text-indigo-500" />
            External SKU & Order Mappings Queue
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Map external marketplace identifiers (Amazon ASIN, Shopify Variant ID, Salla SKU) to central ERP records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-[140px] h-8 text-xs">
              <SelectValue placeholder="All Entities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Entities</SelectItem>
              <SelectItem value="VARIANT">Variant / SKU</SelectItem>
              <SelectItem value="PRODUCT">Product</SelectItem>
              <SelectItem value="ORDER">Order</SelectItem>
            </SelectContent>
          </Select>
          <Button size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Mapping
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entity Type</TableHead>
                <TableHead>Internal ID</TableHead>
                <TableHead>External Identifier / SKU</TableHead>
                <TableHead>External Reference</TableHead>
                <TableHead>Last Synced</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mappings.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                    No external entity mappings configured for this channel.
                  </TableCell>
                </TableRow>
              ) : (
                mappings.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <Badge variant="outline" className="text-xs font-mono">
                        {m.entityType}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">#{m.internalEntityId}</TableCell>
                    <TableCell className="font-semibold text-xs">{m.externalEntityId}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {m.externalReference ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {m.lastSyncedAt ? new Date(m.lastSyncedAt).toLocaleString() : 'Never'}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => deleteMutation.mutate(m.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add External Entity Mapping</DialogTitle>
            <DialogDescription>
              Map an external marketplace entity to an internal ERP record.
            </DialogDescription>
          </DialogHeader>

          {errorMessage && (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {errorMessage}
            </div>
          )}

          <div className="space-y-4 py-2">
            <div>
              <Label>Entity Type</Label>
              <Select value={entityType} onValueChange={(v: any) => setEntityType(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="VARIANT">Product Variant (SKU)</SelectItem>
                  <SelectItem value="PRODUCT">Product</SelectItem>
                  <SelectItem value="ORDER">Sales Order</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Internal ERP ID (numeric ID)</Label>
              <Input
                value={internalEntityId}
                onChange={(e) => setInternalEntityId(e.target.value)}
                placeholder="e.g. 104"
              />
            </div>

            <div>
              <Label>External Marketplace Identifier</Label>
              <Input
                value={externalEntityId}
                onChange={(e) => setExternalEntityId(e.target.value)}
                placeholder="e.g. AMZN-SKU-100 or 8492019"
              />
            </div>

            <div>
              <Label>External Reference Note (Optional)</Label>
              <Input
                value={externalReference}
                onChange={(e) => setExternalReference(e.target.value)}
                placeholder="e.g. Amazon ASIN B00XXXXX"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => upsertMutation.mutate()} disabled={upsertMutation.isPending}>
              {upsertMutation.isPending ? 'Saving...' : 'Save Mapping'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

