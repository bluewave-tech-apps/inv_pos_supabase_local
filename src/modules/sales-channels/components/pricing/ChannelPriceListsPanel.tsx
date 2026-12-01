import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowUpDown,
  BadgePercent,
  Check,
  Coins,
  ExternalLink,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useToast } from '@/hooks/use-toast'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  assignChannelPriceListServerFn,
  listChannelPriceListsServerFn,
  removeChannelPriceListServerFn,
  updateChannelPriceListServerFn,
} from '../../api/sales-channels-pricing.api'
import type { SalesChannelPriceListAssignmentDto } from '../../types/sales-channels.types'

interface ChannelPriceListsPanelProps {
  channelId: string
}

export function ChannelPriceListsPanel({ channelId }: ChannelPriceListsPanelProps) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { hasPermission } = useAuthorization()
  const canViewMasterPriceLists = hasPermission('products.price_list.view')

  const [priceListId, setPriceListId] = useState('')
  const [priority, setPriority] = useState(100)
  const [isDefault, setIsDefault] = useState(false)
  const [effectiveFrom, setEffectiveFrom] = useState('')
  const [effectiveTo, setEffectiveTo] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [editingPriorityId, setEditingPriorityId] = useState<string | null>(null)
  const [editingPriorityValue, setEditingPriorityValue] = useState<number>(100)
  const [removeTarget, setRemoveTarget] =
    useState<SalesChannelPriceListAssignmentDto | null>(null)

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
    onSuccess: (created) => {
      setErrorMessage(null)
      setPriceListId('')
      setIsDefault(false)
      setEffectiveFrom('')
      setEffectiveTo('')
      invalidate()
      toast({
        title: 'Price list assigned',
        description: `${created.priceListName} (${created.priceListCode}) is now linked to this channel.`,
      })
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Failed to assign price list'
      setErrorMessage(msg)
      toast({ title: 'Assignment failed', description: msg, variant: 'destructive' })
    },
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
      setEditingPriorityId(null)
      invalidate()
      toast({
        title: 'Channel pricing updated',
        description: 'Price list assignment settings were saved.',
      })
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Failed to update assignment'
      setErrorMessage(msg)
      toast({ title: 'Update failed', description: msg, variant: 'destructive' })
    },
  })

  const removeMutation = useMutation({
    mutationFn: (assignmentId: string) =>
      removeChannelPriceListServerFn({ data: { channelId, assignmentId } }),
    onSuccess: () => {
      setErrorMessage(null)
      setRemoveTarget(null)
      invalidate()
      toast({
        title: 'Assignment deactivated',
        description: 'The price list assignment has been deactivated for this channel.',
      })
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Failed to remove assignment'
      setErrorMessage(msg)
      toast({ title: 'Removal failed', description: msg, variant: 'destructive' })
    },
  })

  const available = pricingQuery.data?.availablePriceLists ?? []
  const assignments = pricingQuery.data?.assignments ?? []
  const channelCurrencyCode = pricingQuery.data?.channelCurrencyCode ?? null

  const selectedOption = useMemo(
    () => available.find((pl) => pl.id === priceListId) ?? null,
    [available, priceListId]
  )

  const activeAssignments = useMemo(
    () => assignments.filter((a) => a.isActive && a.priceListStatus === 'ACTIVE'),
    [assignments]
  )

  const currentDefault = useMemo(
    () => assignments.find((a) => a.isActive && a.isDefault) ?? null,
    [assignments]
  )

  const matchingAvailableCount = useMemo(
    () => available.filter((pl) => pl.currencyMatchesChannel).length,
    [available]
  )

  return (
    <div className="space-y-4">
      {/* Channel Pricing Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card>
          <CardHeader className="pb-1.5 pt-3.5 px-4">
            <CardDescription className="text-[11px] flex items-center gap-1.5">
              <Coins className="h-3.5 w-3.5 text-amber-500" />
              Channel Settlement Currency
            </CardDescription>
            <CardTitle className="text-lg font-mono">
              {channelCurrencyCode ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-[11px] text-muted-foreground">
            Only active lists matching this currency can be attached.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1.5 pt-3.5 px-4">
            <CardDescription className="text-[11px] flex items-center gap-1.5">
              <BadgePercent className="h-3.5 w-3.5 text-emerald-500" />
              Effective Channel Lists
            </CardDescription>
            <CardTitle className="text-lg">
              {activeAssignments.length}{' '}
              <span className="text-xs font-normal text-muted-foreground">
                / {assignments.length} total
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-[11px] text-muted-foreground">
            {matchingAvailableCount} active company list(s) eligible to attach.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1.5 pt-3.5 px-4">
            <CardDescription className="text-[11px] flex items-center gap-1.5">
              <Star className="h-3.5 w-3.5 text-amber-500" />
              Active Channel Default
            </CardDescription>
            <CardTitle className="text-sm font-semibold truncate">
              {currentDefault
                ? `${currentDefault.priceListName} (${currentDefault.priceListCode})`
                : 'No active default set'}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-[11px] text-muted-foreground">
            {currentDefault && currentDefault.priceListStatus !== 'ACTIVE' ? (
              <span className="text-rose-600 dark:text-rose-400 font-medium">
                Warning: Master price list is {currentDefault.priceListStatus}.
              </span>
            ) : (
              'Fallback when no higher-priority channel list matches.'
            )}
          </CardContent>
        </Card>
      </div>

      <PermissionGate permission="sales_channels.pricing.assign">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Tag className="h-4 w-4 text-amber-500" />
                  Attach Channel Price List
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  Only ACTIVE, non-archived master price lists are available for selection.
                </CardDescription>
              </div>
              {canViewMasterPriceLists && (
                <Link
                  to="/products/price-lists"
                  className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 hover:underline"
                >
                  Manage Master Price Lists
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {available.length === 0 && !pricingQuery.isLoading ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-[#222d42] p-4 text-center text-xs text-muted-foreground">
                No active master price lists exist yet. Enable or create an active price list in Price Lists Governance first.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <div className="md:col-span-2 space-y-1.5">
                    <Label htmlFor="channel-price-list">Active Price List</Label>
                    <Select value={priceListId} onValueChange={setPriceListId}>
                      <SelectTrigger id="channel-price-list" className="text-xs">
                        <SelectValue placeholder="Select an active centralized price list..." />
                      </SelectTrigger>
                      <SelectContent>
                        {available.map((pl) => (
                          <SelectItem
                            key={pl.id}
                            value={pl.id}
                            disabled={!pl.currencyMatchesChannel}
                          >
                            {pl.code} — {pl.name} ({pl.currencyCode ?? 'N/A'})
                            {!pl.currencyMatchesChannel ? ' • Currency Mismatch' : ''}
                            {pl.currencyMatchesChannel && !pl.hasPublishedVersion
                              ? ' • Draft Only'
                              : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="channel-pl-priority" className="flex items-center gap-1">
                      <ArrowUpDown className="h-3 w-3 text-muted-foreground" />
                      Priority (Lower = Higher)
                    </Label>
                    <Input
                      id="channel-pl-priority"
                      type="number"
                      min={1}
                      max={10000}
                      value={priority}
                      onChange={(e) => setPriority(Number(e.target.value))}
                    />
                  </div>

                  <div className="flex items-end pb-2 gap-2.5">
                    <Switch
                      id="channel-pl-default"
                      checked={isDefault}
                      onCheckedChange={setIsDefault}
                    />
                    <Label htmlFor="channel-pl-default" className="text-xs font-medium cursor-pointer">
                      Set as Channel Default
                    </Label>
                  </div>
                </div>

                {selectedOption && !selectedOption.hasPublishedVersion && (
                  <div className="rounded-md border border-amber-300/70 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>{selectedOption.name}</strong> has no published version yet (Draft Only).
                      You can attach it now, but a version must be published before prices resolve in live orders.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="space-y-1.5">
                    <Label htmlFor="channel-pl-from">Effective From (optional)</Label>
                    <Input
                      id="channel-pl-from"
                      type="datetime-local"
                      value={effectiveFrom}
                      onChange={(e) => setEffectiveFrom(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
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
              </>
            )}
          </CardContent>
        </Card>
      </PermissionGate>

      {errorMessage && (
        <div className="rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
          <span>{errorMessage}</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs"
            onClick={() => setErrorMessage(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Assigned Channel Price Lists</CardTitle>
          <CardDescription className="text-xs">
            If a master price list is disabled or archived, it is flagged below and automatically skipped by the pricing engine.
          </CardDescription>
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
                  <TableHead className="text-xs">Assignment</TableHead>
                  <TableHead className="text-xs text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pricingQuery.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                      Loading price list assignments...
                    </TableCell>
                  </TableRow>
                ) : assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                      No channel price lists assigned yet. Attach an active price list above to configure channel pricing.
                    </TableCell>
                  </TableRow>
                ) : (
                  assignments.map((a) => {
                    const masterActive = a.priceListStatus === 'ACTIVE'
                    const isEditingThisPriority = editingPriorityId === a.id
                    return (
                      <TableRow key={a.id}>
                        <TableCell className="text-xs">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {canViewMasterPriceLists ? (
                              <Link
                                to="/products/price-lists/$priceListId"
                                params={{ priceListId: a.priceListId }}
                                className="font-medium hover:underline text-foreground"
                              >
                                {a.priceListName}
                              </Link>
                            ) : (
                              <span className="font-medium">{a.priceListName}</span>
                            )}
                            {!masterActive && (
                              <Badge
                                variant="outline"
                                className="text-[10px] border-rose-400/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                              >
                                Master {a.priceListStatus}
                              </Badge>
                            )}
                            {masterActive && !a.hasPublishedVersion && (
                              <Badge
                                variant="outline"
                                className="text-[10px] border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                              >
                                Draft Only
                              </Badge>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {a.priceListCode}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs font-mono">
                          <Badge variant="outline" className="text-[10px]">
                            {a.currencyCode ?? '—'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {isEditingThisPriority ? (
                            <div className="flex items-center gap-1">
                              <Input
                                type="number"
                                min={1}
                                max={10000}
                                value={editingPriorityValue}
                                onChange={(e) =>
                                  setEditingPriorityValue(Number(e.target.value) || 1)
                                }
                                className="h-7 w-20 text-xs font-mono"
                              />
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-emerald-600"
                                disabled={updateMutation.isPending}
                                onClick={() =>
                                  updateMutation.mutate({
                                    assignmentId: a.id,
                                    priority: editingPriorityValue,
                                  })
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={() => setEditingPriorityId(null)}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 font-mono">
                              <span>{a.priority}</span>
                              <PermissionGate permission="sales_channels.pricing.manage">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                  title="Edit priority"
                                  onClick={() => {
                                    setEditingPriorityId(a.id)
                                    setEditingPriorityValue(a.priority)
                                  }}
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              </PermissionGate>
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          {a.isDefault ? (
                            <Badge className="gap-1 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              <Star className="h-3 w-3" /> Default
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-[11px] text-muted-foreground">
                          {a.effectiveFrom
                            ? new Date(a.effectiveFrom).toLocaleDateString()
                            : 'Now'}{' '}
                          →{' '}
                          {a.effectiveTo
                            ? new Date(a.effectiveTo).toLocaleDateString()
                            : 'Open'}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant={a.isActive ? 'default' : 'secondary'}>
                            {a.isActive ? 'ACTIVE' : 'INACTIVE'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <PermissionGate permission="sales_channels.pricing.manage">
                              {!a.isDefault && a.isActive && masterActive && (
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
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs gap-1"
                                disabled={
                                  updateMutation.isPending || (!a.isActive && !masterActive)
                                }
                                title={
                                  !a.isActive && !masterActive
                                    ? 'Enable the master price list first'
                                    : a.isActive
                                      ? 'Pause assignment'
                                      : 'Resume assignment'
                                }
                                onClick={() =>
                                  updateMutation.mutate({
                                    assignmentId: a.id,
                                    isActive: !a.isActive,
                                  })
                                }
                              >
                                {a.isActive ? (
                                  <>
                                    <PowerOff className="h-3 w-3" /> Pause
                                  </>
                                ) : (
                                  <>
                                    <Power className="h-3 w-3" /> Resume
                                  </>
                                )}
                              </Button>
                            </PermissionGate>
                            <PermissionGate permission="sales_channels.pricing.remove">
                              {a.isActive && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  disabled={removeMutation.isPending}
                                  title="Deactivate & unset default"
                                  onClick={() => setRemoveTarget(a)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </PermissionGate>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Confirm Assignment Deactivation Dialog */}
      <Dialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Remove Channel Price List Assignment</DialogTitle>
            <DialogDescription>
              Deactivate{' '}
              <span className="font-semibold text-foreground">
                {removeTarget?.priceListName} ({removeTarget?.priceListCode})
              </span>{' '}
              from this sales channel?
              {removeTarget?.isDefault
                ? ' This is currently the channel default price list — make sure to assign another default if required.'
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRemoveTarget(null)}
              disabled={removeMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={removeMutation.isPending}
              onClick={() => removeTarget && removeMutation.mutate(removeTarget.id)}
            >
              {removeMutation.isPending ? 'Removing...' : 'Deactivate Assignment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
