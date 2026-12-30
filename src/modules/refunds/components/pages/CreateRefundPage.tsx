import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import i18n from '@/lib/i18n'
import { useTranslation } from 'react-i18next'
import Decimal from 'decimal.js'
import {
  AlertTriangle,
  ArrowLeft,
  CheckSquare,
  Eraser,
  FileSearch,
  Plus,
  Receipt,
  Save,
  Send,
  Trash2,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NumberStepperInput } from '@/components/ui/number-stepper-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import {
  useCreateRefund,
  useEligibleInvoiceLookup,
  usePreviewRefundEvaluation,
  useRefundFormOptions,
  useRefundReasons,
  useSearchEligibleInvoices,
} from '../../api/useRefunds'
import {
  AssignedApproverInputSchema,
  RefundTypeSchema,
} from '../../schemas/refund.schema'
import { useRefundDraftStore } from '../../stores/refund-draft.store'
import type {
  RefundReasonDTO,
  RefundType,
  ReturnProductCondition,
} from '../../types/refund.types'
import { RefundApproverSelector } from '../blocks/RefundApproverSelector'
import { RefundCalculationSummary } from '../blocks/RefundCalculationSummary'
import { RefundPolicyStatusCard } from '../blocks/RefundPolicyStatusCard'
import { RefundReasonSelector } from '../blocks/RefundReasonSelector'

const CONDITION_OPTIONS: ReturnProductCondition[] = [
  'GOOD',
  'DAMAGED',
  'DEFECTIVE',
  'QUARANTINE',
  'EXPIRED',
  'MISSING_PARTS',
]

const REFUND_TYPE_OPTIONS: RefundType[] = [
  'PARTIAL_REFUND',
  'FULL_REFUND',
  'QUANTITY_REFUND',
  'EXCHANGE',
  'DEFECTIVE_RETURN',
  'REFUND_WITHOUT_RETURN',
  'ORDER_CANCELLATION',
]

interface ManualLineDraft {
  id: string
  productId: string
  variantId: string | null
  inventoryItemId: string
  unitId: string
  quantity: string
  manualUnitPrice: string
  condition: ReturnProductCondition
}

const CreateRefundFormSchema = z
  .object({
    refundType: RefundTypeSchema,
    reasonId: z.string(),
    notes: z.string().max(2000),
    isWithoutInvoice: z.boolean(),
    branchId: z.string(),
    salesOrderId: z.string(),
    hasPolicyOverride: z.boolean(),
    overrideReason: z.string().max(1000),
    assignedApprovers: z.array(AssignedApproverInputSchema),
  })
  .superRefine((val, ctx) => {
    if (val.hasPolicyOverride && !val.overrideReason.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['overrideReason'],
        message: i18n.t(
          'refunds:errors.overrideRequiredZod',
          'Override justification is required when Policy Override is enabled.',
        ),
      })
    }
  })

type CreateRefundFormValues = z.infer<typeof CreateRefundFormSchema>

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

export function CreateRefundPage() {
  const { t, i18n } = useTranslation('refunds')
  const isAr = i18n.language === 'ar'
  const navigate = useNavigate()

  const [searchQuery, setSearchQuery] = useState('')
  const [lookupKey, setLookupKey] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [selectedReasonObj, setSelectedReasonObj] = useState<RefundReasonDTO | null>(null)
  const [manualLines, setManualLines] = useState<ManualLineDraft[]>([
    {
      id: 'man-1',
      productId: '',
      variantId: null,
      inventoryItemId: '',
      unitId: '1',
      quantity: '1',
      manualUnitPrice: '0.00',
      condition: 'GOOD',
    },
  ])

  const {
    branchId: storeBranchId,
    refundType,
    reasonId,
    notes,
    isWithoutInvoice,
    hasPolicyOverride,
    overrideReason,
    assignedApprovers,
    lines,
    setBranchId,
    setRefundType,
    setReasonId,
    setNotes,
    setIsWithoutInvoice,
    setPolicyOverride,
    setSalesInvoice,
    updateLineQuantity,
    updateLineCondition,
    selectAllLines,
    clearLineQuantities,
    setAssignedApprover,
    clearAssignedApprovers,
    reset,
  } = useRefundDraftStore()

  const form = useForm<CreateRefundFormValues>({
    resolver: zodResolver(CreateRefundFormSchema),
    defaultValues: {
      refundType,
      reasonId,
      notes,
      isWithoutInvoice,
      branchId: storeBranchId,
      salesOrderId: '',
      hasPolicyOverride,
      overrideReason,
      assignedApprovers,
    },
  })

  const {
    control,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = form

  const watchedSalesOrderId = watch('salesOrderId')

  // Queries
  const { data: invoice, isFetching, error: lookupError } = useEligibleInvoiceLookup(lookupKey)
  const { data: recentInvoices } = useSearchEligibleInvoices('', !isWithoutInvoice)
  const { data: formOptions } = useRefundFormOptions('', isWithoutInvoice)
  const { data: reasons } = useRefundReasons()
  const createRefund = useCreateRefund()

  // Sync selected reason object when store reasonId or reasons list updates
  useEffect(() => {
    if (!reasonId) {
      setSelectedReasonObj(null)
      return
    }
    const found = ((reasons ?? []) as RefundReasonDTO[]).find((r) => String(r.id) === reasonId)
    if (found) setSelectedReasonObj(found)
  }, [reasonId, reasons])

  // Populate default branch in Without-Invoice mode
  useEffect(() => {
    if (isWithoutInvoice && !storeBranchId && formOptions?.branches?.length) {
      const firstBranch = formOptions.branches[0].id
      setBranchId(firstBranch)
      setValue('branchId', firstBranch)
    }
  }, [isWithoutInvoice, storeBranchId, formOptions, setBranchId, setValue])

  // Populate invoice lines into Zustand store when invoice is resolved
  useEffect(() => {
    if (invoice) {
      setSalesInvoice(
        invoice.id,
        invoice.branchId,
        invoice.lines.map((l) => ({
          salesItemId: l.salesItemId,
          productId: l.productId,
          variantId: l.variantId,
          inventoryItemId: l.inventoryItemId,
          unitId: l.unitId,
          productName: l.productName,
          sku: l.sku,
          maxQuantity: l.remainingRefundableQuantity,
          quantity: '0',
          unitPrice: l.unitPrice,
          condition: 'GOOD' as ReturnProductCondition,
        })),
      )
      setValue('branchId', invoice.branchId)
      setValue('assignedApprovers', [])
    }
  }, [invoice, setSalesInvoice, setValue])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)
    if (searchQuery.trim()) {
      setLookupKey(searchQuery.trim())
    }
  }

  const selectedLines = useMemo(
    () => lines.filter((l) => Number(l.quantity) > 0),
    [lines],
  )

  const validManualLines = useMemo(
    () =>
      manualLines.filter(
        (m) => m.productId.trim() && m.inventoryItemId.trim() && Number(m.quantity) > 0,
      ),
    [manualLines],
  )

  const activeBranchId = isWithoutInvoice ? storeBranchId : (invoice?.branchId ?? storeBranchId)

  // Live debounced evaluation payload
  const previewPayload = useMemo(() => {
    if (!activeBranchId) return null
    const items = isWithoutInvoice
      ? validManualLines.map((m) => ({
          productId: m.productId,
          variantId: m.variantId,
          inventoryItemId: m.inventoryItemId,
          unitId: m.unitId || '1',
          quantity: m.quantity,
          manualUnitPrice: m.manualUnitPrice || '0.00',
        }))
      : selectedLines.map((l) => ({
          salesItemId: l.salesItemId,
          productId: l.productId,
          variantId: l.variantId,
          inventoryItemId: l.inventoryItemId,
          unitId: l.unitId,
          quantity: l.quantity,
        }))

    return {
      salesInvoiceId: isWithoutInvoice ? null : (invoice?.id ?? null),
      branchId: activeBranchId,
      refundType,
      reasonId: reasonId || null,
      isWithoutInvoice,
      hasPolicyOverride,
      overrideReason: overrideReason || null,
      items,
    }
  }, [
    activeBranchId,
    isWithoutInvoice,
    validManualLines,
    selectedLines,
    invoice?.id,
    refundType,
    reasonId,
    hasPolicyOverride,
    overrideReason,
  ])

  const debouncedPreviewPayload = useDebouncedValue(previewPayload, 250)
  const { data: preview, isFetching: isPreviewFetching } = usePreviewRefundEvaluation(
    debouncedPreviewPayload,
    Boolean(debouncedPreviewPayload),
  )

  // Clear stale assigned approvers if policy switches back to auto-approved
  useEffect(() => {
    if (preview && !preview.policy.requiresApproval && assignedApprovers.length > 0) {
      clearAssignedApprovers()
      setValue('assignedApprovers', [])
    }
  }, [preview, assignedApprovers.length, clearAssignedApprovers, setValue])

  const invoiceComboboxOptions: ComboboxOption[] = useMemo(() => {
    return (recentInvoices ?? []).map((inv) => ({
      value: inv.invoiceNumber,
      label: inv.invoiceNumber,
      subLabel: `${inv.customerName || t('fields.walkInCustomer', 'Walk-in Customer')} • ${new Date(inv.invoiceDate).toLocaleDateString()} • ${inv.branchName || ''}`,
      badge: `${inv.grandTotal} ${inv.currencyCode}`,
      keywords: [inv.invoiceNumber, inv.customerName ?? '', inv.branchName ?? ''],
    }))
  }, [recentInvoices, t])

  const branchComboboxOptions: ComboboxOption[] = useMemo(() => {
    return (formOptions?.branches ?? []).map((b) => ({
      value: b.id,
      label: b.name,
      subLabel: b.code,
      keywords: [b.name, b.code],
    }))
  }, [formOptions?.branches])

  const inventoryComboboxOptions: ComboboxOption[] = useMemo(() => {
    return (formOptions?.inventoryItems ?? []).map((item) => ({
      value: item.inventoryItemId,
      label: item.productName,
      subLabel: `${item.sku} • ${item.defaultUnitName}`,
      badge: item.defaultPrice !== '0.00' ? item.defaultPrice : undefined,
      keywords: [item.productName, item.sku, item.inventoryItemId],
    }))
  }, [formOptions?.inventoryItems])

  const inventoryItemMap = useMemo(() => {
    return new Map((formOptions?.inventoryItems ?? []).map((i) => [i.inventoryItemId, i]))
  }, [formOptions?.inventoryItems])

  const requiresPhysicalReturnConflict = Boolean(
    refundType === 'REFUND_WITHOUT_RETURN' &&
      selectedReasonObj?.requiresPhysicalReturn &&
      !hasPolicyOverride,
  )

  const handleSubmitAction = async (submitImmediately: boolean) => {
    setSubmitError(null)
    clearErrors()

    if (hasPolicyOverride && !overrideReason.trim()) {
      setError('overrideReason', {
        type: 'manual',
        message: t(
          'errors.overrideReasonRequired',
          'Policy override justification is required.',
        ),
      })
      return
    }

    if (submitImmediately) {
      if (!reasonId.trim()) {
        setError('reasonId', {
          type: 'manual',
          message: t(
            'errors.reasonRequiredOnSubmit',
            'Please select a valid Refund Reason before submitting.',
          ),
        })
        return
      }

      if (requiresPhysicalReturnConflict) {
        setSubmitError(
          t(
            'errors.reasonRequiresReturnConflict',
            'The selected Refund Reason requires physical return. Change Refund Type or apply an authorized Policy Override.',
          ),
        )
        return
      }

      if (preview?.policy.requiresApproval) {
        const levelsNeeded = Math.max(1, preview.policy.approvalLevelsRequired)
        const assignedMap = new Map(
          assignedApprovers.map((a) => [a.approvalLevel, a.approverEmployeeId]),
        )
        for (let lvl = 1; lvl <= levelsNeeded; lvl++) {
          if (!assignedMap.get(lvl)) {
            setError('assignedApprovers', {
              type: 'manual',
              message: t(
                'errors.approverRequiredPerLevel',
                'Please assign an authorized approver for all required approval levels.',
              ),
            })
            return
          }
        }
      }
    }

    if (isWithoutInvoice) {
      if (!activeBranchId || validManualLines.length === 0) {
        setSubmitError(
          t(
            'errors.manualExceptionRequired',
            'Branch and at least one valid product line with quantity > 0 are required.',
          ),
        )
        return
      }
      try {
        const created = await createRefund.mutateAsync({
          salesInvoiceId: null,
          salesOrderId: watchedSalesOrderId.trim() || null,
          branchId: activeBranchId,
          refundSource: 'MANAGEMENT',
          refundType,
          reasonId: reasonId || null,
          isWithoutInvoice: true,
          notes: notes || null,
          policyOverrideApplied: hasPolicyOverride,
          policyOverrideReason: hasPolicyOverride ? overrideReason : null,
          submitImmediately,
          idempotencyKey: `mgmt-noinv-${Date.now()}`,
          assignedApprovers:
            submitImmediately && preview?.policy.requiresApproval ? assignedApprovers : undefined,
          items: validManualLines.map((m) => ({
            productId: m.productId,
            variantId: m.variantId,
            inventoryItemId: m.inventoryItemId,
            unitId: m.unitId || '1',
            quantity: m.quantity,
            manualUnitPrice: m.manualUnitPrice || '0.0000',
            condition: m.condition,
            reasonId: reasonId || null,
          })),
        })
        reset()
        void navigate({ to: '/refunds/$refundId', params: { refundId: created.id } })
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : t('errors.createFailed', 'Failed to create refund'))
      }
      return
    }

    if (!invoice || selectedLines.length === 0) {
      setSubmitError(
        t('errors.selectAtLeastOneItem', 'Select at least one item quantity to refund.'),
      )
      return
    }

    try {
      const created = await createRefund.mutateAsync({
        salesInvoiceId: invoice.id,
        salesOrderId: watchedSalesOrderId.trim() || null,
        branchId: invoice.branchId,
        customerId: invoice.customerId,
        refundSource: 'MANAGEMENT',
        refundType,
        reasonId: reasonId || null,
        isWithoutInvoice: false,
        notes: notes || null,
        policyOverrideApplied: hasPolicyOverride,
        policyOverrideReason: hasPolicyOverride ? overrideReason : null,
        submitImmediately,
        idempotencyKey: `mgmt-${invoice.id}-${Date.now()}`,
        assignedApprovers:
          submitImmediately && preview?.policy.requiresApproval ? assignedApprovers : undefined,
        items: selectedLines.map((l) => ({
          salesItemId: l.salesItemId,
          productId: l.productId,
          variantId: l.variantId,
          inventoryItemId: l.inventoryItemId,
          unitId: l.unitId,
          quantity: l.quantity,
          condition: l.condition,
          reasonId: reasonId || null,
        })),
      })
      reset()
      void navigate({ to: '/refunds/$refundId', params: { refundId: created.id } })
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create refund')
    }
  }

  const addManualLine = () => {
    setManualLines((prev) => [
      ...prev,
      {
        id: `man-${Date.now()}`,
        productId: '',
        variantId: null,
        inventoryItemId: '',
        unitId: '1',
        quantity: '1',
        manualUnitPrice: '0.00',
        condition: 'GOOD',
      },
    ])
  }

  const removeManualLine = (id: string) => {
    setManualLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev))
  }

  const previewCalc = preview?.calculation ?? {
    subtotal: '0.0000',
    discountAmount: '0.0000',
    promotionClawbackAmount: '0.0000',
    taxAmount: '0.0000',
    totalAmount: '0.0000',
  }

  const currencyCode = isWithoutInvoice ? 'EGP' : (invoice?.currencyCode ?? 'EGP')
  const hasReadyLines = isWithoutInvoice ? validManualLines.length > 0 : Boolean(invoice && selectedLines.length > 0)
  const canSubmitForm =
    !createRefund.isPending &&
    hasReadyLines &&
    Boolean(activeBranchId) &&
    !requiresPhysicalReturnConflict

  return (
    <div className="space-y-6" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/refunds">
              <ArrowLeft className="h-4 w-4 me-1.5 rtl:rotate-180" />
              {t('actions.backToList', 'Back to Refunds')}
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {t('pages.createTitle', 'Create Refund Request')}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t(
                'pages.createSubtitle',
                'Lookup an eligible invoice to calculate historical line refunds, pro-rated discounts, and policy gates.',
              )}
            </p>
          </div>
        </div>
        <Badge variant={isWithoutInvoice ? 'warning' : 'info'}>
          {isWithoutInvoice
            ? t('badges.withoutInvoiceMode', 'Exception: Without Invoice')
            : t('badges.invoiceBackedMode', 'Invoice-Backed Refund')}
        </Badge>
      </div>

      {/* Step 1: Original Invoice Lookup or Exception Mode */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 space-y-0">
          <CardTitle className="text-base flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary" />
            {t('steps.lookupInvoice', '1. Find Original Invoice')}
          </CardTitle>
          <div className="flex items-center gap-2.5">
            <Switch
              id="without-invoice-switch"
              checked={isWithoutInvoice}
              onCheckedChange={(checked) => {
                setIsWithoutInvoice(checked)
                setValue('isWithoutInvoice', checked)
                clearErrors()
                setSubmitError(null)
              }}
            />
            <Label htmlFor="without-invoice-switch" className="text-xs font-medium cursor-pointer">
              {t('fields.withoutInvoiceException', 'Without-Invoice Exception')}
            </Label>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!isWithoutInvoice ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {t('fields.recentInvoices', 'Quick Select Recent Eligible Invoice')}
                  </Label>
                  <Combobox
                    options={invoiceComboboxOptions}
                    value={invoice?.invoiceNumber ?? ''}
                    onChange={(invNumber) => {
                      if (!invNumber) return
                      setSearchQuery(invNumber)
                      setLookupKey(invNumber)
                      setSubmitError(null)
                    }}
                    placeholder={t(
                      'placeholders.pickRecentInvoice',
                      'Browse recent invoices with refundable items...',
                    )}
                    searchPlaceholder={t(
                      'placeholders.searchRecentInvoice',
                      'Search by invoice # or customer name...',
                    )}
                    emptyText={t('placeholders.noEligibleInvoices', 'No eligible invoices found.')}
                  />
                </div>

                <form onSubmit={handleSearch} className="space-y-1.5">
                  <Label htmlFor="invoice-lookup-input" className="text-xs">
                    {t('fields.directLookup', 'Or Enter Invoice # / Scan Barcode')}
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="invoice-lookup-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t(
                        'placeholders.invoiceSearch',
                        'Enter invoice ID or number (e.g. POS-...)',
                      )}
                      className="flex-1 font-mono"
                    />
                    <Button type="submit" disabled={isFetching || !searchQuery.trim()}>
                      <FileSearch className="h-4 w-4 me-2" />
                      {t('actions.lookupInvoice', 'Lookup Invoice')}
                    </Button>
                  </div>
                </form>
              </div>

              {lookupError && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    {lookupError instanceof Error
                      ? lookupError.message
                      : t('errors.invoiceNotFound', 'Invoice not found')}
                  </AlertDescription>
                </Alert>
              )}

              {invoice && (
                <div className="rounded-lg border border-border bg-surface-subtle/70 p-3 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block">
                      {t('fields.invoiceNumber', 'Original Invoice')}
                    </span>
                    <span className="font-mono font-semibold text-amber-500">
                      {invoice.invoiceNumber}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      {t('fields.customer', 'Customer')}
                    </span>
                    <span className="font-medium">
                      {invoice.customerName ?? t('fields.walkInCustomer', 'Walk-in Customer')}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      {t('fields.invoiceDate', 'Invoice Date')}
                    </span>
                    <span className="font-mono">
                      {new Date(invoice.invoiceDate).toLocaleDateString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      {t('fields.grandTotal', 'Original Total')}
                    </span>
                    <span className="font-mono font-semibold">
                      {Number(invoice.grandTotal).toFixed(2)} {invoice.currencyCode}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">
                      {t('fields.alreadyRefunded', 'Already Refunded')}
                    </span>
                    <span className="font-mono">
                      {Number(invoice.alreadyRefundedTotal).toFixed(2)} {invoice.currencyCode}
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>
                  {t('warnings.withoutInvoiceTitle', 'Without-Invoice Exception Active')}
                </AlertTitle>
                <AlertDescription>
                  {t(
                    'warnings.withoutInvoiceNotice',
                    'Without-invoice refunds require `refunds.exception.without_invoice` permission and mandatory supervisor approval.',
                  )}
                </AlertDescription>
              </Alert>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {t('fields.branch', 'Branch')}
                    <span className="text-destructive ms-1">*</span>
                  </Label>
                  <Combobox
                    options={branchComboboxOptions}
                    value={activeBranchId}
                    onChange={(bId) => {
                      setBranchId(bId)
                      setValue('branchId', bId)
                      clearAssignedApprovers()
                      setValue('assignedApprovers', [])
                    }}
                    placeholder={t('placeholders.selectBranch', 'Select branch...')}
                    searchPlaceholder={t('placeholders.searchBranch', 'Search branch...')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {t('fields.salesOrderId', 'Sales Order ID (optional)')}
                  </Label>
                  <Controller
                    control={control}
                    name="salesOrderId"
                    render={({ field }) => (
                      <Input
                        {...field}
                        placeholder={t(
                          'placeholders.salesOrderId',
                          'Optional order reference...',
                        )}
                      />
                    )}
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Two-Column Content */}
      {(isWithoutInvoice || invoice) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-6">
            {/* Return Window Alert */}
            {!isWithoutInvoice && invoice && !invoice.withinReturnWindow && (
              <Alert variant="warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>
                  {t(
                    'warnings.windowExceeded',
                    'Return Window Exceeded ({{days}} / {{max}} days)',
                    {
                      days: invoice.daysSinceInvoice,
                      max: invoice.maxReturnDays,
                    },
                  )}
                </AlertTitle>
                <AlertDescription>
                  {t(
                    'warnings.overrideRequired',
                    'Enable Policy Override below and enter a supervisor justification to proceed.',
                  )}
                </AlertDescription>
              </Alert>
            )}

            {/* Step 2: Items Selection */}
            {isWithoutInvoice ? (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {t('steps.manualLines', '2. Exception Item Entries')}
                  </CardTitle>
                  <Button type="button" variant="outline" size="sm" onClick={addManualLine}>
                    <Plus className="h-3.5 w-3.5 me-1.5" />
                    {t('actions.addLine', 'Add Item')}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                  {manualLines.map((ml, index) => (
                    <div
                      key={ml.id}
                      className="rounded-lg border border-border p-3 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">
                          {t('labels.lineNumber', 'Item #{{num}}', { num: index + 1 })}
                        </span>
                        {manualLines.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 text-destructive hover:text-destructive"
                            onClick={() => removeManualLine(ml.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 me-1" />
                            {t('actions.remove', 'Remove')}
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="sm:col-span-2 space-y-1.5">
                          <Label className="text-xs">
                            {t('fields.product', 'Product / Inventory Item')}
                            <span className="text-destructive ms-1">*</span>
                          </Label>
                          <Combobox
                            options={inventoryComboboxOptions}
                            value={ml.inventoryItemId}
                            onChange={(invItemId) => {
                              const picked = inventoryItemMap.get(invItemId)
                              setManualLines((prev) =>
                                prev.map((x) =>
                                  x.id === ml.id
                                    ? {
                                        ...x,
                                        inventoryItemId: invItemId,
                                        productId: picked?.productId ?? '',
                                        variantId: picked?.variantId ?? null,
                                        unitId: picked?.defaultUnitId ?? '1',
                                        manualUnitPrice:
                                          picked?.defaultPrice && picked.defaultPrice !== '0.00'
                                            ? picked.defaultPrice
                                            : x.manualUnitPrice,
                                      }
                                    : x,
                                ),
                              )
                            }}
                            placeholder={t(
                              'placeholders.selectProduct',
                              'Search product by name or SKU...',
                            )}
                            searchPlaceholder={t(
                              'placeholders.searchProduct',
                              'Type product name or SKU...',
                            )}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs">{t('fields.returnQty', 'Return Qty')}</Label>
                          <NumberStepperInput
                            value={ml.quantity}
                            min={0.01}
                            step={1}
                            liveChange
                            onChange={(val) =>
                              setManualLines((prev) =>
                                prev.map((x) => (x.id === ml.id ? { ...x, quantity: val } : x)),
                              )
                            }
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs">
                            {t('fields.manualUnitPrice', 'Unit Price')}
                          </Label>
                          <NumberStepperInput
                            value={ml.manualUnitPrice}
                            min={0}
                            step={1}
                            precision={2}
                            liveChange
                            onChange={(val) =>
                              setManualLines((prev) =>
                                prev.map((x) =>
                                  x.id === ml.id ? { ...x, manualUnitPrice: val } : x,
                                ),
                              )
                            }
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1.5">
                          <Label className="text-xs">{t('fields.condition', 'Condition')}</Label>
                          <Select
                            value={ml.condition}
                            onValueChange={(val) =>
                              setManualLines((prev) =>
                                prev.map((x) =>
                                  x.id === ml.id
                                    ? { ...x, condition: val as ReturnProductCondition }
                                    : x,
                                ),
                              )
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {CONDITION_OPTIONS.map((cond) => (
                                <SelectItem key={cond} value={cond}>
                                  {t(`conditions.${cond}`, cond)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : (
              invoice && (
                <Card>
                  <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base">
                      {t('steps.selectLines', '2. Select Return Quantities')} —{' '}
                      <span className="font-mono text-amber-500">{invoice.invoiceNumber}</span>
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={selectAllLines}
                      >
                        <CheckSquare className="h-3.5 w-3.5 me-1.5" />
                        {t('actions.returnFullInvoice', 'Return Full Invoice')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={clearLineQuantities}
                      >
                        <Eraser className="h-3.5 w-3.5 me-1.5" />
                        {t('actions.clearQuantities', 'Clear')}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0 overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('fields.product', 'Product')}</TableHead>
                          <TableHead>{t('fields.soldQty', 'Sold')}</TableHead>
                          <TableHead>{t('fields.refundableQty', 'Remaining')}</TableHead>
                          <TableHead>{t('fields.unitPrice', 'Hist. Price')}</TableHead>
                          <TableHead className="w-40">{t('fields.returnQty', 'Return Qty')}</TableHead>
                          <TableHead className="w-44">{t('fields.condition', 'Condition')}</TableHead>
                          <TableHead className="text-end">
                            {t('fields.lineSubtotal', 'Est. Subtotal')}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lines.map((line, idx) => {
                          const rowKey = line.salesItemId ?? line.inventoryItemId
                          const maxNum = Number(line.maxQuantity)
                          const qtyNum = Number(line.quantity || 0)
                          const isSelectedRow = qtyNum > 0
                          const lineEst = new Decimal(line.quantity || '0')
                            .mul(new Decimal(line.unitPrice || '0'))
                            .toFixed(2)

                          return (
                            <TableRow
                              key={rowKey ?? idx}
                              className={isSelectedRow ? 'bg-amber-500/5' : undefined}
                            >
                              <TableCell>
                                <div className="font-medium text-sm">{line.productName}</div>
                                {line.sku && (
                                  <div className="font-mono text-[11px] text-muted-foreground">
                                    {line.sku}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="font-mono text-xs">
                                {Number(invoice.lines[idx]?.soldQuantity ?? 0).toFixed(2)}
                              </TableCell>
                              <TableCell className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                {Number(line.maxQuantity).toFixed(2)}
                              </TableCell>
                              <TableCell className="font-mono text-xs">
                                {Number(line.unitPrice).toFixed(2)}
                              </TableCell>
                              <TableCell>
                                <NumberStepperInput
                                  size="sm"
                                  value={line.quantity}
                                  min={0}
                                  max={maxNum}
                                  step={1}
                                  disabled={maxNum <= 0}
                                  liveChange
                                  onChange={(val) => updateLineQuantity(rowKey, val)}
                                />
                              </TableCell>
                              <TableCell>
                                <Select
                                  value={line.condition}
                                  disabled={maxNum <= 0}
                                  onValueChange={(val) =>
                                    updateLineCondition(rowKey, val as ReturnProductCondition)
                                  }
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {CONDITION_OPTIONS.map((cond) => (
                                      <SelectItem key={cond} value={cond}>
                                        {t(`conditions.${cond}`, cond)}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="text-end font-mono text-xs font-semibold">
                                {lineEst}
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )
            )}

            {/* Step 3: Classification, Reason, Approver & Override */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {t('steps.details', '3. Classification, Reason & Approval Routing')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Refund Type (shadcn Select) */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">
                      {t('fields.type', 'Refund Type')}
                    </Label>
                    <Select
                      value={refundType}
                      onValueChange={(val) => {
                        const next = val as RefundType
                        setRefundType(next)
                        setValue('refundType', next)
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {REFUND_TYPE_OPTIONS.map((rt) => (
                          <SelectItem key={rt} value={rt}>
                            {t(`types.${rt}`, rt)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {refundType === 'REFUND_WITHOUT_RETURN' && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        {t(
                          'hints.withoutReturnIndicator',
                          'No physical stock return or warehouse inspection will be performed.',
                        )}
                      </p>
                    )}
                    {refundType === 'EXCHANGE' && (
                      <p className="text-xs text-sky-600 dark:text-sky-400">
                        {t(
                          'hints.exchangeIndicator',
                          'Submit & approve to select replacement items and generate a linked replacement invoice.',
                        )}
                      </p>
                    )}
                    {refundType === 'ORDER_CANCELLATION' && !isWithoutInvoice && (
                      <Controller
                        control={control}
                        name="salesOrderId"
                        render={({ field }) => (
                          <Input
                            {...field}
                            className="mt-2"
                            placeholder={t(
                              'placeholders.salesOrderId',
                              'Linked Sales Order ID (optional)',
                            )}
                          />
                        )}
                      />
                    )}
                  </div>

                  {/* Refund Reason (DB-backed Combobox + Flags) */}
                  <RefundReasonSelector
                    value={reasonId}
                    onChange={(nextId, reasonObj) => {
                      setReasonId(nextId)
                      setValue('reasonId', nextId)
                      setSelectedReasonObj(reasonObj)
                      clearErrors('reasonId')
                    }}
                    error={errors.reasonId?.message}
                    required
                  />
                </div>

                {/* Live Reason vs Refund Type Conflict Alert */}
                {requiresPhysicalReturnConflict && (
                  <Alert variant="warning">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>
                      {t(
                        'warnings.reasonReturnConflictTitle',
                        'Reason Requires Physical Return',
                      )}
                    </AlertTitle>
                    <AlertDescription>
                      {t(
                        'warnings.reasonReturnConflictBody',
                        'The selected refund reason requires returning items physically. Switch Refund Type away from "Refund Without Physical Return" or enable Policy Override with a supervisor justification.',
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                {/* Conditional Permission-Filtered Approver Selector */}
                {preview?.policy.requiresApproval && activeBranchId && (
                  <RefundApproverSelector
                    branchId={activeBranchId}
                    totalAmount={previewCalc.totalAmount}
                    refundType={refundType}
                    isWithoutInvoice={isWithoutInvoice}
                    hasPolicyOverride={hasPolicyOverride}
                    approvalLevelsRequired={preview.policy.approvalLevelsRequired}
                    reasonsRequiringApproval={preview.policy.reasonsRequiringApproval}
                    currencyCode={currencyCode}
                    assignedApprovers={assignedApprovers}
                    onSelectApprover={(lvl, empId) => {
                      setAssignedApprover(lvl, empId)
                      clearErrors('assignedApprovers')
                    }}
                    error={errors.assignedApprovers?.message}
                  />
                )}

                {/* Operator Notes */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="refund-notes" className="text-xs font-medium">
                      {t('fields.notes', 'Operator Notes')}
                    </Label>
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {notes.length} / 2000
                    </span>
                  </div>
                  <Textarea
                    id="refund-notes"
                    value={notes}
                    maxLength={2000}
                    onChange={(e) => {
                      setNotes(e.target.value)
                      setValue('notes', e.target.value)
                    }}
                    placeholder={t(
                      'placeholders.notes',
                      'Add optional context for supervisor review or audit trail...',
                    )}
                    rows={3}
                  />
                </div>

                <Separator />

                {/* Policy Override (shadcn Checkbox) */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      id="policy-override-checkbox"
                      checked={hasPolicyOverride}
                      onCheckedChange={(checked) => {
                        setPolicyOverride(checked, overrideReason)
                        setValue('hasPolicyOverride', checked)
                        if (!checked) clearErrors('overrideReason')
                      }}
                    />
                    <Label
                      htmlFor="policy-override-checkbox"
                      className="text-sm font-medium cursor-pointer"
                    >
                      {t('fields.applyOverride', 'Apply Authorized Policy Override')}
                    </Label>
                  </div>
                  {hasPolicyOverride && (
                    <div className="space-y-1.5 ps-6">
                      <Label htmlFor="override-reason-input" className="text-xs">
                        {t('fields.policyOverrideReason', 'Policy Override Justification')}
                        <span className="text-destructive ms-1">*</span>
                      </Label>
                      <Input
                        id="override-reason-input"
                        value={overrideReason}
                        onChange={(e) => {
                          setPolicyOverride(true, e.target.value)
                          setValue('overrideReason', e.target.value)
                          clearErrors('overrideReason')
                        }}
                        placeholder={t(
                          'placeholders.overrideReason',
                          'Mandatory justification for overriding store policy...',
                        )}
                      />
                      {errors.overrideReason?.message && (
                        <p className="text-xs font-medium text-destructive">
                          {errors.overrideReason.message}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Sticky Sidebar */}
          <div className="space-y-4 lg:sticky lg:top-6">
            <RefundPolicyStatusCard
              policy={preview?.policy}
              currencyCode={currencyCode}
              isLoading={isPreviewFetching}
            />

            <RefundCalculationSummary
              subtotal={previewCalc.subtotal}
              discountAmount={previewCalc.discountAmount}
              promotionClawbackAmount={previewCalc.promotionClawbackAmount}
              taxAmount={previewCalc.taxAmount}
              totalAmount={previewCalc.totalAmount}
              currencyCode={currencyCode}
            />

            {submitError && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                onClick={() => handleSubmitAction(true)}
                disabled={!canSubmitForm}
              >
                <Send className="h-4 w-4 me-2" />
                {t('actions.submitRequest', 'Create & Submit Request')}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleSubmitAction(false)}
                disabled={createRefund.isPending || !hasReadyLines || !activeBranchId}
              >
                <Save className="h-4 w-4 me-2" />
                {t('actions.saveDraft', 'Save as Draft')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
