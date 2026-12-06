import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Layers, Receipt, Save } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Textarea } from '@/components/ui/textarea'
import {
  bulkUpsertPosSettingsServerFn,
  getPosSettingsHierarchyOptionsServerFn,
  resolveEffectivePosSettingsServerFn,
} from '../../api/pos-settings.api'
import { PosReceiptDocument } from '../receipt/PosReceiptDocument'
import type { PosSettingValue } from '../../services/pos-settings.service'
import type { PosSettingGroup, PosSettingScope } from '../../types/pos.types'

export interface SettingFieldDef {
  key: string
  labelKey: string
  descriptionKey: string
  type: 'boolean' | 'number' | 'string' | 'textarea' | 'select'
  options?: string[]
}

export const GROUP_FIELD_DEFINITIONS: Record<PosSettingGroup, SettingFieldDef[]> = {
  GENERAL: [
    {
      key: 'default_currency_code',
      labelKey: 'adminExt.settingsFields.default_currency_code.label',
      descriptionKey: 'adminExt.settingsFields.default_currency_code.description',
      type: 'string',
    },
    {
      key: 'require_customer_on_sale',
      labelKey: 'adminExt.settingsFields.require_customer_on_sale.label',
      descriptionKey: 'adminExt.settingsFields.require_customer_on_sale.description',
      type: 'boolean',
    },
    {
      key: 'auto_logout_minutes',
      labelKey: 'adminExt.settingsFields.auto_logout_minutes.label',
      descriptionKey: 'adminExt.settingsFields.auto_logout_minutes.description',
      type: 'number',
    },
    {
      key: 'pin_max_attempts',
      labelKey: 'adminExt.settingsFields.pin_max_attempts.label',
      descriptionKey: 'adminExt.settingsFields.pin_max_attempts.description',
      type: 'number',
    },
    {
      key: 'pin_lockout_minutes',
      labelKey: 'adminExt.settingsFields.pin_lockout_minutes.label',
      descriptionKey: 'adminExt.settingsFields.pin_lockout_minutes.description',
      type: 'number',
    },
    {
      key: 'max_cashier_refund_amount',
      labelKey: 'adminExt.settingsFields.max_cashier_refund_amount.label',
      descriptionKey: 'adminExt.settingsFields.max_cashier_refund_amount.description',
      type: 'number',
    },
    {
      key: 'max_refund_without_approval',
      labelKey: 'adminExt.settingsFields.max_refund_without_approval.label',
      descriptionKey: 'adminExt.settingsFields.max_refund_without_approval.description',
      type: 'number',
    },
  ],
  REGISTER: [
    {
      key: 'cash_variance_tolerance_amount',
      labelKey: 'adminExt.settingsFields.cash_variance_tolerance_amount.label',
      descriptionKey: 'adminExt.settingsFields.cash_variance_tolerance_amount.description',
      type: 'number',
    },
    {
      key: 'require_blind_cash_count',
      labelKey: 'adminExt.settingsFields.require_blind_cash_count.label',
      descriptionKey: 'adminExt.settingsFields.require_blind_cash_count.description',
      type: 'boolean',
    },
    {
      key: 'require_denomination_breakdown',
      labelKey: 'adminExt.settingsFields.require_denomination_breakdown.label',
      descriptionKey: 'adminExt.settingsFields.require_denomination_breakdown.description',
      type: 'boolean',
    },
    {
      key: 'allow_shared_store_registers',
      labelKey: 'adminExt.settingsFields.allow_shared_store_registers.label',
      descriptionKey: 'adminExt.settingsFields.allow_shared_store_registers.description',
      type: 'boolean',
    },
  ],
  CHECKOUT: [
    {
      key: 'max_cashier_discount_percent',
      labelKey: 'adminExt.settingsFields.max_cashier_discount_percent.label',
      descriptionKey: 'adminExt.settingsFields.max_cashier_discount_percent.description',
      type: 'number',
    },
    {
      key: 'require_price_list',
      labelKey: 'adminExt.settingsFields.require_price_list.label',
      descriptionKey: 'adminExt.settingsFields.require_price_list.description',
      type: 'boolean',
    },
    {
      key: 'allow_price_override',
      labelKey: 'adminExt.settingsFields.allow_price_override.label',
      descriptionKey: 'adminExt.settingsFields.allow_price_override.description',
      type: 'boolean',
    },
    {
      key: 'require_reason_on_discount',
      labelKey: 'adminExt.settingsFields.require_reason_on_discount.label',
      descriptionKey: 'adminExt.settingsFields.require_reason_on_discount.description',
      type: 'boolean',
    },
    {
      key: 'allow_suspended_carts',
      labelKey: 'adminExt.settingsFields.allow_suspended_carts.label',
      descriptionKey: 'adminExt.settingsFields.allow_suspended_carts.description',
      type: 'boolean',
    },
    {
      key: 'enable_barcode_auto_add',
      labelKey: 'adminExt.settingsFields.enable_barcode_auto_add.label',
      descriptionKey: 'adminExt.settingsFields.enable_barcode_auto_add.description',
      type: 'boolean',
    },
    {
      key: 'rounding_increment',
      labelKey: 'adminExt.settingsFields.rounding_increment.label',
      descriptionKey: 'adminExt.settingsFields.rounding_increment.description',
      type: 'number',
    },
  ],
  PAYMENT: [
    {
      key: 'allow_split_payments',
      labelKey: 'adminExt.settingsFields.allow_split_payments.label',
      descriptionKey: 'adminExt.settingsFields.allow_split_payments.description',
      type: 'boolean',
    },
    {
      key: 'max_payment_methods_per_sale',
      labelKey: 'adminExt.settingsFields.max_payment_methods_per_sale.label',
      descriptionKey: 'adminExt.settingsFields.max_payment_methods_per_sale.description',
      type: 'number',
    },
    {
      key: 'allow_over_tender_cash_only',
      labelKey: 'adminExt.settingsFields.allow_over_tender_cash_only.label',
      descriptionKey: 'adminExt.settingsFields.allow_over_tender_cash_only.description',
      type: 'boolean',
    },
    {
      key: 'require_reference_for_card',
      labelKey: 'adminExt.settingsFields.require_reference_for_card.label',
      descriptionKey: 'adminExt.settingsFields.require_reference_for_card.description',
      type: 'boolean',
    },
    {
      key: 'gift_card_provider',
      labelKey: 'adminExt.settingsFields.gift_card_provider.label',
      descriptionKey: 'adminExt.settingsFields.gift_card_provider.description',
      type: 'string',
    },
  ],
  OFFLINE: [
    {
      key: 'max_offline_sale_amount',
      labelKey: 'adminExt.settingsFields.max_offline_sale_amount.label',
      descriptionKey: 'adminExt.settingsFields.max_offline_sale_amount.description',
      type: 'number',
    },
    {
      key: 'max_offline_queue_count',
      labelKey: 'adminExt.settingsFields.max_offline_queue_count.label',
      descriptionKey: 'adminExt.settingsFields.max_offline_queue_count.description',
      type: 'number',
    },
    {
      key: 'max_offline_hours',
      labelKey: 'adminExt.settingsFields.max_offline_hours.label',
      descriptionKey: 'adminExt.settingsFields.max_offline_hours.description',
      type: 'number',
    },
    {
      key: 'sync_batch_size',
      labelKey: 'adminExt.settingsFields.sync_batch_size.label',
      descriptionKey: 'adminExt.settingsFields.sync_batch_size.description',
      type: 'number',
    },
  ],
  INVENTORY: [
    {
      key: 'return_window_days',
      labelKey: 'adminExt.settingsFields.return_window_days.label',
      descriptionKey: 'adminExt.settingsFields.return_window_days.description',
      type: 'number',
    },
    {
      key: 'quarantine_warehouse_id',
      labelKey: 'adminExt.settingsFields.quarantine_warehouse_id.label',
      descriptionKey: 'adminExt.settingsFields.quarantine_warehouse_id.description',
      type: 'string',
    },
    {
      key: 'default_stock_check_mode',
      labelKey: 'adminExt.settingsFields.default_stock_check_mode.label',
      descriptionKey: 'adminExt.settingsFields.default_stock_check_mode.description',
      type: 'select',
      options: ['STRICT', 'WARN'],
    },
    {
      key: 'allow_cross_branch_warehouse_view',
      labelKey: 'adminExt.settingsFields.allow_cross_branch_warehouse_view.label',
      descriptionKey: 'adminExt.settingsFields.allow_cross_branch_warehouse_view.description',
      type: 'boolean',
    },
  ],
  RECEIPT: [
    {
      key: 'receipt_header',
      labelKey: 'adminExt.settingsFields.receipt_header.label',
      descriptionKey: 'adminExt.settingsFields.receipt_header.description',
      type: 'textarea',
    },
    {
      key: 'receipt_footer',
      labelKey: 'adminExt.settingsFields.receipt_footer.label',
      descriptionKey: 'adminExt.settingsFields.receipt_footer.description',
      type: 'textarea',
    },
    {
      key: 'default_paper_size',
      labelKey: 'adminExt.settingsFields.default_paper_size.label',
      descriptionKey: 'adminExt.settingsFields.default_paper_size.description',
      type: 'select',
      options: ['THERMAL_80MM', 'THERMAL_58MM', 'A4', 'A5'],
    },
    {
      key: 'show_cashier_name',
      labelKey: 'adminExt.settingsFields.show_cashier_name.label',
      descriptionKey: 'adminExt.settingsFields.show_cashier_name.description',
      type: 'boolean',
    },
    {
      key: 'show_tax_breakdown',
      labelKey: 'adminExt.settingsFields.show_tax_breakdown.label',
      descriptionKey: 'adminExt.settingsFields.show_tax_breakdown.description',
      type: 'boolean',
    },
    {
      key: 'auto_print_after_checkout',
      labelKey: 'adminExt.settingsFields.auto_print_after_checkout.label',
      descriptionKey: 'adminExt.settingsFields.auto_print_after_checkout.description',
      type: 'boolean',
    },
    {
      key: 'reprint_requires_manager',
      labelKey: 'adminExt.settingsFields.reprint_requires_manager.label',
      descriptionKey: 'adminExt.settingsFields.reprint_requires_manager.description',
      type: 'boolean',
    },
  ],
}

export interface PosSettingsGroupPanelProps {
  groups: PosSettingGroup[]
  title: string
  subtitle: string
  showReceiptPreview?: boolean
}

export const PosSettingsGroupPanel: React.FC<PosSettingsGroupPanelProps> = ({
  groups,
  title,
  subtitle,
  showReceiptPreview = false,
}) => {
  const { t } = useTranslation('pos')
  const qc = useQueryClient()
  const [scopeType, setScopeType] = useState<PosSettingScope>('COMPANY')
  const [branchId, setBranchId] = useState<string>('')
  const [storeId, setStoreId] = useState<string>('')
  const [terminalId, setTerminalId] = useState<string>('')
  const [draftValues, setDraftValues] = useState<Record<string, PosSettingValue>>({})
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data: hierarchy } = useQuery({
    queryKey: ['pos-settings-hierarchy'],
    queryFn: () => getPosSettingsHierarchyOptionsServerFn(),
  })

  const activeBranchId = scopeType === 'BRANCH' ? branchId || hierarchy?.branches[0]?.id : undefined
  const activeStoreId = scopeType === 'STORE' ? storeId || hierarchy?.stores[0]?.id : undefined
  const activeTerminalId =
    scopeType === 'TERMINAL' ? terminalId || hierarchy?.terminals[0]?.id : undefined

  const { data: resolved, isFetching } = useQuery({
    queryKey: ['pos-effective-settings', scopeType, activeBranchId, activeStoreId, activeTerminalId],
    queryFn: () =>
      resolveEffectivePosSettingsServerFn({
        data: {
          branchId: activeBranchId,
          storeId: activeStoreId,
          posTerminalId: activeTerminalId,
        },
      }),
  })

  useEffect(() => {
    if (!resolved) return
    const flat: Record<string, PosSettingValue> = {}
    for (const grp of groups) {
      const grpVals = resolved.values[grp] ?? {}
      for (const [k, v] of Object.entries(grpVals)) {
        flat[`${grp}.${k}`] = v
      }
    }
    setDraftValues(flat)
  }, [resolved, groups])

  const saveGroupMutation = useMutation({
    mutationFn: async (grp: PosSettingGroup) => {
      const fields = GROUP_FIELD_DEFINITIONS[grp] ?? []
      const entries = fields.map((f) => {
        const raw = draftValues[`${grp}.${f.key}`]
        let parsedVal: PosSettingValue = raw ?? null
        if (f.type === 'number') {
          parsedVal = Number(raw ?? 0)
        } else if (f.type === 'boolean') {
          parsedVal = Boolean(raw)
        } else if (f.key === 'quarantine_warehouse_id' && (raw === '' || raw === undefined)) {
          parsedVal = null
        }
        return { settingKey: f.key, settingValue: parsedVal }
      })

      return await bulkUpsertPosSettingsServerFn({
        data: {
          scopeType,
          branchId: scopeType === 'BRANCH' ? activeBranchId ?? null : null,
          storeId: scopeType === 'STORE' ? activeStoreId ?? null : null,
          posTerminalId: scopeType === 'TERMINAL' ? activeTerminalId ?? null : null,
          settingGroup: grp,
          entries,
        },
      })
    },
    onSuccess: (_, grp) => {
      setErrorMsg(null)
      setSavedMsg(
        t('adminExt.settingsPanel.savedMsg', {
          group: t(`adminExt.settingsPanel.groups.${grp}`, { defaultValue: grp }),
          scope: t(`adminExt.settingsPanel.scopes.${scopeType}`, { defaultValue: scopeType }),
        })
      )
      qc.invalidateQueries({ queryKey: ['pos-effective-settings'] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : t('adminExt.settingsPanel.saveFailed')),
  })

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {errorMsg}
        </div>
      )}
      {savedMsg && (
        <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {savedMsg}
        </div>
      )}

      {/* Hierarchy Scope Selector */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="h-4 w-4 text-primary" />
            {t('adminExt.settingsPanel.scopeTitle', { title })}
          </CardTitle>
          <CardDescription>
            {t('adminExt.settingsPanel.scopeDescription', { subtitle })}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>{t('adminExt.settingsPanel.overrideLevel')}</Label>
            <Select
              value={scopeType}
              onValueChange={(v) => {
                setSavedMsg(null)
                setScopeType(v as PosSettingScope)
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="COMPANY">{t('adminExt.settingsPanel.scopeCompany')}</SelectItem>
                <SelectItem value="BRANCH">{t('adminExt.settingsPanel.scopeBranch')}</SelectItem>
                <SelectItem value="STORE">{t('adminExt.settingsPanel.scopeStore')}</SelectItem>
                <SelectItem value="TERMINAL">{t('adminExt.settingsPanel.scopeTerminal')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {scopeType === 'BRANCH' && (
            <div className="space-y-1.5">
              <Label>{t('adminExt.settingsPanel.targetBranch')}</Label>
              <Select
                value={activeBranchId ?? ''}
                onValueChange={(v) => {
                  setSavedMsg(null)
                  setBranchId(v)
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('adminExt.settingsPanel.selectBranch')} />
                </SelectTrigger>
                <SelectContent>
                  {(hierarchy?.branches ?? []).map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.code} - {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {scopeType === 'STORE' && (
            <div className="space-y-1.5">
              <Label>{t('adminExt.settingsPanel.targetStore')}</Label>
              <Select
                value={activeStoreId ?? ''}
                onValueChange={(v) => {
                  setSavedMsg(null)
                  setStoreId(v)
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('adminExt.settingsPanel.selectStore')} />
                </SelectTrigger>
                <SelectContent>
                  {(hierarchy?.stores ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.code} - {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {scopeType === 'TERMINAL' && (
            <div className="space-y-1.5">
              <Label>{t('adminExt.settingsPanel.targetTerminal')}</Label>
              <Select
                value={activeTerminalId ?? ''}
                onValueChange={(v) => {
                  setSavedMsg(null)
                  setTerminalId(v)
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('adminExt.settingsPanel.selectTerminal')} />
                </SelectTrigger>
                <SelectContent>
                  {(hierarchy?.terminals ?? []).map((term) => (
                    <SelectItem key={term.id} value={term.id}>
                      {term.code} - {term.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Group Settings Editors */}
      {groups.map((grp) => {
        const fields = GROUP_FIELD_DEFINITIONS[grp] ?? []
        const groupLabel = t(`adminExt.settingsPanel.groups.${grp}`, { defaultValue: grp })
        const scopeLabel = t(`adminExt.settingsPanel.scopes.${scopeType}`, { defaultValue: scopeType })
        return (
          <Card key={grp}>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base">
                  {t('adminExt.settingsPanel.groupPoliciesTitle', { group: groupLabel })}
                </CardTitle>
                <CardDescription>
                  {t('adminExt.settingsPanel.resolvedAtScope', {
                    scope: scopeLabel,
                    refreshing: isFetching ? ` ${t('adminExt.settingsPanel.refreshingSuffix')}` : '',
                  })}
                </CardDescription>
              </div>
              <Button
                disabled={saveGroupMutation.isPending}
                onClick={() => saveGroupMutation.mutate(grp)}
              >
                <Save className="me-1.5 h-4 w-4" />
                {t('adminExt.settingsPanel.saveGroupBtn', { group: groupLabel, scope: scopeLabel })}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {fields.map((field) => {
                const flatKey = `${grp}.${field.key}`
                const val = draftValues[flatKey]
                const origin = resolved?.entries[flatKey]?.sourceScope ?? 'SYSTEM_DEFAULT'

                return (
                  <div
                    key={flatKey}
                    className="grid grid-cols-1 items-center gap-4 rounded-md border p-3 md:grid-cols-12"
                  >
                    <div className="space-y-1 md:col-span-7">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{t(field.labelKey)}</span>
                        <Badge
                          variant={origin === scopeType ? 'default' : 'outline'}
                          className="text-[10px]"
                        >
                          {origin === 'SYSTEM_DEFAULT'
                            ? t('adminExt.settingsPanel.systemDefault')
                            : t('adminExt.settingsPanel.fromScope', {
                                scope: t(`adminExt.settingsPanel.scopes.${origin}`, { defaultValue: origin }),
                              })}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{t(field.descriptionKey)}</p>
                    </div>
                    <div className="md:col-span-5">
                      {field.type === 'boolean' && (
                        <div className="flex items-center justify-end gap-2">
                          <Switch
                            checked={Boolean(val)}
                            onCheckedChange={(checked) =>
                              setDraftValues((prev) => ({ ...prev, [flatKey]: checked }))
                            }
                          />
                          <span className="text-xs font-mono">
                            {val ? t('adminExt.settingsPanel.toggleOn') : t('adminExt.settingsPanel.toggleOff')}
                          </span>
                        </div>
                      )}
                      {field.type === 'number' && (
                        <Input
                          type="number"
                          value={val !== null && val !== undefined ? String(val) : '0'}
                          onChange={(e) =>
                            setDraftValues((prev) => ({ ...prev, [flatKey]: e.target.value }))
                          }
                        />
                      )}
                      {field.type === 'string' && (
                        <Input
                          value={val !== null && val !== undefined ? String(val) : ''}
                          onChange={(e) =>
                            setDraftValues((prev) => ({ ...prev, [flatKey]: e.target.value }))
                          }
                        />
                      )}
                      {field.type === 'textarea' && (
                        <Textarea
                          rows={2}
                          value={val !== null && val !== undefined ? String(val) : ''}
                          onChange={(e) =>
                            setDraftValues((prev) => ({ ...prev, [flatKey]: e.target.value }))
                          }
                        />
                      )}
                      {field.type === 'select' && (
                        <Select
                          value={val ? String(val) : field.options?.[0] ?? ''}
                          onValueChange={(next) =>
                            setDraftValues((prev) => ({ ...prev, [flatKey]: next }))
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(field.options ?? []).map((opt) => (
                              <SelectItem key={opt} value={opt}>
                                {t(`adminExt.settingsPanel.selectOptions.${opt}`, { defaultValue: opt })}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        )
      })}

      {showReceiptPreview && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Receipt className="h-4 w-4 text-primary" />
              {t('adminExt.settingsPanel.receiptPreviewTitle')}
            </CardTitle>
            <CardDescription>
              {t('adminExt.settingsPanel.receiptPreviewDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center overflow-x-auto bg-muted/70 p-6 rounded-b-lg">
            <PosReceiptDocument
              paperSize={
                (String(draftValues['RECEIPT.default_paper_size'] ?? 'THERMAL_80MM') as
                  | 'THERMAL_80MM'
                  | 'THERMAL_58MM'
                  | 'A4'
                  | 'A5')
              }
              showCashierNameOverride={Boolean(draftValues['RECEIPT.show_cashier_name'] ?? true)}
              showTaxBreakdownOverride={Boolean(draftValues['RECEIPT.show_tax_breakdown'] ?? true)}
              receipt={{
                receiptNumber: 'POS-TERM1-2026-000128',
                companyName: 'APEX RETAIL GROUP',
                companyTaxNumber: '300123456789003',
                companyRegistrationNumber: 'CR-403012345',
                branchName: 'Suez Branch',
                branchPhone: '+20 100 000 0000',
                cashierName: 'Amira N.',
                terminalCode: 'POS_SUEZ_TERM_1',
                receiptHeader: String(draftValues['RECEIPT.receipt_header'] ?? ''),
                receiptFooter: String(draftValues['RECEIPT.receipt_footer'] ?? ''),
                date: new Date().toISOString(),
                currency: { code: 'EGP', symbol: 'EGP', decimalPlaces: 2 },
                paymentStatus: 'PAID',
                lines: [
                  {
                    name: 'Sample Espresso Roast 250g',
                    sku: 'SKU-ESP-250',
                    uom: 'PCS',
                    qty: '2',
                    price: '125.00',
                    discount: '20.00',
                    tax: '32.20',
                    taxRatePercent: '14',
                    total: '230.00',
                  },
                ],
                subtotal: '250.00',
                discount: '20.00',
                tax: '32.20',
                total: '262.20',
                paidAmount: '300.00',
                payments: [{ method: 'CASH', amount: '300.00' }],
                changeDue: '37.80',
                qrCodeData: 'INV:POS-TERM1-2026-000128|TOT:262.20|DT:2026-11-29T00:00:00Z',
              }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
