import React, { useEffect, useMemo, useState } from 'react';
import Decimal from 'decimal.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Eye,
  History,
  KeyRound,
  PackagePlus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { RefundReceiptTemplate } from '@/modules/refunds/components/blocks/RefundReceiptTemplate';
import {
  RefundInventoryStatusBadge,
  RefundPaymentStatusBadge,
  RefundWorkflowStatusBadge,
} from '@/modules/refunds/components/ui/RefundStatusBadges';
import type { RefundRequestDTO } from '@/modules/refunds/types/refund.types';
import { PermissionGate } from '@/modules/rbac/components/PermissionGate';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberStepperInput } from '@/components/ui/number-stepper-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { lookupPOSProductsServerFn } from '../api/pos-checkout.api';
import {
  executePosReturnServerFn,
  listPosReturnsServerFn,
  lookupInvoiceForReturnServerFn,
} from '../api/pos-returns.api';
import type { PosRecentReturnDTO } from '../types/pos.types';
import { PosReturnDetailsPanel } from './PosReturnDetailsPanel';
import {
  calculateReturnCreditSummary,
  DEFAULT_DISPOSITION_BY_CONDITION,
  evaluateReturnPolicyWarnings,
  formatCleanQuantity,
  getAllowedDispositionsForCondition,
  REFUND_METHOD_META,
  RETURN_CONDITION_META,
  RETURN_DISPOSITION_META,
  validateExchangeQuantity,
  validateReturnQuantity,
  type RefundMethod,
  type ReturnCondition,
  type ReturnDisposition,
} from '../utils/pos-return-validation';

interface LineSelectionState {
  selected: boolean;
  quantityReturned: string;
  condition: ReturnCondition;
  disposition: ReturnDisposition;
  reasonNotes: string;
}

interface ExchangeCartItem {
  inventoryItemId: string;
  name: string;
  sku: string;
  unitOfMeasureId: string;
  unitSymbol: string;
  quantity: string;
  unitPrice: string;
  maxAvailable: string;
}

export interface PosReturnExchangeWorkbenchProps {
  terminalId: string;
  posSessionId: string;
  registerSessionId?: string | null;
  defaultWarehouseId: string;
  returnWindowDays?: number;
  maxCashierRefundAmount?: number;
  maxRefundWithoutApproval?: number;
  currencySymbol?: string;
}

const ALL_CONDITIONS: ReturnCondition[] = [
  'GOOD',
  'DAMAGED',
  'DEFECTIVE',
  'QUARANTINE',
  'EXPIRED',
  'MISSING_PARTS',
];

export function PosReturnExchangeWorkbench({
  terminalId,
  posSessionId,
  registerSessionId,
  defaultWarehouseId,
  returnWindowDays = 30,
  maxCashierRefundAmount = 1000,
  maxRefundWithoutApproval = 500,
  currencySymbol = '$',
}: PosReturnExchangeWorkbenchProps) {
  const { t, i18n } = useTranslation('pos');
  const isAr = i18n.language.startsWith('ar');
  const queryClient = useQueryClient();
  const { hasAnyPermission } = useAuthorization();
  const canCashRefund = hasAnyPermission(['pos.refund.cash', 'refunds.payment.process_cash']);
  const canNotify = hasAnyPermission(['pos.return.create', 'refunds.request.create_pos']);

  const [activeTab, setActiveTab] = useState<'return' | 'history'>('return');
  const [selectedReturnId, setSelectedReturnId] = useState<string | null>(null);
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [lineStates, setLineStates] = useState<Record<string, LineSelectionState>>({});
  const [refundMethod, setRefundMethod] = useState<RefundMethod>(() =>
    canCashRefund ? 'CASH' : 'CARD'
  );
  const [giftCardNumber, setGiftCardNumber] = useState('');
  const [returnReason, setReturnReason] = useState('');

  // Exchange mode state
  const [isExchangeMode, setIsExchangeMode] = useState(false);
  const [exSearch, setExSearch] = useState('');
  const [exchangeCart, setExchangeCart] = useState<ExchangeCartItem[]>([]);

  // Inline Supervisor PIN Override
  const [usePinOverride, setUsePinOverride] = useState(false);
  const [supervisorEmpId, setSupervisorEmpId] = useState('');
  const [supervisorPin, setSupervisorPin] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);
  const [lastRefundReceipt, setLastRefundReceipt] = useState<RefundRequestDTO | null>(null);
  const [receiptVariant, setReceiptVariant] = useState<'thermal' | 'a4'>('thermal');
  const [receiptLocale, setReceiptLocale] = useState<'en' | 'ar'>('en');

  // Keep default refund method valid if permissions resolve asynchronously
  useEffect(() => {
    if (!canCashRefund && refundMethod === 'CASH') {
      setRefundMethod('CARD');
    }
  }, [canCashRefund, refundMethod]);

  const lookupMutation = useMutation({
    mutationFn: (q: string) => lookupInvoiceForReturnServerFn({ data: { query: q } }),
    onSuccess: (inv) => {
      setStatusError(null);
      const next: Record<string, LineSelectionState> = {};
      for (const l of inv.lines) {
        const remaining = Number(l.remainingQuantity);
        const defaultQty =
          remaining > 0
            ? formatCleanQuantity(Decimal.min(1, new Decimal(l.remainingQuantity)))
            : '0';
        next[l.salesInvoiceLineId] = {
          selected: remaining > 0,
          quantityReturned: defaultQty,
          condition: 'GOOD',
          disposition: 'RESTOCK_SELLABLE',
          reasonNotes: '',
        };
      }
      setLineStates(next);

      // Guard Walk-In customer restrictions proactively
      if (!inv.customerId) {
        setIsExchangeMode(false);
        setExchangeCart([]);
        if (refundMethod === 'STORE_CREDIT') {
          setRefundMethod(canCashRefund ? 'CASH' : 'CARD');
        }
      }
    },
    onError: (err) => {
      setStatusError(err instanceof Error ? err.message : t('cartOps.returnWorkbench.lookupFailed'));
    },
  });

  const {
    data: recentReturns = [],
    isFetching: isFetchingRecentReturns,
    refetch: refetchRecentReturns,
  } = useQuery<PosRecentReturnDTO[]>({
    queryKey: ['pos-recent-returns'],
    queryFn: () => listPosReturnsServerFn({ data: { limit: 25 } }),
    refetchInterval: activeTab === 'history' ? 30_000 : false,
    refetchOnWindowFocus: true,
  });

  const invoice = lookupMutation.data ?? null;

  const { data: exProducts = [], isFetching: isSearchingExchange } = useQuery({
    queryKey: [
      'pos-exchange-products',
      defaultWarehouseId,
      terminalId,
      invoice?.customerId ?? null,
      exSearch,
    ],
    enabled: Boolean(
      isExchangeMode && invoice?.customerId && defaultWarehouseId && exSearch.trim().length > 0
    ),
    queryFn: () =>
      lookupPOSProductsServerFn({
        data: {
          warehouseId: defaultWarehouseId,
          posTerminalId: terminalId || undefined,
          customerId: invoice?.customerId ?? null,
          search: exSearch.trim(),
          limit: 10,
        },
      }),
  });

  // Safe return credit & per-line quantity validation summary (invalid inputs never inflate preview)
  const creditSummary = useMemo(() => {
    if (!invoice) {
      return {
        estimatedReturnCredit: 0,
        lineCredits: {} as Record<string, number>,
        lineErrors: {} as Record<string, string | null>,
        selectedCount: 0,
        hasInvalidLines: false,
      };
    }
    return calculateReturnCreditSummary(invoice.lines, lineStates);
  }, [invoice, lineStates]);

  // Exchange validation & total
  const exchangeSummary = useMemo(() => {
    let total = new Decimal(0);
    const errors: Record<string, string | null> = {};
    let hasInvalid = false;

    for (const item of exchangeCart) {
      const validation = validateExchangeQuantity(item.quantity, item.maxAvailable);
      if (!validation.valid || !validation.decimalValue) {
        hasInvalid = true;
        errors[item.inventoryItemId] = validation.error;
      } else {
        errors[item.inventoryItemId] = null;
        total = total.plus(validation.decimalValue.mul(new Decimal(item.unitPrice || 0)));
      }
    }

    return {
      exchangeTotal: Number(total.toFixed(2)),
      itemErrors: errors,
      hasInvalidExchangeLines: hasInvalid,
    };
  }, [exchangeCart]);

  const policyWarnings = useMemo(() => {
    if (!invoice) return null;
    return evaluateReturnPolicyWarnings({
      invoiceDate: invoice.invoiceDate,
      returnWindowDays,
      estimatedReturnCredit: creditSummary.estimatedReturnCredit,
      maxRefundWithoutApproval,
      maxCashierRefundAmount,
      hasCustomer: Boolean(invoice.customerId),
    });
  }, [
    invoice,
    returnWindowDays,
    creditSummary.estimatedReturnCredit,
    maxRefundWithoutApproval,
    maxCashierRefundAmount,
  ]);

  const returnableLinesCount = useMemo(() => {
    if (!invoice) return 0;
    return invoice.lines.filter((l) => Number(l.remainingQuantity) > 0).length;
  }, [invoice]);

  const allReturnableSelected =
    returnableLinesCount > 0 && creditSummary.selectedCount === returnableLinesCount;

  const toggleSelectAllReturnable = () => {
    if (!invoice) return;
    const targetSelected = !allReturnableSelected;
    setLineStates((prev) => {
      const next = { ...prev };
      for (const l of invoice.lines) {
        const remaining = Number(l.remainingQuantity);
        const cur = next[l.salesInvoiceLineId] ?? {
          selected: false,
          quantityReturned: '0',
          condition: 'GOOD' as ReturnCondition,
          disposition: 'RESTOCK_SELLABLE' as ReturnDisposition,
          reasonNotes: '',
        };
        if (remaining <= 0) {
          next[l.salesInvoiceLineId] = { ...cur, selected: false };
          continue;
        }
        const currentQtyValid = validateReturnQuantity(cur.quantityReturned, l.remainingQuantity).valid;
        next[l.salesInvoiceLineId] = {
          ...cur,
          selected: targetSelected,
          quantityReturned:
            targetSelected && !currentQtyValid
              ? formatCleanQuantity(Decimal.min(1, new Decimal(l.remainingQuantity)))
              : cur.quantityReturned,
        };
      }
      return next;
    });
  };

  const handleReturnFullInvoice = () => {
    if (!invoice) return;
    setLineStates((prev) => {
      const next = { ...prev };
      for (const l of invoice.lines) {
        const remaining = Number(l.remainingQuantity);
        const cur = next[l.salesInvoiceLineId] ?? {
          selected: false,
          quantityReturned: '0',
          condition: 'GOOD' as ReturnCondition,
          disposition: 'RESTOCK_SELLABLE' as ReturnDisposition,
          reasonNotes: '',
        };
        next[l.salesInvoiceLineId] = {
          ...cur,
          selected: remaining > 0,
          quantityReturned: remaining > 0 ? formatCleanQuantity(l.remainingQuantity) : '0',
        };
      }
      return next;
    });
  };

  const handleAddExchangeProduct = (p: (typeof exProducts)[number]) => {
    const maxAvail = p.quantityAvailable ?? '0';
    if (Number(maxAvail) <= 0) return;

    setExchangeCart((prev) => {
      const existingIdx = prev.findIndex((it) => it.inventoryItemId === p.inventoryItemId);
      if (existingIdx >= 0) {
        return prev.map((it, idx) => {
          if (idx !== existingIdx) return it;
          const nextDec = Decimal.min(
            new Decimal(it.quantity || '0').plus(1),
            new Decimal(maxAvail)
          );
          return {
            ...it,
            maxAvailable: maxAvail,
            quantity: formatCleanQuantity(nextDec),
          };
        });
      }

      return [
        ...prev,
        {
          inventoryItemId: p.inventoryItemId,
          name: p.name,
          sku: p.sku,
          unitOfMeasureId: p.unitOfMeasureId,
          unitSymbol: p.unitSymbol || 'pc',
          quantity: '1',
          unitPrice: p.unitPrice,
          maxAvailable: maxAvail,
        },
      ];
    });
  };

  const submitReturnMutation = useMutation({
    mutationFn: (submitOnlyForApproval: boolean) => {
      if (!invoice) throw new Error(t('cartOps.returnWorkbench.errors.lookupFirst'));
      if (!terminalId || !posSessionId) {
        throw new Error(t('cartOps.returnWorkbench.errors.sessionRequired'));
      }

      const selectedLines = invoice.lines.filter(
        (l) => lineStates[l.salesInvoiceLineId]?.selected
      );
      if (selectedLines.length === 0) {
        throw new Error(t('cartOps.returnWorkbench.errors.selectAtLeastOneLine'));
      }

      const chosenLines = selectedLines.map((l) => {
        const st = lineStates[l.salesInvoiceLineId];
        const validation = validateReturnQuantity(st.quantityReturned, l.remainingQuantity);
        if (!validation.valid || !validation.decimalValue) {
          throw new Error(
            `${l.itemName}: ${validation.error ?? t('cartOps.returnWorkbench.errors.invalidReturnQty')}`
          );
        }
        return {
          salesInvoiceLineId: l.salesInvoiceLineId,
          quantityReturned: formatCleanQuantity(validation.decimalValue),
          condition: st.condition,
          disposition: st.disposition,
          destinationWarehouseId: defaultWarehouseId || l.warehouseId,
          reasonNotes:
            st.reasonNotes.trim() ||
            returnReason.trim() ||
            t('cartOps.returnWorkbench.defaultReason'),
        };
      });

      if (isExchangeMode) {
        if (!invoice.customerId) {
          throw new Error(t('cartOps.returnWorkbench.errors.exchangeCustomerRequired'));
        }
        if (exchangeCart.length === 0) {
          throw new Error(t('cartOps.returnWorkbench.errors.exchangeEmpty'));
        }
        for (const ex of exchangeCart) {
          const exVal = validateExchangeQuantity(ex.quantity, ex.maxAvailable);
          if (!exVal.valid) {
            throw new Error(
              `${ex.name}: ${exVal.error ?? t('cartOps.returnWorkbench.errors.invalidExchangeQty')}`
            );
          }
        }
      }

      if (refundMethod === 'GIFT_CARD' && !giftCardNumber.trim()) {
        throw new Error(t('cartOps.returnWorkbench.errors.giftCardRequired'));
      }

      return executePosReturnServerFn({
        data: {
          posTerminalId: terminalId,
          posSessionId,
          registerSessionId: registerSessionId ?? null,
          originalSalesInvoiceId: invoice.id,
          lines: chosenLines,
          refundMethod,
          giftCardNumber: refundMethod === 'GIFT_CARD' ? giftCardNumber.trim() : null,
          idempotencyKey: `POS-RET-${invoice.id}-${Date.now()}`,
          returnReason: returnReason.trim() || t('cartOps.returnWorkbench.defaultReason'),
          supervisorEmployeeId:
            usePinOverride && supervisorEmpId.trim() ? supervisorEmpId.trim() : null,
          supervisorPin: usePinOverride && supervisorPin.trim() ? supervisorPin.trim() : null,
          overrideReason: overrideReason.trim() || null,
          exchangeItems:
            isExchangeMode && exchangeCart.length > 0
              ? exchangeCart.map((ex) => ({
                  inventoryItemId: ex.inventoryItemId,
                  warehouseId: defaultWarehouseId,
                  unitOfMeasureId: ex.unitOfMeasureId,
                  quantity: formatCleanQuantity(ex.quantity),
                  unitPrice: ex.unitPrice,
                }))
              : undefined,
          submitOnlyForApproval,
        },
      });
    },
    onSuccess: (res) => {
      setStatusError(null);
      const unifiedRefund =
        (res as { refundRequest?: RefundRequestDTO | null }).refundRequest ?? null;
      if (unifiedRefund) {
        setLastRefundReceipt(unifiedRefund);
      }
      const refNum = unifiedRefund ? ` (${unifiedRefund.refundNumber})` : '';
      setStatusSuccess(
        res.status === 'SUBMITTED'
          ? t('cartOps.returnWorkbench.submittedSuccess', {
              returnNumber: res.returnNumber,
              refNum,
              approvalId: res.approvalId ?? '',
            })
          : t('cartOps.returnWorkbench.postedSuccess', {
              returnNumber: res.returnNumber,
              refNum,
              currency: currencySymbol,
              amount: res.totalRefundAmount,
            })
      );
      setExchangeCart([]);
      setIsExchangeMode(false);
      queryClient.invalidateQueries({ queryKey: ['pos-recent-returns'] });
      if (invoice) lookupMutation.mutate(invoice.invoiceNumber);
    },
    onError: (err) => {
      setStatusSuccess(null);
      setStatusError(err instanceof Error ? err.message : t('cartOps.returnWorkbench.returnFailed'));
    },
  });

  const isReturnNotifiable = (ret: PosRecentReturnDTO): boolean => {
    if (ret.refund) {
      return !['COMPLETED', 'CLOSED', 'REJECTED', 'CANCELLED'].includes(ret.refund.status);
    }
    return !['POSTED', 'REJECTED'].includes(ret.status);
  };

  // TODO(notify): implement approver notification workflow (e.g. notifications module / eventOutbox)
  const handleNotifyApprover = (ret: {
    id: string;
    returnNumber: string;
    refundNumber?: string | null;
  }) => {
    setStatusError(null);
    setStatusSuccess(
      t('cartOps.returnWorkbench.notifyPending', {
        ref: ret.refundNumber ?? ret.returnNumber,
      })
    );
  };

  const netExchangeDifference = Number(
    (exchangeSummary.exchangeTotal - creditSummary.estimatedReturnCredit).toFixed(2)
  );

  const isGiftCardMissing = refundMethod === 'GIFT_CARD' && giftCardNumber.trim().length < 4;

  const canSubmit =
    Boolean(invoice) &&
    creditSummary.selectedCount > 0 &&
    !creditSummary.hasInvalidLines &&
    (!isExchangeMode ||
      (Boolean(invoice?.customerId) &&
        exchangeCart.length > 0 &&
        !exchangeSummary.hasInvalidExchangeLines)) &&
    !isGiftCardMissing &&
    !submitReturnMutation.isPending;

  return (
    <div className="space-y-5">
      {/* Top Policy & Session Caps Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-subtle/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="text-[11px] font-medium">
            {t('cartOps.returnWorkbench.returnWindowBadge', { days: returnWindowDays })}
          </Badge>
          <Badge variant="outline" className="text-[11px] font-medium">
            {t('cartOps.returnWorkbench.maxCashierRefundBadge', {
              currency: currencySymbol,
              amount: maxCashierRefundAmount,
            })}
          </Badge>
          <Badge variant="outline" className="text-[11px] font-medium">
            {t('cartOps.returnWorkbench.unapprovedCapBadge', {
              currency: currencySymbol,
              amount: maxRefundWithoutApproval,
            })}
          </Badge>
        </div>
        {!terminalId || !posSessionId ? (
          <Badge variant="destructive" className="text-[11px]">
            {t('cartOps.returnWorkbench.sessionRequiredBadge')}
          </Badge>
        ) : (
          <Badge variant="secondary" className="text-[11px]">
            {t('cartOps.returnWorkbench.sessionActiveBadge')}
          </Badge>
        )}
      </div>

      {/* Feedback Alerts */}
      {statusError && (
        <Alert variant="destructive">
          <ShieldAlert />
          <AlertTitle>{t('cartOps.returnWorkbench.actionBlockedTitle')}</AlertTitle>
          <AlertDescription>{statusError}</AlertDescription>
        </Alert>
      )}

      {statusSuccess && (
        <div className="space-y-3">
          <Alert variant="success">
            <CheckCircle2 />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <AlertTitle>{t('cartOps.returnWorkbench.returnProcessedTitle')}</AlertTitle>
                <AlertDescription>{statusSuccess}</AlertDescription>
              </div>
              {lastRefundReceipt && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() =>
                      setReceiptVariant((v) => (v === 'thermal' ? 'a4' : 'thermal'))
                    }
                  >
                    <Printer className="me-1 h-3 w-3" />
                    {receiptVariant === 'thermal' ? '80mm' : 'A4'}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => setReceiptLocale((l) => (l === 'en' ? 'ar' : 'en'))}
                  >
                    {receiptLocale === 'en' ? 'العربية' : 'EN'}
                  </Button>
                </div>
              )}
            </div>
          </Alert>
          {lastRefundReceipt && (
            <RefundReceiptTemplate
              refund={lastRefundReceipt}
              variant={receiptVariant}
              locale={receiptLocale}
            />
          )}
        </div>
      )}

      {/* Main Navigation Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          const nextTab = v as 'return' | 'history';
          setActiveTab(nextTab);
          if (nextTab === 'return') {
            setSelectedReturnId(null);
          }
        }}
      >
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="return" className="gap-2 text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            {t('cartOps.returnWorkbench.tabReturnExchange')}
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2 text-xs">
            <History className="h-3.5 w-3.5" />
            {t('cartOps.returnWorkbench.tabRecentReturns')}
            <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
              {recentReturns.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="return" className="mt-4 space-y-5">
          {/* Step 1: Invoice Lookup */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                {t('cartOps.returnWorkbench.step1Title')}
              </CardTitle>
              <CardDescription>
                {t('cartOps.returnWorkbench.step1Desc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1 max-w-lg">
                  <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder={t('cartOps.returnWorkbench.invoicePlaceholder')}
                    className="h-9 ps-8 pe-8 text-xs"
                    value={invoiceQuery}
                    onChange={(e) => setInvoiceQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && invoiceQuery.trim()) {
                        lookupMutation.mutate(invoiceQuery.trim());
                      }
                    }}
                  />
                  {invoiceQuery && (
                    <button
                      type="button"
                      aria-label={t('cartOps.returnWorkbench.clearSearchAria')}
                      onClick={() => setInvoiceQuery('')}
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <Button
                  type="button"
                  className="h-9"
                  disabled={!invoiceQuery.trim() || lookupMutation.isPending}
                  onClick={() => lookupMutation.mutate(invoiceQuery.trim())}
                >
                  <Search className="me-1.5 h-3.5 w-3.5" />
                  {lookupMutation.isPending
                    ? t('cartOps.returnWorkbench.searching')
                    : t('cartOps.returnWorkbench.findInvoice')}
                </Button>
              </div>

              {invoice && policyWarnings && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle/80 px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono">
                      {invoice.invoiceNumber}
                    </Badge>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                      {invoice.customerName}
                    </span>
                    {policyWarnings.isWalkInCustomer && (
                      <Badge variant="secondary" className="text-[10px]">
                        {t('cartOps.returnWorkbench.walkInBadge')}
                      </Badge>
                    )}
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {new Date(invoice.invoiceDate).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}
                    </span>
                    <Badge
                      variant={policyWarnings.isWindowExpired ? 'destructive' : 'secondary'}
                      className="text-[10px]"
                    >
                      {policyWarnings.isWindowExpired
                        ? t('cartOps.returnWorkbench.windowExpiredBadge', {
                            days: policyWarnings.invoiceAgeDays,
                          })
                        : t('cartOps.returnWorkbench.withinWindowBadge', {
                            days: policyWarnings.invoiceAgeDays,
                          })}
                    </Badge>
                  </div>
                  <div className="font-mono font-semibold tabular-nums">
                    {t('cartOps.returnWorkbench.originalTotal', {
                      currency: currencySymbol,
                      total: Number(invoice.grandTotal).toFixed(2),
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {invoice && policyWarnings && (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
              {/* Left 8 Cols: Return Lines + Optional Exchange */}
              <div className="space-y-5 xl:col-span-8">
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-sm font-semibold">
                          {t('cartOps.returnWorkbench.step2Title')}
                        </CardTitle>
                        <CardDescription>
                          {t('cartOps.returnWorkbench.selectedCountSummary', {
                            selected: creditSummary.selectedCount,
                            total: invoice.lines.length,
                          })}
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={returnableLinesCount === 0}
                          onClick={toggleSelectAllReturnable}
                        >
                          {allReturnableSelected
                            ? t('cartOps.returnWorkbench.clearSelection')
                            : t('cartOps.returnWorkbench.selectAll')}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={returnableLinesCount === 0}
                          onClick={handleReturnFullInvoice}
                        >
                          <CheckCheck className="me-1 h-3.5 w-3.5" />
                          {t('cartOps.returnWorkbench.returnFullInvoice')}
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    {invoice.lines.map((line) => {
                      const st = lineStates[line.salesInvoiceLineId] ?? {
                        selected: false,
                        quantityReturned: '0',
                        condition: 'GOOD' as ReturnCondition,
                        disposition: 'RESTOCK_SELLABLE' as ReturnDisposition,
                        reasonNotes: '',
                      };
                      const remaining = Number(line.remainingQuantity);
                      const sold = Number(line.soldQuantity);
                      const alreadyReturned = Number(line.returnedQuantity);
                      const lineError = creditSummary.lineErrors[line.salesInvoiceLineId] ?? null;
                      const lineCredit = creditSummary.lineCredits[line.salesInvoiceLineId] ?? 0;
                      const allowedDispositions = getAllowedDispositionsForCondition(st.condition);

                      return (
                        <div
                          key={line.salesInvoiceLineId}
                          className={cn(
                            'rounded-lg border p-3.5 transition-colors space-y-3',
                            st.selected
                              ? lineError
                                ? 'border-destructive/60 bg-destructive/5 dark:border-red-500/50 dark:bg-red-950/15'
                                : 'border-border bg-card'
                              : 'border-border/70 bg-surface-subtle/40 opacity-75'
                          )}
                        >
                          {/* Card Header: Checkbox, Item Info, Returnable Pill & Line Credit */}
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <Checkbox
                                id={`ret-line-${line.salesInvoiceLineId}`}
                                className="mt-0.5"
                                checked={st.selected}
                                disabled={remaining <= 0}
                                aria-label={t('cartOps.returnWorkbench.selectItemAria', {
                                  name: line.itemName,
                                })}
                                onCheckedChange={(checked) => {
                                  const nextValid = validateReturnQuantity(
                                    st.quantityReturned,
                                    line.remainingQuantity
                                  ).valid;
                                  setLineStates((prev) => ({
                                    ...prev,
                                    [line.salesInvoiceLineId]: {
                                      ...st,
                                      selected: checked,
                                      quantityReturned:
                                        checked && !nextValid && remaining > 0
                                          ? formatCleanQuantity(
                                              Decimal.min(1, new Decimal(line.remainingQuantity))
                                            )
                                          : st.quantityReturned,
                                    },
                                  }));
                                }}
                              />
                              <div className="min-w-0 space-y-0.5">
                                <Label
                                  htmlFor={`ret-line-${line.salesInvoiceLineId}`}
                                  className="block text-sm font-medium leading-snug cursor-pointer"
                                >
                                  {line.itemName}
                                </Label>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted-foreground">
                                  <span>{t('cartOps.returnWorkbench.skuLabel', { sku: line.sku })}</span>
                                  <span>·</span>
                                  <span>
                                    {t('cartOps.returnWorkbench.unitLabel', {
                                      currency: currencySymbol,
                                      price: Number(line.unitPrice).toFixed(2),
                                    })}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {remaining <= 0 ? (
                                <Badge variant="secondary" className="text-[11px]">
                                  {t('cartOps.returnWorkbench.fullyReturnedBadge')}
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[11px] tabular-nums whitespace-nowrap"
                                >
                                  {t('cartOps.returnWorkbench.returnableBadge', {
                                    remaining: formatCleanQuantity(remaining),
                                    sold: formatCleanQuantity(sold),
                                  })}
                                </Badge>
                              )}
                              {alreadyReturned > 0 && remaining > 0 && (
                                <Badge variant="secondary" className="font-mono text-[10px]">
                                  {t('cartOps.returnWorkbench.priorReturnedBadge', {
                                    qty: formatCleanQuantity(alreadyReturned),
                                  })}
                                </Badge>
                              )}
                              {st.selected &&
                                (lineError ? (
                                  <Badge variant="destructive" className="text-[11px]">
                                    {t('cartOps.returnWorkbench.invalidQtyBadge')}
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="secondary"
                                    className="font-mono text-[11px] tabular-nums"
                                  >
                                    {t('cartOps.returnWorkbench.creditBadge', {
                                      currency: currencySymbol,
                                      amount: lineCredit.toFixed(2),
                                    })}
                                  </Badge>
                                ))}
                            </div>
                          </div>

                          {/* Card Controls Grid: Qty Stepper + Max, Condition, Disposition */}
                          <div className="grid grid-cols-1 gap-3 border-t border-border/80 pt-3 sm:grid-cols-12">
                            <div className="space-y-1 sm:col-span-4">
                              <div className="flex items-center justify-between">
                                <Label className="text-[11px] font-medium text-muted-foreground">
                                  {t('cartOps.returnWorkbench.returnQtyLabel')}
                                </Label>
                                {remaining > 0 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={!st.selected}
                                    className="h-5 px-1.5 text-[10px] font-semibold text-primary"
                                    onClick={() =>
                                      setLineStates((prev) => ({
                                        ...prev,
                                        [line.salesInvoiceLineId]: {
                                          ...st,
                                          quantityReturned: formatCleanQuantity(
                                            line.remainingQuantity
                                          ),
                                        },
                                      }))
                                    }
                                  >
                                    {t('cartOps.returnWorkbench.maxQtyButton', {
                                      max: formatCleanQuantity(remaining),
                                    })}
                                  </Button>
                                )}
                              </div>
                              <NumberStepperInput
                                size="sm"
                                min={0}
                                max={remaining}
                                step={1}
                                maxDecimals={4}
                                liveChange
                                clampOnBlur={false}
                                invalid={st.selected && Boolean(lineError)}
                                value={st.quantityReturned}
                                disabled={!st.selected || remaining <= 0}
                                ariaLabel={t('cartOps.returnWorkbench.returnQtyAria', {
                                  name: line.itemName,
                                })}
                                onChange={(val) =>
                                  setLineStates((prev) => ({
                                    ...prev,
                                    [line.salesInvoiceLineId]: {
                                      ...st,
                                      quantityReturned: val,
                                    },
                                  }))
                                }
                              />
                              {st.selected && lineError && (
                                <p className="text-[11px] font-medium text-destructive dark:text-red-400">
                                  {lineError}
                                </p>
                              )}
                            </div>

                            <div className="space-y-1 sm:col-span-4">
                              <Label className="text-[11px] font-medium text-muted-foreground">
                                {t('cartOps.returnWorkbench.itemConditionLabel')}
                              </Label>
                              <Select
                                value={st.condition}
                                onValueChange={(val) => {
                                  const cond = val as ReturnCondition;
                                  const nextAllowed = getAllowedDispositionsForCondition(cond);
                                  const nextDisp = nextAllowed.includes(st.disposition)
                                    ? st.disposition
                                    : DEFAULT_DISPOSITION_BY_CONDITION[cond];
                                  setLineStates((prev) => ({
                                    ...prev,
                                    [line.salesInvoiceLineId]: {
                                      ...st,
                                      condition: cond,
                                      disposition: nextDisp,
                                    },
                                  }));
                                }}
                              >
                                <SelectTrigger
                                  disabled={!st.selected || remaining <= 0}
                                  className="h-8 text-xs"
                                >
                                  <span className="truncate">
                                    {t(`cartOps.returnWorkbench.conditions.${st.condition}`, {
                                      defaultValue: RETURN_CONDITION_META[st.condition].label,
                                    })}
                                  </span>
                                </SelectTrigger>
                                <SelectContent>
                                  {ALL_CONDITIONS.map((cond) => (
                                    <SelectItem key={cond} value={cond}>
                                      {t(`cartOps.returnWorkbench.conditions.${cond}`, {
                                        defaultValue: RETURN_CONDITION_META[cond].label,
                                      })}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1 sm:col-span-4">
                              <Label className="text-[11px] font-medium text-muted-foreground">
                                {t('cartOps.returnWorkbench.dispositionLabel')}
                              </Label>
                              <Select
                                value={st.disposition}
                                onValueChange={(val) =>
                                  setLineStates((prev) => ({
                                    ...prev,
                                    [line.salesInvoiceLineId]: {
                                      ...st,
                                      disposition: val as ReturnDisposition,
                                    },
                                  }))
                                }
                              >
                                <SelectTrigger
                                  disabled={!st.selected || remaining <= 0}
                                  className="h-8 text-xs"
                                >
                                  <span className="truncate">
                                    {t(`cartOps.returnWorkbench.dispositions.${st.disposition}`, {
                                      defaultValue: RETURN_DISPOSITION_META[st.disposition].label,
                                    })}
                                  </span>
                                </SelectTrigger>
                                <SelectContent>
                                  {allowedDispositions.map((disp) => (
                                    <SelectItem key={disp} value={disp}>
                                      {t(`cartOps.returnWorkbench.dispositions.${disp}`, {
                                        defaultValue: RETURN_DISPOSITION_META[disp].label,
                                      })}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          {/* Optional Line-Level Inspection Note */}
                          {st.selected && remaining > 0 && (
                            <div>
                              <Input
                                className="h-7 text-[11px]"
                                maxLength={300}
                                placeholder={t('cartOps.returnWorkbench.lineNotePlaceholder')}
                                value={st.reasonNotes}
                                onChange={(e) =>
                                  setLineStates((prev) => ({
                                    ...prev,
                                    [line.salesInvoiceLineId]: {
                                      ...st,
                                      reasonNotes: e.target.value,
                                    },
                                  }))
                                }
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>

                {/* Product Exchange Section */}
                <PermissionGate anyOf={['pos.exchange.create', 'refunds.exchange.process']}>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                      <div className="space-y-0.5">
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                          <ArrowLeftRight className="h-4 w-4 text-primary" />
                          {t('cartOps.returnWorkbench.exchangeTitle')}
                        </CardTitle>
                        <CardDescription>
                          {t('cartOps.returnWorkbench.exchangeDesc')}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        <Label htmlFor="toggle-exchange" className="text-xs">
                          {t('cartOps.returnWorkbench.enableExchange')}
                        </Label>
                        <Switch
                          id="toggle-exchange"
                          checked={isExchangeMode}
                          disabled={policyWarnings.isWalkInCustomer}
                          onCheckedChange={(checked) => {
                            if (policyWarnings.isWalkInCustomer) return;
                            setIsExchangeMode(checked);
                          }}
                        />
                      </div>
                    </CardHeader>

                    {policyWarnings.isWalkInCustomer && (
                      <CardContent>
                        <Alert variant="warning">
                          <AlertTriangle />
                          <AlertDescription>
                            {t('cartOps.returnWorkbench.walkInExchangeBlocked')}
                          </AlertDescription>
                        </Alert>
                      </CardContent>
                    )}

                    {isExchangeMode && !policyWarnings.isWalkInCustomer && (
                      <CardContent className="space-y-3">
                        <div className="relative">
                          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            placeholder={t('cartOps.returnWorkbench.exchangeSearchPlaceholder')}
                            className="ps-8"
                            value={exSearch}
                            onChange={(e) => setExSearch(e.target.value)}
                          />
                        </div>

                        {exSearch.trim() && !isSearchingExchange && exProducts.length === 0 && (
                          <p className="text-xs text-muted-foreground">
                            {t('cartOps.returnWorkbench.exchangeEmptySearch')}
                          </p>
                        )}

                        {exProducts.length > 0 && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {exProducts.map((p) => {
                              const avail = Number(p.quantityAvailable ?? 0);
                              const outOfStock = avail <= 0;
                              return (
                                <Button
                                  key={p.inventoryItemId}
                                  type="button"
                                  variant="outline"
                                  disabled={outOfStock}
                                  className="h-auto justify-between gap-2 px-3 py-2 text-start text-xs"
                                  onClick={() => handleAddExchangeProduct(p)}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium">{p.name}</p>
                                    <p className="truncate text-[10px] font-mono text-muted-foreground">
                                      {p.sku} ·{' '}
                                      {outOfStock
                                        ? t('cartOps.returnWorkbench.outOfStock')
                                        : t('cartOps.returnWorkbench.inStock', {
                                            qty: formatCleanQuantity(avail),
                                          })}
                                    </p>
                                  </div>
                                  <span className="flex items-center gap-1 font-mono shrink-0">
                                    <PackagePlus className="h-3.5 w-3.5 text-primary" />
                                    {currencySymbol}
                                    {Number(p.unitPrice).toFixed(2)}
                                  </span>
                                </Button>
                              );
                            })}
                          </div>
                        )}

                        {exchangeCart.length > 0 && (
                          <div className="space-y-2 rounded-lg border border-border p-3">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              {t('cartOps.returnWorkbench.replacementItemsCount', {
                                count: exchangeCart.length,
                              })}
                            </div>
                            {exchangeCart.map((ex) => {
                              const exErr = exchangeSummary.itemErrors[ex.inventoryItemId] ?? null;
                              const maxAvailNum = Number(ex.maxAvailable);
                              const lineSubtotal =
                                !exErr && ex.quantity
                                  ? Number(
                                      new Decimal(ex.quantity)
                                        .mul(new Decimal(ex.unitPrice || 0))
                                        .toFixed(2)
                                    )
                                  : 0;
                              return (
                                <div
                                  key={ex.inventoryItemId}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/80 bg-surface-subtle/50 p-2.5 text-xs"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium">{ex.name}</p>
                                    <p className="text-[11px] font-mono text-muted-foreground">
                                      {t('cartOps.returnWorkbench.replacementMeta', {
                                        sku: ex.sku,
                                        currency: currencySymbol,
                                        price: Number(ex.unitPrice).toFixed(2),
                                        unit: ex.unitSymbol,
                                        stock: formatCleanQuantity(ex.maxAvailable),
                                      })}
                                    </p>
                                    {exErr && (
                                      <p className="mt-0.5 text-[11px] font-medium text-destructive">
                                        {exErr}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <div className="w-28">
                                      <NumberStepperInput
                                        size="sm"
                                        min={1}
                                        max={maxAvailNum > 0 ? maxAvailNum : undefined}
                                        step={1}
                                        maxDecimals={4}
                                        liveChange
                                        clampOnBlur={false}
                                        invalid={Boolean(exErr)}
                                        value={ex.quantity}
                                        ariaLabel={t('cartOps.returnWorkbench.exchangeQtyAria', {
                                          name: ex.name,
                                        })}
                                        onChange={(val) =>
                                          setExchangeCart((prev) =>
                                            prev.map((item) =>
                                              item.inventoryItemId === ex.inventoryItemId
                                                ? { ...item, quantity: val }
                                                : item
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <span className="w-20 text-end font-mono font-semibold tabular-nums">
                                      {currencySymbol}
                                      {lineSubtotal.toFixed(2)}
                                    </span>
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      aria-label={t('cartOps.returnWorkbench.removeItemAria', {
                                        name: ex.name,
                                      })}
                                      className="h-7 w-7 text-destructive hover:text-destructive"
                                      onClick={() =>
                                        setExchangeCart((prev) =>
                                          prev.filter(
                                            (item) => item.inventoryItemId !== ex.inventoryItemId
                                          )
                                        )
                                      }
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </CardContent>
                    )}
                  </Card>
                </PermissionGate>
              </div>

              {/* Right 4 Cols: Sticky Settlement & Authorization */}
              <div className="space-y-4 xl:col-span-4 xl:sticky xl:top-0">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-semibold">
                      {t('cartOps.returnWorkbench.step3Title')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Proactive Validation & Policy Warnings */}
                    {(creditSummary.hasInvalidLines || exchangeSummary.hasInvalidExchangeLines) && (
                      <Alert variant="destructive">
                        <ShieldAlert />
                        <AlertDescription>
                          {t('cartOps.returnWorkbench.fixQuantityErrors')}
                        </AlertDescription>
                      </Alert>
                    )}

                    {policyWarnings.isWindowExpired && (
                      <Alert variant="warning">
                        <AlertTriangle />
                        <AlertDescription>
                          {t('cartOps.returnWorkbench.windowExpiredWarning', {
                            windowDays: returnWindowDays,
                            ageDays: policyWarnings.invoiceAgeDays,
                          })}
                        </AlertDescription>
                      </Alert>
                    )}

                    {(policyWarnings.exceedsCashierMax || policyWarnings.exceedsUnapprovedCap) && (
                      <Alert variant="warning">
                        <AlertTriangle />
                        <AlertDescription>
                          {policyWarnings.exceedsCashierMax
                            ? t('cartOps.returnWorkbench.exceedsCashierCapWarning', {
                                currency: currencySymbol,
                                max: maxCashierRefundAmount,
                              })
                            : t('cartOps.returnWorkbench.exceedsUnapprovedCapWarning', {
                                currency: currencySymbol,
                                cap: maxRefundWithoutApproval,
                              })}
                        </AlertDescription>
                      </Alert>
                    )}

                    {/* Settlement Summary Box */}
                    <div className="space-y-2 rounded-lg border border-border bg-surface-subtle/70 p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">
                          {t('cartOps.returnWorkbench.estimatedCredit')}
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {currencySymbol}
                          {creditSummary.estimatedReturnCredit.toFixed(2)}
                        </span>
                      </div>
                      {isExchangeMode && (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">
                              {t('cartOps.returnWorkbench.replacementTotal')}
                            </span>
                            <span className="font-mono font-semibold tabular-nums">
                              {currencySymbol}
                              {exchangeSummary.exchangeTotal.toFixed(2)}
                            </span>
                          </div>
                          <Separator />
                          <div className="flex items-center justify-between pt-0.5 font-semibold">
                            {netExchangeDifference < 0 ? (
                              <>
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {t('cartOps.returnWorkbench.refundToCustomer')}
                                </span>
                                <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                                  {currencySymbol}
                                  {Math.abs(netExchangeDifference).toFixed(2)}
                                </span>
                              </>
                            ) : netExchangeDifference > 0 ? (
                              <>
                                <span className="text-amber-600 dark:text-amber-400">
                                  {t('cartOps.returnWorkbench.customerPaysDifference')}
                                </span>
                                <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                                  {currencySymbol}
                                  {netExchangeDifference.toFixed(2)}
                                </span>
                              </>
                            ) : (
                              <>
                                <span>{t('cartOps.returnWorkbench.evenExchange')}</span>
                                <span className="font-mono tabular-nums">{currencySymbol}0.00</span>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Refund / Settlement Method */}
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {isExchangeMode
                          ? t('cartOps.returnWorkbench.settlementMethodLabel')
                          : t('cartOps.returnWorkbench.refundMethodLabel')}
                      </Label>
                      <Select
                        value={refundMethod}
                        onValueChange={(v) => setRefundMethod(v as RefundMethod)}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <span className="truncate">
                            {t(`cartOps.returnWorkbench.refundMethods.${refundMethod}`, {
                              defaultValue: REFUND_METHOD_META[refundMethod].label,
                            })}
                          </span>
                        </SelectTrigger>
                        <SelectContent>
                          {canCashRefund && (
                            <SelectItem value="CASH">
                              {t('cartOps.returnWorkbench.refundMethods.CASH', {
                                defaultValue: REFUND_METHOD_META.CASH.label,
                              })}
                            </SelectItem>
                          )}
                          {!policyWarnings.isWalkInCustomer && (
                            <SelectItem value="STORE_CREDIT">
                              {t('cartOps.returnWorkbench.refundMethods.STORE_CREDIT', {
                                defaultValue: REFUND_METHOD_META.STORE_CREDIT.label,
                              })}
                            </SelectItem>
                          )}
                          <SelectItem value="CARD">
                            {t('cartOps.returnWorkbench.refundMethods.CARD', {
                              defaultValue: REFUND_METHOD_META.CARD.label,
                            })}
                          </SelectItem>
                          <SelectItem value="BANK_TRANSFER">
                            {t('cartOps.returnWorkbench.refundMethods.BANK_TRANSFER', {
                              defaultValue: REFUND_METHOD_META.BANK_TRANSFER.label,
                            })}
                          </SelectItem>
                          <SelectItem value="MOBILE_WALLET">
                            {t('cartOps.returnWorkbench.refundMethods.MOBILE_WALLET', {
                              defaultValue: REFUND_METHOD_META.MOBILE_WALLET.label,
                            })}
                          </SelectItem>
                          <SelectItem value="GIFT_CARD">
                            {t('cartOps.returnWorkbench.refundMethods.GIFT_CARD', {
                              defaultValue: REFUND_METHOD_META.GIFT_CARD.label,
                            })}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {policyWarnings.isWalkInCustomer && (
                        <p className="text-[11px] text-muted-foreground">
                          {t('cartOps.returnWorkbench.storeCreditWalkInHint')}
                        </p>
                      )}
                    </div>

                    {refundMethod === 'GIFT_CARD' && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {t('cartOps.returnWorkbench.giftCardNumberLabel')}
                        </Label>
                        <Input
                          className={cn(
                            'h-9 text-xs',
                            isGiftCardMissing && 'border-destructive focus-visible:ring-destructive'
                          )}
                          placeholder="GC-..."
                          value={giftCardNumber}
                          onChange={(e) => setGiftCardNumber(e.target.value)}
                        />
                        {isGiftCardMissing && (
                          <p className="text-[11px] text-destructive">
                            {t('cartOps.returnWorkbench.giftCardMinLength')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label className="text-xs">{t('cartOps.returnWorkbench.returnReasonLabel')}</Label>
                      <Input
                        className="h-9 text-xs"
                        placeholder={t('cartOps.returnWorkbench.defaultReason')}
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                      />
                    </div>

                    {/* Supervisor PIN Override */}
                    <div
                      className={cn(
                        'space-y-2 rounded-lg border p-3 transition-colors',
                        policyWarnings.requiresApproval && !usePinOverride
                          ? 'border-amber-500/50 bg-amber-500/5'
                          : 'border-border'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <Label
                          htmlFor="toggle-pin-ovr"
                          className="flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                          {t('cartOps.returnWorkbench.supervisorPinOverride')}
                        </Label>
                        <Switch
                          id="toggle-pin-ovr"
                          checked={usePinOverride}
                          onCheckedChange={setUsePinOverride}
                        />
                      </div>
                      {usePinOverride && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <Input
                            placeholder={t('cartOps.returnWorkbench.supervisorEmpPlaceholder')}
                            className="h-8 text-xs"
                            value={supervisorEmpId}
                            onChange={(e) => setSupervisorEmpId(e.target.value)}
                          />
                          <Input
                            type="password"
                            inputMode="numeric"
                            placeholder={t('cartOps.returnWorkbench.pinPlaceholder')}
                            className="h-8 text-xs"
                            value={supervisorPin}
                            onChange={(e) => setSupervisorPin(e.target.value)}
                          />
                          <Input
                            placeholder={t('cartOps.returnWorkbench.overrideReasonPlaceholder')}
                            className="col-span-2 h-8 text-xs"
                            value={overrideReason}
                            onChange={(e) => setOverrideReason(e.target.value)}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 pt-1">
                      <Button
                        type="button"
                        disabled={!canSubmit}
                        onClick={() => submitReturnMutation.mutate(false)}
                      >
                        <RotateCcw className="me-1.5 h-4 w-4" />
                        {submitReturnMutation.isPending
                          ? t('cartOps.returnWorkbench.processing')
                          : isExchangeMode
                            ? t('cartOps.returnWorkbench.completeExchange')
                            : t('cartOps.returnWorkbench.processAndPostReturn')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!canSubmit}
                        onClick={() => submitReturnMutation.mutate(true)}
                      >
                        {t('cartOps.returnWorkbench.submitForApproval')}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          {selectedReturnId ? (
            <PosReturnDetailsPanel
              returnId={selectedReturnId}
              currencySymbol={currencySymbol}
              canNotify={canNotify}
              onBack={() => setSelectedReturnId(null)}
              onNotify={handleNotifyApprover}
            />
          ) : (
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    {t('cartOps.returnWorkbench.recentReturnsTitle', {
                      count: recentReturns.length,
                    })}
                  </CardTitle>
                  <CardDescription>
                    {t('cartOps.returnWorkbench.recentReturnsDesc')}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs shrink-0"
                  disabled={isFetchingRecentReturns}
                  onClick={() => void refetchRecentReturns()}
                >
                  <RefreshCw
                    className={`me-1.5 h-3.5 w-3.5 ${isFetchingRecentReturns ? 'animate-spin' : ''}`}
                  />
                  {t('cartOps.returnWorkbench.refresh')}
                </Button>
              </CardHeader>
              <CardContent>
                {recentReturns.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    {t('cartOps.returnWorkbench.emptyRecentReturns')}
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('cartOps.returnWorkbench.colReturnNum')}</TableHead>
                        <TableHead>{t('cartOps.returnWorkbench.colRefundNum')}</TableHead>
                        <TableHead>{t('cartOps.returnWorkbench.colInvoiceNum')}</TableHead>
                        <TableHead>{t('cartOps.returnWorkbench.colCustomer')}</TableHead>
                        <TableHead>{t('cartOps.returnWorkbench.colAmount')}</TableHead>
                        <TableHead>{t('cartOps.returnWorkbench.colRefundStatus')}</TableHead>
                        <TableHead>{t('cartOps.returnWorkbench.colPayment')}</TableHead>
                        <TableHead>{t('cartOps.returnWorkbench.colInventory')}</TableHead>
                        <TableHead className="text-end">
                          {t('cartOps.returnWorkbench.colActions')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentReturns.map((ret) => (
                        <TableRow key={ret.id}>
                          <TableCell className="font-mono text-xs">{ret.returnNumber}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {ret.refund?.refundNumber ?? '—'}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {ret.originalInvoiceNumber}
                          </TableCell>
                          <TableCell className="text-xs">{ret.customerName}</TableCell>
                          <TableCell className="font-mono text-xs tabular-nums">
                            {currencySymbol}
                            {Number(ret.refund?.totalAmount ?? ret.totalRefundAmount).toFixed(2)}
                          </TableCell>
                          <TableCell>
                            {ret.refund ? (
                              <RefundWorkflowStatusBadge status={ret.refund.status} />
                            ) : (
                              <Badge variant={ret.status === 'POSTED' ? 'default' : 'secondary'}>
                                {ret.status}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            {ret.refund ? (
                              <RefundPaymentStatusBadge status={ret.refund.paymentStatus} />
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {ret.refund ? (
                              <RefundInventoryStatusBadge status={ret.refund.inventoryStatus} />
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-end">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                onClick={() => setSelectedReturnId(ret.id)}
                              >
                                <Eye className="me-1 h-3.5 w-3.5" />
                                {t('cartOps.returnWorkbench.viewDetails')}
                              </Button>
                              {canNotify && isReturnNotifiable(ret) && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-xs"
                                  onClick={() =>
                                    handleNotifyApprover({
                                      id: ret.id,
                                      returnNumber: ret.returnNumber,
                                      refundNumber: ret.refund?.refundNumber ?? null,
                                    })
                                  }
                                >
                                  <BellRing className="me-1 h-3.5 w-3.5" />
                                  {t('cartOps.returnWorkbench.notify')}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
