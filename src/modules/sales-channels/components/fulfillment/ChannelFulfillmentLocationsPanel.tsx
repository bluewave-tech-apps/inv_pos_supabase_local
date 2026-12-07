import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Plus, Star, Trash2, Warehouse as WarehouseIcon } from 'lucide-react'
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
  assignChannelFulfillmentLocationServerFn,
  listChannelFulfillmentLocationsServerFn,
  removeChannelFulfillmentLocationServerFn,
  updateChannelFulfillmentLocationServerFn,
} from '../../api/sales-channels-fulfillment.api'

interface ChannelFulfillmentLocationsPanelProps {
  channelId: string
}

export function ChannelFulfillmentLocationsPanel({
  channelId,
}: ChannelFulfillmentLocationsPanelProps) {
  const { t } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const [branchId, setBranchId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [priority, setPriority] = useState(100)
  const [isDefault, setIsDefault] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const fulfillmentQuery = useQuery({
    queryKey: ['sales-channels', 'fulfillment', channelId],
    queryFn: () => listChannelFulfillmentLocationsServerFn({ data: { channelId } }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'fulfillment', channelId] })
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'detail', channelId] })
  }

  const assignMutation = useMutation({
    mutationFn: () =>
      assignChannelFulfillmentLocationServerFn({
        data: {
          channelId,
          branchId,
          warehouseId,
          priority: Number(priority) || 100,
          isDefault,
          isActive: true,
        },
      }),
    onSuccess: () => {
      setErrorMessage(null)
      setBranchId('')
      setWarehouseId('')
      setIsDefault(false)
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(
        err instanceof Error ? err.message : t('fulfillment.errors.assignFailed')
      ),
  })

  const updateMutation = useMutation({
    mutationFn: (payload: {
      locationId: string
      isDefault?: boolean
      isActive?: boolean
      priority?: number
    }) =>
      updateChannelFulfillmentLocationServerFn({
        data: { channelId, ...payload },
      }),
    onSuccess: () => {
      setErrorMessage(null)
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(err instanceof Error ? err.message : t('fulfillment.errors.updateFailed')),
  })

  const removeMutation = useMutation({
    mutationFn: (locationId: string) =>
      removeChannelFulfillmentLocationServerFn({ data: { channelId, locationId } }),
    onSuccess: () => {
      setErrorMessage(null)
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(err instanceof Error ? err.message : t('fulfillment.errors.removeFailed')),
  })

  const branches = fulfillmentQuery.data?.branches ?? []
  const warehouses = fulfillmentQuery.data?.warehouses ?? []
  const locations = fulfillmentQuery.data?.locations ?? []

  return (
    <div className="space-y-4">
      <PermissionGate permission="sales_channels.fulfillment.assign_warehouse">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <WarehouseIcon className="h-4 w-4 text-amber-500" />
              {t('fulfillment.linkTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end text-xs">
            <div className="space-y-1">
              <Label>{t('fulfillment.fields.branch')}</Label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-card px-2 text-xs"
              >
                <option value="">{t('fulfillment.placeholders.selectBranch')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 space-y-1">
              <Label>{t('fulfillment.fields.warehouse')}</Label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="h-9 w-full rounded-md border border-border bg-card px-2 text-xs"
              >
                <option value="">{t('fulfillment.placeholders.selectWarehouse')}</option>
                {warehouses.map((w) => (
                  <option key={w.warehouseId} value={w.warehouseId}>
                    {w.warehouseCode} — {w.warehouseName} ({w.isCentral ? t('fulfillment.labels.central') : w.ownerBranchName})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label>{t('fields.priority')}</Label>
              <Input
                type="number"
                min={1}
                max={1000}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5">
                <Switch checked={isDefault} onCheckedChange={setIsDefault} />
                <span>{t('fields.isDefault')}</span>
              </label>
              <Button
                size="sm"
                className="gap-1"
                disabled={!branchId || !warehouseId || assignMutation.isPending}
                onClick={() => assignMutation.mutate()}
              >
                <Plus className="h-3.5 w-3.5" />
                {t('fulfillment.actions.link')}
              </Button>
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
          <CardTitle className="text-base">{t('fulfillment.networkTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">{t('fulfillment.fields.branch')}</TableHead>
                  <TableHead className="text-xs">{t('fulfillment.fields.warehouse')}</TableHead>
                  <TableHead className="text-xs">{t('fulfillment.columns.central')}</TableHead>
                  <TableHead className="text-xs">{t('fields.priority')}</TableHead>
                  <TableHead className="text-xs">{t('fields.isDefault')}</TableHead>
                  <TableHead className="text-xs">{t('fields.status')}</TableHead>
                  <TableHead className="text-xs">{t('fulfillment.columns.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {locations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-6 text-xs text-muted-foreground">
                      {t('emptyStates.noLocations')}
                    </TableCell>
                  </TableRow>
                ) : (
                  locations.map((loc) => (
                    <TableRow key={loc.id}>
                      <TableCell className="text-xs">
                        {loc.branchCode} — {loc.branchName}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        {loc.warehouseCode} — {loc.warehouseName}
                      </TableCell>
                      <TableCell className="text-xs">
                        {loc.warehouseIsCentral
                          ? t('fulfillment.labels.yesCentral')
                          : t('fulfillment.labels.branchOwned')}
                      </TableCell>
                      <TableCell className="text-xs">{loc.priority}</TableCell>
                      <TableCell className="text-xs">
                        {loc.isDefault ? (
                          <Badge className="gap-1">
                            <Star className="h-3 w-3" /> {t('fields.isDefault')}
                          </Badge>
                        ) : (
                          t('fulfillment.labels.no')
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant={loc.isActive ? 'default' : 'secondary'}>
                          {loc.isActive ? t('statuses.ACTIVE') : t('statuses.INACTIVE')}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <PermissionGate permission="sales_channels.fulfillment.manage">
                          <div className="flex items-center gap-1">
                            {!loc.isDefault && loc.isActive && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() =>
                                  updateMutation.mutate({ locationId: loc.id, isDefault: true })
                                }
                              >
                                {t('fulfillment.actions.setDefault')}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-rose-600"
                              onClick={() => removeMutation.mutate(loc.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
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
    </div>
  )
}

