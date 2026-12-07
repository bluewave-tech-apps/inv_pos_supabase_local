import React, { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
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
  const { t, i18n } = useTranslation('sales-channels')
  const locale = i18n.language?.startsWith('ar') ? 'ar-EG' : 'en-US'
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
        title: t('pricing.toasts.assignedTitle'),
        description: t('pricing.toasts.assignedDescription', {
          name: created.priceListName,
          code: created.priceListCode,
        }),
      })
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : t('pricing.errors.assignFailed')
      setErrorMessage(msg)
      toast({ title: t('pricing.toasts.assignFailedTitle'), description: msg, variant: 'destructive' })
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
        title: t('pricing.toasts.updatedTitle'),
        description: t('pricing.toasts.updatedDescription'),
      })
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : t('pricing.errors.updateFailed')
      setErrorMessage(msg)
      toast({ title: t('pricing.toasts.updateFailedTitle'), description: msg, variant: 'destructive' })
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
        title: t('pricing.toasts.removedTitle'),
        description: t('pricing.toasts.removedDescription'),
      })
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : t('pricing.errors.removeFailed')
      setErrorMessage(msg)
      toast({ title: t('pricing.toasts.removeFailedTitle'), description: msg, variant: 'destructive' })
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
              {t('pricing.summary.settlementCurrency')}
            </CardDescription>
            <CardTitle className="text-lg font-mono">
              {channelCurrencyCode ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-[11px] text-muted-foreground">
            {t('pricing.summary.settlementCurrencyHint')}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1.5 pt-3.5 px-4">
            <CardDescription className="text-[11px] flex items-center gap-1.5">
              <BadgePercent className="h-3.5 w-3.5 text-emerald-500" />
              {t('pricing.summary.effectiveLists')}
            </CardDescription>
            <CardTitle className="text-lg">
              {activeAssignments.length}{' '}
              <span className="text-xs font-normal text-muted-foreground">
                {t('pricing.summary.ofTotal', { total: assignments.length })}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-[11px] text-muted-foreground">
            {t('pricing.summary.eligibleCount', { count: matchingAvailableCount })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1.5 pt-3.5 px-4">
            <CardDescription className="text-[11px] flex items-center gap-1.5">
              <Star className="h-3.5 w-3.5 text-amber-500" />
              {t('pricing.summary.activeDefault')}
            </CardDescription>
            <CardTitle className="text-sm font-semibold truncate">
              {currentDefault
                ? `${currentDefault.priceListName} (${currentDefault.priceListCode})`
                : t('pricing.summary.noDefault')}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 text-[11px] text-muted-foreground">
            {currentDefault && currentDefault.priceListStatus !== 'ACTIVE' ? (
              <span className="text-rose-600 dark:text-rose-400 font-medium">
                {t('pricing.summary.masterStatusWarning', {
                  status: t(`statuses.${currentDefault.priceListStatus}`, {
                    defaultValue: currentDefault.priceListStatus,
                  }),
                })}
              </span>
            ) : (
              t('pricing.summary.defaultFallbackHint')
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
                  {t('pricing.attach.title')}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {t('pricing.attach.subtitle')}
                </CardDescription>
              </div>
              {canViewMasterPriceLists && (
                <Link
                  to="/products/price-lists"
                  className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 hover:underline"
                >
                  {t('pricing.attach.manageMasterLists')}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {available.length === 0 && !pricingQuery.isLoading ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                {t('pricing.attach.noAvailableLists')}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <div className="md:col-span-2 space-y-1.5">
                    <Label htmlFor="channel-price-list">
                      {t('pricing.attach.fields.activePriceList')}
                    </Label>
                    <Select value={priceListId} onValueChange={setPriceListId}>
                      <SelectTrigger id="channel-price-list" className="text-xs">
                        <SelectValue
                          placeholder={t('pricing.attach.placeholders.selectPriceList')}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {available.map((pl) => (
                          <SelectItem
                            key={pl.id}
                            value={pl.id}
                            disabled={!pl.currencyMatchesChannel}
                          >
                            {pl.code} — {pl.name} ({pl.currencyCode ?? t('pricing.common.notAvailable')})
                            {!pl.currencyMatchesChannel
                              ? ` • ${t('pricing.attach.currencyMismatchTag')}`
                              : ''}
                            {pl.currencyMatchesChannel && !pl.hasPublishedVersion
                              ? ` • ${t('pricing.attach.draftOnlyTag')}`
                              : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="channel-pl-priority" className="flex items-center gap-1">
                      <ArrowUpDown className="h-3 w-3 text-muted-foreground" />
                      {t('pricing.attach.fields.priorityHint')}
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
                      {t('pricing.attach.fields.setDefault')}
                    </Label>
                  </div>
                </div>

                {selectedOption && !selectedOption.hasPublishedVersion && (
                  <div className="rounded-md border border-amber-300/70 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>{selectedOption.name}</strong>{' '}
                      {t('pricing.attach.draftOnlyNotice')}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="space-y-1.5">
                    <Label htmlFor="channel-pl-from">
                      {t('pricing.attach.fields.effectiveFromOptional')}
                    </Label>
                    <Input
                      id="channel-pl-from"
                      type="datetime-local"
                      value={effectiveFrom}
                      onChange={(e) => setEffectiveFrom(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="channel-pl-to">
                      {t('pricing.attach.fields.effectiveToOptional')}
                    </Label>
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
                      {assignMutation.isPending
                        ? t('pricing.attach.assigning')
                        : t('actions.assignPriceList')}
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
            {t('pricing.common.dismiss')}
          </Button>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t('pricing.table.title')}</CardTitle>
          <CardDescription className="text-xs">
            {t('pricing.table.subtitle')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">{t('pricing.table.columns.priceList')}</TableHead>
                  <TableHead className="text-xs">{t('pricing.table.columns.currency')}</TableHead>
                  <TableHead className="text-xs">{t('fields.priority')}</TableHead>
                  <TableHead className="text-xs">{t('fields.isDefault')}</TableHead>
                  <TableHead className="text-xs">{t('pricing.table.columns.validityWindow')}</TableHead>
                  <TableHead className="text-xs">{t('pricing.table.columns.assignment')}</TableHead>
                  <TableHead className="text-xs text-end">{t('pricing.table.columns.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pricingQuery.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                      {t('pricing.table.loading')}
                    </TableCell>
                  </TableRow>
                ) : assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-xs text-muted-foreground">
                      {t('pricing.table.empty')}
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
                                {t('pricing.table.masterStatusBadge', {
                                  status: t(`statuses.${a.priceListStatus}`, {
                                    defaultValue: a.priceListStatus,
                                  }),
                                })}
                              </Badge>
                            )}
                            {masterActive && !a.hasPublishedVersion && (
                              <Badge
                                variant="outline"
                                className="text-[10px] border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                              >
                                {t('pricing.table.draftOnlyBadge')}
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
                                  title={t('pricing.table.actions.editPriority')}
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
                              <Star className="h-3 w-3" /> {t('fields.isDefault')}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-[11px] text-muted-foreground">
                          {a.effectiveFrom
                            ? new Date(a.effectiveFrom).toLocaleDateString(locale)
                            : t('pricing.table.now')}{' '}
                          <span className="inline-block rtl:rotate-180">→</span>{' '}
                          {a.effectiveTo
                            ? new Date(a.effectiveTo).toLocaleDateString(locale)
                            : t('pricing.table.open')}
                        </TableCell>
                        <TableCell className="text-xs">
                          <Badge variant={a.isActive ? 'default' : 'secondary'}>
                            {a.isActive
                              ? t('pricing.table.statusActive')
                              : t('pricing.table.statusInactive')}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-end">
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
                                  {t('pricing.table.actions.makeDefault')}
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
                                    ? t('pricing.table.tooltips.enableMasterFirst')
                                    : a.isActive
                                      ? t('pricing.table.tooltips.pauseAssignment')
                                      : t('pricing.table.tooltips.resumeAssignment')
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
                                    <PowerOff className="h-3 w-3" /> {t('pricing.table.actions.pause')}
                                  </>
                                ) : (
                                  <>
                                    <Power className="h-3 w-3" /> {t('pricing.table.actions.resume')}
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
                                  title={t('pricing.table.tooltips.deactivateUnset')}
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
            <DialogTitle>{t('pricing.removeDialog.title')}</DialogTitle>
            <DialogDescription>
              {t('pricing.removeDialog.confirmPrefix')}{' '}
              <span className="font-semibold text-foreground">
                {removeTarget?.priceListName} ({removeTarget?.priceListCode})
              </span>{' '}
              {t('pricing.removeDialog.confirmSuffix')}
              {removeTarget?.isDefault
                ? ` ${t('pricing.removeDialog.defaultWarning')}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRemoveTarget(null)}
              disabled={removeMutation.isPending}
            >
              {t('pricing.common.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={removeMutation.isPending}
              onClick={() => removeTarget && removeMutation.mutate(removeTarget.id)}
            >
              {removeMutation.isPending
                ? t('pricing.removeDialog.removing')
                : t('pricing.removeDialog.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
