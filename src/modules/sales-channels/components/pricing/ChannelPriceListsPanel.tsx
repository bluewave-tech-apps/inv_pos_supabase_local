import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Star, Tag, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  assignChannelPriceListServerFn,
  listChannelPriceListsServerFn,
  removeChannelPriceListServerFn,
  updateChannelPriceListServerFn,
} from '../../api/sales-channels-pricing.api'

interface ChannelPriceListsPanelProps {
  channelId: string
}

export function ChannelPriceListsPanel({ channelId }: ChannelPriceListsPanelProps) {
  const queryClient = useQueryClient()
  const [priceListId, setPriceListId] = useState('')
  const [priority, setPriority] = useState(100)
  const [isDefault, setIsDefault] = useState(false)
  const [effectiveFrom, setEffectiveFrom] = useState('')
  const [effectiveTo, setEffectiveTo] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const pricingQuery = useQuery({
    queryKey: ['sales-channels', 'pricing', channelId],
    queryFn: () => listChannelPriceListsServerFn({ data: { channelId } }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'pricing', channelId] })
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'detail', channelId] })
  }

  const assignMutation = useMutation({
    mutationFn: () =>
      assignChannelPriceListServerFn({
        data: {
          channelId,
          priceListId,
          priority: Number(priority) || 100,
          isDefault,
          effectiveFrom: effectiveFrom ? new Date(effectiveFrom).toISOString() : null,
          effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : null,
          isActive: true,
        },
      }),
    onSuccess: () => {
      setErrorMessage(null)
      setPriceListId('')
      setIsDefault(false)
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(err instanceof Error ? err.message : 'Failed to assign price list'),
  })

  const updateMutation = useMutation({
    mutationFn: (payload: {
      assignmentId: string
      priority?: number
      isDefault?: boolean
      isActive?: boolean
    }) =>
      updateChannelPriceListServerFn({
        data: { channelId, ...payload },
      }),
    onSuccess: () => {
      setErrorMessage(null)
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update assignment'),
  })

  const removeMutation = useMutation({
    mutationFn: (assignmentId: string) =>
      removeChannelPriceListServerFn({ data: { channelId, assignmentId } }),
    onSuccess: () => {
      setErrorMessage(null)
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(err instanceof Error ? err.message : 'Failed to remove assignment'),
  })

  const available = pricingQuery.data?.availablePriceLists ?? []
  const assignments = pricingQuery.data?.assignments ?? []

  return (
    <div className="space-y-4">
      <PermissionGate permission="sales_channels.pricing.assign">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Tag className="h-4 w-4 text-amber-500" />
              Attach Channel Price List (Consolidated Engine)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="md:col-span-2 space-y-1">
                <Label htmlFor="channel-price-list">Price List</Label>
                <select
                  id="channel-price-list"
                  value={priceListId}
                  onChange={(e) => setPriceListId(e.target.value)}
                  className="h-9 w-full rounded-md border border-slate-300 dark:border-[#222d42] bg-white dark:bg-[#0b0e14] px-2.5 text-xs"
                >
                  <option value="">Select a centralized price list...</option>
                  {available.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.code} — {pl.name} ({pl.currencyCode ?? 'N/A'})
                      {pl.currencyMatchesChannel ? '' : ' • Currency Mismatch'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="channel-pl-priority">Priority (Lower = Higher)</Label>
                <Input
                  id="channel-pl-priority"
                  type="number"
                  min={1}
                  max={10000}
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value))}
                />
              </div>

              <div className="flex items-end pb-1 gap-2">
                <Switch checked={isDefault} onCheckedChange={setIsDefault} />
                <span className="text-xs font-medium">Set as Channel Default</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="space-y-1">
                <Label htmlFor="channel-pl-from">Effective From (optional)</Label>
                <Input
                  id="channel-pl-from"
                  type="datetime-local"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="channel-pl-to">Effective To (optional)</Label>
                <Input
                  id="channel-pl-to"
                  type="datetime-local"
                  value={effectiveTo}
                  onChange={(e) => setEffectiveTo(e.target.value)}
                />
              </div>
              <div className="flex items-end justify-end">
                <Button
                  size="sm"
                  disabled={!priceListId || assignMutation.isPending}
                  className="gap-1.5"
                  onClick={() => assignMutation.mutate()}
                >
                  <Plus className="h-4 w-4" />
                  {assignMutation.isPending ? 'Assigning...' : 'Assign Price List'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </PermissionGate>

      {errorMessage && (
        <div className="rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
          {errorMessage}
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Assigned Channel Price Lists</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-slate-200 dark:border-[#1e2638] overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Price List</TableHead>
                  <TableHead className="text-xs">Currency</TableHead>
                  <TableHead className="text-xs">Priority</TableHead>
                  <TableHead className="text-xs">Default</TableHead>
                  <TableHead className="text-xs">Validity Window</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                  <TableHead className="text-xs">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pricingQuery.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-6 text-xs text-muted-foreground">
                      Loading price list assignments...
                    </TableCell>
                  </TableRow>
                ) : assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-6 text-xs text-muted-foreground">
                      No channel price lists assigned yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  assignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-xs">
                        <div className="font-medium">{a.priceListName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {a.priceListCode}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs font-mono">{a.currencyCode ?? '—'}</TableCell>
                      <TableCell className="text-xs">{a.priority}</TableCell>
                      <TableCell className="text-xs">
                        {a.isDefault ? (
                          <Badge className="gap-1">
                            <Star className="h-3 w-3" /> Default
                          </Badge>
                        ) : (
                          'No'
                        )}
                      </TableCell>
                      <TableCell className="text-[11px] text-muted-foreground">
                        {a.effectiveFrom ? new Date(a.effectiveFrom).toLocaleDateString() : 'Now'} →{' '}
                        {a.effectiveTo ? new Date(a.effectiveTo).toLocaleDateString() : 'Open'}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant={a.isActive ? 'default' : 'secondary'}>
                          {a.isActive ? 'ACTIVE' : 'INACTIVE'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex items-center gap-1.5">
                          <PermissionGate permission="sales_channels.pricing.manage">
                            {!a.isDefault && a.isActive && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                disabled={updateMutation.isPending}
                                onClick={() =>
                                  updateMutation.mutate({ assignmentId: a.id, isDefault: true })
                                }
                              >
                                Make Default
                              </Button>
                            )}
                          </PermissionGate>
                          <PermissionGate permission="sales_channels.pricing.remove">
                            {a.isActive && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-rose-600"
                                disabled={removeMutation.isPending}
                                onClick={() => removeMutation.mutate(a.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </PermissionGate>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

