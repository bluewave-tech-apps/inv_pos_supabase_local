import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CreditCard, Plus, Save } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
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
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  configureChannelPaymentMethodsServerFn,
  createPaymentMethodCatalogServerFn,
  getChannelPaymentMethodsWorkspaceServerFn,
} from '../../api/sales-channels-payments.api'

interface ChannelPaymentMethodsPanelProps {
  channelId: string
}

export function ChannelPaymentMethodsPanel({
  channelId,
}: ChannelPaymentMethodsPanelProps) {
  const queryClient = useQueryClient()
  const { hasPermission } = useAuthorization()
  const canManage = hasPermission('sales_channels.payments.manage')

  const [draftState, setDraftState] = useState<
    Record<string, { isActive: boolean; priority: number }>
  >({})
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['sales-channels', 'payments', channelId],
    queryFn: () => getChannelPaymentMethodsWorkspaceServerFn({ data: { channelId } }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'payments', channelId] })
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'detail', channelId] })
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const catalog = query.data?.catalog ?? []
      const existingMap = new Map(
        (query.data?.channelMethods ?? []).map((m) => [m.paymentMethodId, m])
      )
      const methods = catalog.map((cat) => {
        const local = draftState[cat.id]
        const prev = existingMap.get(cat.id)
        return {
          paymentMethodId: cat.id,
          isActive: local?.isActive ?? prev?.isActive ?? false,
          priority: local?.priority ?? prev?.priority ?? 100,
        }
      })
      return configureChannelPaymentMethodsServerFn({
        data: { channelId, methods },
      })
    },
    onSuccess: () => {
      setErrorMessage(null)
      setDraftState({})
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save payment methods'
      ),
  })

  const createCatalogMutation = useMutation({
    mutationFn: () =>
      createPaymentMethodCatalogServerFn({
        data: {
          channelId,
          code: newCode.trim().toUpperCase(),
          name: newName.trim(),
          legacyEnumValue: 'OTHER',
          isActive: true,
        },
      }),
    onSuccess: () => {
      setErrorMessage(null)
      setNewCode('')
      setNewName('')
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to create payment method'
      ),
  })

  const catalog = query.data?.catalog ?? []
  const existingMap = new Map(
    (query.data?.channelMethods ?? []).map((m) => [m.paymentMethodId, m])
  )

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-amber-500" />
              Canonical Channel Payment Methods
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Backed by canonical `payment_methods` catalog (Q2 Option A). Only enabled tenders
              can process orders or POS checkouts on this channel.
            </p>
          </div>
          {canManage && (
            <Button
              size="sm"
              className="gap-1.5"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <Save className="h-3.5 w-3.5" />
              {saveMutation.isPending ? 'Saving...' : 'Save Payment Configuration'}
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {errorMessage && (
            <div className="rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {errorMessage}
            </div>
          )}

          <div className="rounded-md border border-slate-200 dark:border-[#1e2638] overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Code</TableHead>
                  <TableHead className="text-xs">Name</TableHead>
                  <TableHead className="text-xs">Legacy Enum</TableHead>
                  <TableHead className="text-xs">Priority</TableHead>
                  <TableHead className="text-xs">Enabled</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {catalog.map((cat) => {
                  const prev = existingMap.get(cat.id)
                  const local = draftState[cat.id]
                  const active = local?.isActive ?? prev?.isActive ?? false
                  const priority = local?.priority ?? prev?.priority ?? 100

                  return (
                    <TableRow key={cat.id}>
                      <TableCell className="text-xs font-mono font-semibold">
                        {cat.code}
                      </TableCell>
                      <TableCell className="text-xs">{cat.name}</TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-[10px]">
                          {cat.legacyEnumValue}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs w-28">
                        <Input
                          type="number"
                          className="h-8 text-xs"
                          min={1}
                          max={1000}
                          disabled={!canManage}
                          value={priority}
                          onChange={(e) =>
                            setDraftState((s) => ({
                              ...s,
                              [cat.id]: {
                                isActive: active,
                                priority: Number(e.target.value) || 100,
                              },
                            }))
                          }
                        />
                      </TableCell>
                      <TableCell className="text-xs">
                        <Switch
                          disabled={!canManage || !cat.isActive}
                          checked={active}
                          onCheckedChange={(checked) =>
                            setDraftState((s) => ({
                              ...s,
                              [cat.id]: {
                                isActive: checked,
                                priority,
                              },
                            }))
                          }
                        />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <PermissionGate permission="sales_channels.settings.update">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Add Custom Payment Method to Catalog</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2 text-xs">
            <Input
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              placeholder="CODE (e.g. TAMARA_BNPL)"
              className="w-48 h-8 text-xs"
            />
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Display Name (e.g. Tamara Split-Pay)"
              className="w-64 h-8 text-xs"
            />
            <Button
              size="sm"
              className="h-8 gap-1"
              disabled={!newCode.trim() || !newName.trim() || createCatalogMutation.isPending}
              onClick={() => createCatalogMutation.mutate()}
            >
              <Plus className="h-3.5 w-3.5" />
              Register Method
            </Button>
          </CardContent>
        </Card>
      </PermissionGate>
    </div>
  )
}

