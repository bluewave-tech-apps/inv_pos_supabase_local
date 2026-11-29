import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Layers, Receipt, Save } from 'lucide-react'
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
  label: string
  description: string
  type: 'boolean' | 'number' | 'string' | 'textarea' | 'select'
  options?: string[]
}

export const GROUP_FIELD_DEFINITIONS: Record<PosSettingGroup, SettingFieldDef[]> = {
  GENERAL: [
    {
      key: 'default_currency_code',
      label: 'Default POS Currency',
      description: 'Fallback ISO currency code for new registers and display.',
      type: 'string',
    },
    {
      key: 'require_customer_on_sale',
      label: 'Require Customer on Checkout',
      description: 'Block anonymous walk-in checkouts unless a customer profile is linked.',
      type: 'boolean',
    },
    {
      key: 'auto_logout_minutes',
      label: 'Inactivity Auto-Lock (Minutes)',
      description: 'Automatically lock cashier terminal screen after inactivity (0 disables).',
      type: 'number',
    },
    {
      key: 'pin_max_attempts',
      label: 'Max PIN Attempts Before Lockout',
      description: 'Lockout threshold for consecutive failed employee POS PIN entries.',
      type: 'number',
    },
    {
      key: 'pin_lockout_minutes',
      label: 'PIN Lockout Duration (Minutes)',
      description: 'Cooldown window after exceeding failed POS PIN attempts.',
      type: 'number',
    },
    {
      key: 'max_cashier_refund_amount',
      label: 'Max Cashier Refund Amount',
      description: 'Refund ceiling above which cashiers require supervisor REFUND_OVERRIDE.',
      type: 'number',
    },
    {
      key: 'max_refund_without_approval',
      label: 'Max Refund Without Approval',
      description: 'Global threshold forcing supervisor approval regardless of role.',
      type: 'number',
    },
  ],
  REGISTER: [
    {
      key: 'cash_variance_tolerance_amount',
      label: 'Cash Variance Tolerance Amount',
      description: 'Absolute variance allowed at register close without triggering variance approval.',
      type: 'number',
    },
    {
      key: 'require_blind_cash_count',
      label: 'Require Blind Cash Count',
      description: 'Hide expected cash balance from cashier during shift close counting.',
      type: 'boolean',
    },
    {
      key: 'require_denomination_breakdown',
      label: 'Require Denomination Breakdown',
      description: 'Force bill and coin quantity breakdown when closing cash registers.',
      type: 'boolean',
    },
    {
      key: 'allow_shared_store_registers',
      label: 'Allow Shared Store Registers',
      description: 'Allow pairing a single physical cash register with multiple terminals in the store.',
      type: 'boolean',
    },
  ],
  CHECKOUT: [
    {
      key: 'max_cashier_discount_percent',
      label: 'Max Cashier Discount (%)',
      description: 'Maximum line/cart discount % before requiring MANUAL_DISCOUNT approval.',
      type: 'number',
    },
    {
      key: 'require_price_list',
      label: 'Require Published Price List',
      description: 'Reject checkout items lacking an active published price list match.',
      type: 'boolean',
    },
    {
      key: 'allow_price_override',
      label: 'Allow Manual Price Override',
      description: 'Permit authorized supervisors to override unit prices at the till.',
      type: 'boolean',
    },
    {
      key: 'require_reason_on_discount',
      label: 'Require Reason for Manual Discounts',
      description: 'Enforce reason notes whenever a cashier applies a manual discount.',
      type: 'boolean',
    },
    {
      key: 'allow_suspended_carts',
      label: 'Enable Park / Suspend Cart',
      description: 'Allow holding open transactions and resuming across cashier shifts.',
      type: 'boolean',
    },
    {
      key: 'enable_barcode_auto_add',
      label: 'Barcode Auto-Add on Scan',
      description: 'Automatically increment line quantity when scanning an exact SKU/barcode.',
      type: 'boolean',
    },
    {
      key: 'rounding_increment',
      label: 'Cash Rounding Increment',
      description: 'Smallest denomination increment applied during cash settlement (0 = disabled).',
      type: 'number',
    },
  ],
  PAYMENT: [
    {
      key: 'allow_split_payments',
      label: 'Allow Split Tenders',
      description: 'Permit settling a single checkout across multiple payment methods.',
      type: 'boolean',
    },
    {
      key: 'max_payment_methods_per_sale',
      label: 'Max Payment Lines Per Checkout',
      description: 'Upper bound on distinct tender legs attached to a single checkout.',
      type: 'number',
    },
    {
      key: 'allow_over_tender_cash_only',
      label: 'Restrict Over-Tender Change to Cash',
      description: 'Block card/mobile wallet payments exceeding invoice balance.',
      type: 'boolean',
    },
    {
      key: 'require_reference_for_card',
      label: 'Require Auth Reference on Card',
      description: 'Enforce card authorization/RRN code entry before posting card payments.',
      type: 'boolean',
    },
    {
      key: 'gift_card_provider',
      label: 'Active Gift Card Adapter',
      description: 'Adapter key handling gift card balance inquiry, capture, and refunds.',
      type: 'string',
    },
  ],
  OFFLINE: [
    {
      key: 'max_offline_sale_amount',
      label: 'Max Offline Sale Amount',
      description: 'Single-ticket cap permitted while queued offline.',
      type: 'number',
    },
    {
      key: 'max_offline_queue_count',
      label: 'Max Queued Offline Operations',
      description: 'Maximum queued sales permitted per terminal before requiring sync.',
      type: 'number',
    },
    {
      key: 'max_offline_hours',
      label: 'Max Offline Window (Hours)',
      description: 'Duration threshold before offline queue flags stale sync warning.',
      type: 'number',
    },
    {
      key: 'sync_batch_size',
      label: 'Sync Replay Batch Size',
      description: 'Number of queued operations replayed per background batch.',
      type: 'number',
    },
  ],
  INVENTORY: [
    {
      key: 'return_window_days',
      label: 'Standard Return Window (Days)',
      description: 'Days from original invoice date allowed without REFUND_OVERRIDE approval.',
      type: 'number',
    },
    {
      key: 'quarantine_warehouse_id',
      label: 'Default Quarantine Warehouse ID',
      description: 'Target warehouse ID when terminal return policy is QUARANTINE_WAREHOUSE.',
      type: 'string',
    },
    {
      key: 'default_stock_check_mode',
      label: 'Stock Check Mode',
      description: 'Strict blocks insufficient sellable stock; Warn flags cashier prompt.',
      type: 'select',
      options: ['STRICT', 'WARN'],
    },
    {
      key: 'allow_cross_branch_warehouse_view',
      label: 'View Stock Across Sister Branches',
      description: 'Show read-only inventory availability from other branches during checkout.',
      type: 'boolean',
    },
  ],
  RECEIPT: [
    {
      key: 'receipt_header',
      label: 'Receipt Header Text',
      description: 'Printed at the top of thermal & A4 customer receipts.',
      type: 'textarea',
    },
    {
      key: 'receipt_footer',
      label: 'Receipt Footer & Return Policy Text',
      description: 'Printed below payment breakdown and barcode on receipts.',
      type: 'textarea',
    },
    {
      key: 'default_paper_size',
      label: 'Default Receipt Paper Size',
      description: 'Format selected for browser print preview and printer dispatch.',
      type: 'select',
      options: ['THERMAL_80MM', 'THERMAL_58MM', 'A4', 'A5'],
    },
    {
      key: 'show_cashier_name',
      label: 'Show Cashier Name on Receipt',
      description: 'Include active cashier employee name on printed receipts.',
      type: 'boolean',
    },
    {
      key: 'show_tax_breakdown',
      label: 'Show Tax Summary Breakdown',
      description: 'Print item-level and invoice-level tax totals explicitly.',
      type: 'boolean',
    },
    {
      key: 'auto_print_after_checkout',
      label: 'Auto-Print After Checkout',
      description: 'Trigger receipt print dialog automatically upon payment completion.',
      type: 'boolean',
    },
    {
      key: 'reprint_requires_manager',
      label: 'Require Manager Role for Reprint',
      description: 'Restrict duplicate receipt reprinting to supervisor permissions.',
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
      setSavedMsg(`Saved ${grp} settings at ${scopeType} level.`)
      qc.invalidateQueries({ queryKey: ['pos-effective-settings'] })
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.'),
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
            {title} — Inheritance Scope
          </CardTitle>
          <CardDescription>
            {subtitle} Hierarchy resolves Company → Branch → Store → Terminal.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Override Level</Label>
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
                <SelectItem value="COMPANY">Company Default (Root)</SelectItem>
                <SelectItem value="BRANCH">Branch Override</SelectItem>
                <SelectItem value="STORE">Store Override</SelectItem>
                <SelectItem value="TERMINAL">Terminal Override</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {scopeType === 'BRANCH' && (
            <div className="space-y-1.5">
              <Label>Target Branch</Label>
              <Select
                value={activeBranchId ?? ''}
                onValueChange={(v) => {
                  setSavedMsg(null)
                  setBranchId(v)
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select branch" />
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
              <Label>Target Store</Label>
              <Select
                value={activeStoreId ?? ''}
                onValueChange={(v) => {
                  setSavedMsg(null)
                  setStoreId(v)
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select store" />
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
              <Label>Target POS Terminal</Label>
              <Select
                value={activeTerminalId ?? ''}
                onValueChange={(v) => {
                  setSavedMsg(null)
                  setTerminalId(v)
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select terminal" />
                </SelectTrigger>
                <SelectContent>
                  {(hierarchy?.terminals ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.code} - {t.name}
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
        return (
          <Card key={grp}>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base">{grp} Policies</CardTitle>
                <CardDescription>
                  Effective resolved values at {scopeType} scope {isFetching ? '(Refreshing...)' : ''}
                </CardDescription>
              </div>
              <Button
                disabled={saveGroupMutation.isPending}
                onClick={() => saveGroupMutation.mutate(grp)}
              >
                <Save className="mr-1.5 h-4 w-4" />
                Save {grp} at {scopeType}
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
                        <span className="text-sm font-medium">{field.label}</span>
                        <Badge
                          variant={origin === scopeType ? 'default' : 'outline'}
                          className="text-[10px]"
                        >
                          {origin === 'SYSTEM_DEFAULT' ? 'System Default' : `From ${origin}`}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{field.description}</p>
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
                          <span className="text-xs font-mono">{val ? 'ON' : 'OFF'}</span>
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
                                {opt}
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
              Live Receipt Layout Preview
            </CardTitle>
            <CardDescription>
              Reflects live draft paper format, header/footer text, cashier visibility, and tax breakdown.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center overflow-x-auto bg-slate-100/70 dark:bg-slate-900/40 p-6 rounded-b-lg">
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
