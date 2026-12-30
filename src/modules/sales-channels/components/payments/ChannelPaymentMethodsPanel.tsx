import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { CreditCard, Plus, Save } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { inferEffectivePaymentMethodEnum } from '@/modules/pos/utils/pos-payment-methods'
import type { PaymentMethod } from '@/modules/pos/types/pos.types'
import {
  configureChannelPaymentMethodsServerFn,
  createPaymentMethodCatalogServerFn,
  getChannelPaymentMethodsWorkspaceServerFn,
  updatePaymentMethodCatalogServerFn,
} from '../../api/sales-channels-payments.api'
import {
  getLocalizedChannelName,
  translateChannelEnum,
} from '../../utils/sales-channels-i18n'

const LEGACY_ENUM_OPTIONS: PaymentMethod[] = [
  'CASH',
  'CARD',
  'MOBILE_WALLET',
  'BANK_TRANSFER',
  'STORE_CREDIT',
  'GIFT_CARD',
  'OTHER',
]

interface ChannelPaymentMethodsPanelProps {
  channelId: string
}

export function ChannelPaymentMethodsPanel({
  channelId,
}: ChannelPaymentMethodsPanelProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const { hasPermission } = useAuthorization()
  const canManage = hasPermission('sales_channels.payments.manage')

  const [draftState, setDraftState] = useState<
    Record<string, { isActive: boolean; priority: number }>
  >({})
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [newNameAr, setNewNameAr] = useState('')
  const [newLegacyEnum, setNewLegacyEnum] = useState<PaymentMethod>('OTHER')
  const [legacyEnumTouched, setLegacyEnumTouched] = useState(false)
  const [newRequiresRef, setNewRequiresRef] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['sales-channels', 'payments', channelId],
    queryFn: () => getChannelPaymentMethodsWorkspaceServerFn({ data: { channelId } }),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'payments', channelId] })
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'detail', channelId] })
    queryClient.invalidateQueries({ queryKey: ['pos-effective-payment-methods'] })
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
        err instanceof Error ? err.message : t('payments.errors.saveFailed')
      ),
  })

  const updateCatalogMutation = useMutation({
    mutationFn: (payload: {
      paymentMethodId: string
      legacyEnumValue?: PaymentMethod
      requiresReference?: boolean
    }) =>
      updatePaymentMethodCatalogServerFn({
        data: {
          channelId,
          ...payload,
        },
      }),
    onSuccess: () => {
      setErrorMessage(null)
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(
        err instanceof Error ? err.message : t('payments.errors.updateFailed')
      ),
  })

  const createCatalogMutation = useMutation({
    mutationFn: () =>
      createPaymentMethodCatalogServerFn({
        data: {
          channelId,
          code: newCode.trim().toUpperCase(),
          name: newName.trim(),
          nameAr: newNameAr.trim() || null,
          legacyEnumValue: newLegacyEnum,
          requiresReference: newRequiresRef,
          isActive: true,
        },
      }),
    onSuccess: () => {
      setErrorMessage(null)
      setNewCode('')
      setNewName('')
      setNewNameAr('')
      setNewLegacyEnum('OTHER')
      setLegacyEnumTouched(false)
      setNewRequiresRef(false)
      invalidate()
    },
    onError: (err) =>
      setErrorMessage(
        err instanceof Error ? err.message : t('payments.errors.createFailed')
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
              {t('payments.title')}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {t('payments.description')}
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
              {saveMutation.isPending
                ? t('payments.actions.saving')
                : t('payments.actions.saveConfig')}
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {errorMessage && (
            <div className="rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {errorMessage}
            </div>
          )}

          <div className="rounded-md border border-border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">{t('payments.columns.code')}</TableHead>
                  <TableHead className="text-xs">{t('payments.columns.name')}</TableHead>
                  <TableHead className="text-xs">{t('payments.columns.legacyEnum')}</TableHead>
                  <TableHead className="text-xs">{t('payments.columns.requiresReference')}</TableHead>
                  <TableHead className="text-xs">{t('fields.priority')}</TableHead>
                  <TableHead className="text-xs">{t('payments.columns.enabled')}</TableHead>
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
                      <TableCell className="text-xs">
                        {getLocalizedChannelName(cat, i18n.language)}
                      </TableCell>
                      <TableCell className="text-xs w-44">
                        {canManage ? (
                          <Select
                            value={cat.legacyEnumValue}
                            disabled={updateCatalogMutation.isPending}
                            onValueChange={(val) =>
                              updateCatalogMutation.mutate({
                                paymentMethodId: cat.id,
                                legacyEnumValue: val as PaymentMethod,
                              })
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {LEGACY_ENUM_OPTIONS.map((opt) => (
                                <SelectItem key={opt} value={opt} className="text-xs">
                                  {translateChannelEnum(t, 'paymentMethods', opt)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            {translateChannelEnum(t, 'paymentMethods', cat.legacyEnumValue)}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Switch
                          disabled={!canManage || updateCatalogMutation.isPending}
                          checked={Boolean(cat.requiresReference)}
                          onCheckedChange={(checked) =>
                            updateCatalogMutation.mutate({
                              paymentMethodId: cat.id,
                              requiresReference: checked,
                            })
                          }
                        />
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
            <CardTitle className="text-sm">{t('payments.addCatalog.title')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-3 text-xs">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t('payments.columns.code')}
              </Label>
              <Input
                value={newCode}
                onChange={(e) => {
                  const upper = e.target.value.toUpperCase()
                  setNewCode(upper)
                  if (!legacyEnumTouched) {
                    setNewLegacyEnum(inferEffectivePaymentMethodEnum(upper, 'OTHER'))
                  }
                }}
                placeholder={t('payments.addCatalog.codePlaceholder')}
                className="w-44 h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t('payments.columns.name')}
              </Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('payments.addCatalog.namePlaceholder')}
                className="w-52 h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t('payments.addCatalog.nameArPlaceholder')}
              </Label>
              <Input
                value={newNameAr}
                onChange={(e) => setNewNameAr(e.target.value)}
                placeholder={t('payments.addCatalog.nameArPlaceholder')}
                className="w-48 h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">
                {t('payments.addCatalog.legacyEnumLabel')}
              </Label>
              <Select
                value={newLegacyEnum}
                onValueChange={(val) => {
                  setLegacyEnumTouched(true)
                  setNewLegacyEnum(val as PaymentMethod)
                }}
              >
                <SelectTrigger className="w-40 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEGACY_ENUM_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt} className="text-xs">
                      {translateChannelEnum(t, 'paymentMethods', opt)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 h-8 px-1">
              <Switch
                id="catalog-requires-ref"
                checked={newRequiresRef}
                onCheckedChange={setNewRequiresRef}
              />
              <Label htmlFor="catalog-requires-ref" className="text-xs cursor-pointer">
                {t('payments.addCatalog.requiresReferenceLabel')}
              </Label>
            </div>
            <Button
              size="sm"
              className="h-8 gap-1"
              disabled={!newCode.trim() || !newName.trim() || createCatalogMutation.isPending}
              onClick={() => createCatalogMutation.mutate()}
            >
              <Plus className="h-3.5 w-3.5" />
              {t('payments.addCatalog.submitButton')}
            </Button>
          </CardContent>
        </Card>
      </PermissionGate>
    </div>
  )
}

