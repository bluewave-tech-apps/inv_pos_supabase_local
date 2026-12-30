/**
 * Commercial Sales Order Creation Wizard (Multi-Warehouse Allocation + Live Stock Balance Check)
 * Built with shadcn/ui, React Hook Form, Zod, TanStack Query, and Framer Motion.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Decimal from 'decimal.js';
import { format } from 'date-fns';
import { AnimatePresence, motion } from 'framer-motion';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  formatLocaleCurrency,
  formatLocaleNumber,
  getIntlLocale,
} from '@/lib/i18n/format';
import {
  getLocalizedSalesEntityName,
  translateSalesEnum,
  translateSalesValidationError,
} from '@/modules/sales/utils/sales-i18n';
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  User,
  Warehouse,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  getSalesOrderStockAvailabilityServerFn,
  resolveSalesOrderLinePriceServerFn,
} from '../api/sales-orders.api';
import { getEffectiveOverrideLimitPreviewServerFn } from '@/modules/pricing/api/price-override-policy.api';
import { resolveEffectiveSalesChannelServerFn } from '@/modules/sales-channels/api/sales-channel-assignments.api';
import { simulatePromotionsServerFn } from '@/modules/promotions/api/calculation.api';
import { DiscountBreakdownCard } from '@/modules/promotions/components/DiscountBreakdownCard';
import {
  SalesOrderCreateFormSchema,
  type SalesOrderCreateFormValues,
} from '../schemas/sales.schema';
import type {
  ItemStockAvailabilityDTO,
  StockAvailabilityPolicySummary,
  StockAvailabilityStatus,
} from '../services/sales-stock-availability.service';
import { SalesOrderLineStockBadge } from './orders/SalesOrderLineStockBadge';

export interface SalesOrderWizardCustomerOption {
  id: string;
  name: string;
  code: string;
}

export interface SalesOrderWizardBranchOption {
  id: string;
  name: string;
  code?: string;
}

export interface SalesOrderWizardWarehouseOption {
  id: string;
  name: string;
  code?: string;
  branchId: string;
  branchName: string;
  isCentral?: boolean;
  allowNegativeStock?: boolean;
  servicedBranchIds?: string[];
}

export interface SalesOrderWizardItemOption {
  id: string;
  productId: string;
  variantId: string;
  name: string;
  variantName?: string;
  sku: string;
  uomId: string;
  uomCode: string;
  productType: string;
  isStockTracked: boolean;
  defaultPrice?: string;
  defaultTaxRate: string;
}

export interface SalesOrderWizardCurrency {
  id: number;
  code: string;
  symbol: string;
  decimalPlaces: number;
}

export interface SalesOrderWizardLine {
  inventoryItemId: string;
  warehouseId: string;
  orderedQuantity: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
  priceListId?: string | null;
  priceListVersionId?: string | null;
  priceListCode?: string | null;
  priceListName?: string | null;
  basePrice?: string | null;
  priceSource?: string | null;
  pricingSnapshot?: unknown | null;
  manualPriceReason?: string | null;
}

export interface SalesOrderCreatePayload {
  customerId: string;
  branchId?: string;
  salesChannelId?: string;
  orderDate: string;
  deliveryDate?: string;
  notes?: string;
  lines: SalesOrderWizardLine[];
}

export interface SalesOrderFormOptions {
  customers: SalesOrderWizardCustomerOption[];
  branches: SalesOrderWizardBranchOption[];
  warehouses: SalesOrderWizardWarehouseOption[];
  items: SalesOrderWizardItemOption[];
  currency: SalesOrderWizardCurrency;
  policy: StockAvailabilityPolicySummary;
}

interface SalesOrderWizardProps {
  customers: SalesOrderWizardCustomerOption[];
  branches: SalesOrderWizardBranchOption[];
  warehouses: SalesOrderWizardWarehouseOption[];
  items: SalesOrderWizardItemOption[];
  currency?: SalesOrderWizardCurrency;
  policy?: StockAvailabilityPolicySummary;
  isSubmitting: boolean;
  submitError?: string | null;
  onSubmitOrder: (payload: SalesOrderCreatePayload) => Promise<void>;
  onCancel?: () => void;
}

interface ComputedLineStockState {
  hasSelection: boolean;
  isLoading: boolean;
  isStockTracked: boolean;
  quantityOnHand: string;
  quantityReserved: string;
  quantityAvailable: string;
  requestedTotalForPair: string;
  lineCountForPair: number;
  uomCode: string;
  allowNegativeStock: boolean;
  allowBackorders: boolean;
  status: StockAvailabilityStatus;
  isBlocked: boolean;
  maxSettableForThisLine: number;
}

function formatQuantityShort(raw: string): string {
  try {
    const dec = new Decimal(raw || '0');
    if (dec.isInteger()) return dec.toFixed(0);
    return dec.toFixed(4).replace(/\.?0+$/, '');
  } catch {
    return raw || '0';
  }
}

function computeLineFinancials(line: {
  orderedQuantity: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
}) {
  try {
    const qty = new Decimal(line.orderedQuantity || '0');
    const price = new Decimal(line.unitPrice || '0');
    const discPct = new Decimal(line.discountPercent || '0');
    const taxPct = new Decimal(line.taxRate || '0');
    const gross = qty.times(price);
    const disc = gross.times(discPct).dividedBy(100);
    const taxable = Decimal.max(0, gross.minus(disc));
    const tax = taxable.times(taxPct).dividedBy(100);
    const lineTotal = taxable.plus(tax);
    return { gross, disc, taxable, tax, lineTotal };
  } catch {
    return {
      gross: new Decimal(0),
      disc: new Decimal(0),
      taxable: new Decimal(0),
      tax: new Decimal(0),
      lineTotal: new Decimal(0),
    };
  }
}

export function SalesOrderWizard({
  customers,
  branches,
  warehouses,
  items,
  currency = { id: 1, code: 'EGP', symbol: 'EGP', decimalPlaces: 2 },
  policy = {
    allowBackorders: false,
    insufficientStockPolicy: 'REJECT_ORDER',
    requiresManagerApprovalForDiscount: true,
    maxUnapprovedDiscountPercent: '10.00',
  },
  isSubmitting,
  submitError,
  onSubmitOrder,
  onCancel,
}: SalesOrderWizardProps) {
  const { t, i18n } = useTranslation('sales');
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const firstItem = items[0];
  const firstWarehouse = warehouses[0];

  const form = useForm<SalesOrderCreateFormValues>({
    resolver: zodResolver(SalesOrderCreateFormSchema),
    mode: 'onChange',
    defaultValues: {
      customerId: customers[0]?.id ?? '',
      branchId: '',
      salesChannelId: '',
      orderDate: todayStr,
      deliveryDate: '',
      notes: '',
      lines: [
        {
          inventoryItemId: firstItem?.id ?? '',
          warehouseId: firstWarehouse?.id ?? '',
          orderedQuantity: '1',
          unitPrice: firstItem?.defaultPrice ?? '0.00',
          discountPercent: '0.00',
          taxRate: firstItem?.defaultTaxRate ?? '0.00',
          priceListId: null,
          priceListVersionId: null,
          priceListCode: null,
          priceListName: null,
          basePrice: null,
          priceSource: null,
          pricingSnapshot: null,
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'lines',
  });

  const watchedCustomerId = useWatch({ control: form.control, name: 'customerId' });
  const watchedBranchId = useWatch({ control: form.control, name: 'branchId' });
  const watchedSalesChannelId = useWatch({ control: form.control, name: 'salesChannelId' });
  const watchedOrderDate = useWatch({ control: form.control, name: 'orderDate' });
  const watchedLines = useWatch({ control: form.control, name: 'lines' });

  const effectiveChannelQuery = useQuery({
    queryKey: ['sales-channels', 'effective', watchedBranchId],
    queryFn: () =>
      resolveEffectiveSalesChannelServerFn({
        data: { branchId: watchedBranchId || undefined },
      }),
    staleTime: 60_000,
  });

  const effectiveOverridePolicyQuery = useQuery({
    queryKey: ['pricing', 'effective-override-policy', watchedSalesChannelId],
    queryFn: () =>
      getEffectiveOverrideLimitPreviewServerFn({
        data: {
          salesChannelId: watchedSalesChannelId || null,
        },
      }),
    staleTime: 60_000,
  });

  const promoLinesPayload = useMemo(
    () =>
      (watchedLines ?? [])
        .filter((l) => Boolean(l?.inventoryItemId))
        .map((l, idx) => {
          const itemMeta = items.find((it) => it.id === l.inventoryItemId);
          return {
            lineId: `so_wiz_line_${idx}`,
            inventoryItemId: l.inventoryItemId,
            productId: itemMeta?.productId ?? null,
            variantId: itemMeta?.variantId ?? null,
            quantity: l.orderedQuantity || '1',
            unitPrice: l.unitPrice || '0.00',
          };
        }),
    [watchedLines, items]
  );

  const promoPreviewQuery = useQuery({
    queryKey: [
      'sales-order',
      'promo-preview',
      watchedBranchId,
      watchedCustomerId,
      watchedSalesChannelId,
      promoLinesPayload.map((l) => `${l.inventoryItemId}:${l.quantity}:${l.unitPrice}`).join('|'),
    ],
    queryFn: () =>
      simulatePromotionsServerFn({
        data: {
          branchId: watchedBranchId || '1',
          channel: 'DIRECT_SALES',
          salesChannelId: watchedSalesChannelId || null,
          customerId: watchedCustomerId || null,
          lines: promoLinesPayload,
        },
      }),
    enabled: promoLinesPayload.length > 0 && Boolean(watchedBranchId),
    staleTime: 15_000,
  });

  useEffect(() => {
    const res = effectiveChannelQuery.data;
    if (!res) return;
    if (!watchedSalesChannelId && res.resolvedChannelId) {
      form.setValue('salesChannelId', res.resolvedChannelId, { shouldDirty: false });
    }
  }, [effectiveChannelQuery.data, form, watchedSalesChannelId]);

  // Track lines whose unitPrice was manually edited by the user, plus async price resolution state
  const manualPriceFieldIdsRef = useRef<Set<string>>(new Set());
  const priceRequestSeqRef = useRef<Record<string, number>>({});
  const [resolvingPriceFieldIds, setResolvingPriceFieldIds] = useState<Record<string, boolean>>({});
  const didInitialResolveRef = useRef(false);

  const itemsById = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const branchesById = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);
  const warehousesById = useMemo(() => new Map(warehouses.map((w) => [w.id, w])), [warehouses]);

  const sortedUniqueItemIds = useMemo(() => {
    const ids = new Set<string>();
    for (const line of watchedLines ?? []) {
      if (line?.inventoryItemId) ids.add(line.inventoryItemId);
    }
    return Array.from(ids).sort();
  }, [watchedLines]);

  const stockQuery = useQuery({
    queryKey: ['sales-order-stock-availability', sortedUniqueItemIds],
    queryFn: () =>
      getSalesOrderStockAvailabilityServerFn({
        data: { inventoryItemIds: sortedUniqueItemIds },
      }),
    enabled: sortedUniqueItemIds.length > 0,
    staleTime: 15_000,
    placeholderData: keepPreviousData,
  });

  const effectivePolicy = stockQuery.data?.policy ?? policy;

  const stockByItemMap = useMemo(() => {
    const map = new Map<string, ItemStockAvailabilityDTO>();
    for (const item of stockQuery.data?.items ?? []) {
      map.set(item.inventoryItemId, item);
    }
    return map;
  }, [stockQuery.data]);

  const resolveLinePrice = useCallback(
    async (
      fieldId: string,
      params: {
        inventoryItemId: string;
        quantity: string;
        customerId?: string;
        branchId?: string;
      },
      options?: { force?: boolean }
    ) => {
      if (!params.inventoryItemId) return;
      if (!options?.force && manualPriceFieldIdsRef.current.has(fieldId)) return;

      const seq = (priceRequestSeqRef.current[fieldId] ?? 0) + 1;
      priceRequestSeqRef.current[fieldId] = seq;
      setResolvingPriceFieldIds((prev) => ({ ...prev, [fieldId]: true }));

      try {
        const qtyVal = Number(params.quantity) > 0 ? params.quantity : '1';
        const res = await resolveSalesOrderLinePriceServerFn({
          data: {
            inventoryItemId: params.inventoryItemId,
            quantity: qtyVal,
            customerId: params.customerId || undefined,
            branchId: params.branchId || undefined,
            salesChannelId: watchedSalesChannelId || undefined,
          },
        });

        // Ignore stale responses or lines manually overridden while request was in flight
        if (priceRequestSeqRef.current[fieldId] !== seq) return;
        if (!options?.force && manualPriceFieldIdsRef.current.has(fieldId)) return;

        const currentIdx = fields.findIndex((f) => f.id === fieldId);
        if (currentIdx === -1) return;

        if (res.status === 'RESOLVED' && res.unitPrice !== null) {
          if (options?.force) {
            manualPriceFieldIdsRef.current.delete(fieldId);
          }
          const formatted = new Decimal(res.unitPrice).toFixed(
            Math.max(2, Math.min(4, currency.decimalPlaces || 2))
          );
          form.setValue(`lines.${currentIdx}.unitPrice`, formatted, {
            shouldValidate: true,
            shouldDirty: true,
          });
          form.setValue(`lines.${currentIdx}.priceListId`, res.priceListId);
          form.setValue(`lines.${currentIdx}.priceListVersionId`, res.priceListVersionId);
          form.setValue(`lines.${currentIdx}.priceListCode`, res.priceListCode);
          form.setValue(`lines.${currentIdx}.priceListName`, res.priceListName);
          form.setValue(`lines.${currentIdx}.basePrice`, res.basePrice);
          form.setValue(`lines.${currentIdx}.priceSource`, res.priceSource);
          form.setValue(`lines.${currentIdx}.pricingSnapshot`, res.pricingSnapshot);
        } else {
          form.setValue(`lines.${currentIdx}.priceListId`, null);
          form.setValue(`lines.${currentIdx}.priceListVersionId`, null);
          form.setValue(`lines.${currentIdx}.priceListCode`, null);
          form.setValue(`lines.${currentIdx}.priceListName`, null);
          form.setValue(`lines.${currentIdx}.basePrice`, null);
          form.setValue(`lines.${currentIdx}.priceSource`, null);
          form.setValue(`lines.${currentIdx}.pricingSnapshot`, null);
        }
      } catch {
        // Leave existing unit price untouched on transient lookup failure
      } finally {
        if (priceRequestSeqRef.current[fieldId] === seq) {
          setResolvingPriceFieldIds((prev) => {
            const next = { ...prev };
            delete next[fieldId];
            return next;
          });
        }
      }
    },
    [currency.decimalPlaces, fields, form]
  );

  // Initial price resolution for the preselected first line
  useEffect(() => {
    if (didInitialResolveRef.current) return;
    const firstField = fields[0];
    const firstLine = watchedLines?.[0];
    if (firstField && firstLine?.inventoryItemId) {
      didInitialResolveRef.current = true;
      void resolveLinePrice(firstField.id, {
        inventoryItemId: firstLine.inventoryItemId,
        quantity: firstLine.orderedQuantity || '1',
        customerId: watchedCustomerId,
        branchId: watchedBranchId,
      });
    }
  }, [fields, resolveLinePrice, watchedBranchId, watchedCustomerId, watchedLines]);

  // Re-resolve non-manual line prices when Customer, Branch, or Sales Channel changes;
  // prompt if Customer changed while manual price overrides exist
  const [customerRepricePromptOpen, setCustomerRepricePromptOpen] = useState(false);
  const prevContextRef = useRef({
    customerId: customers[0]?.id ?? '',
    branchId: '',
    salesChannelId: '',
  });
  useEffect(() => {
    const prev = prevContextRef.current;
    const customerChanged = prev.customerId !== watchedCustomerId;
    const branchChanged = prev.branchId !== (watchedBranchId ?? '');
    const channelChanged = prev.salesChannelId !== (watchedSalesChannelId ?? '');
    if (!customerChanged && !branchChanged && !channelChanged) {
      return;
    }
    prevContextRef.current = {
      customerId: watchedCustomerId,
      branchId: watchedBranchId ?? '',
      salesChannelId: watchedSalesChannelId ?? '',
    };

    if (customerChanged && manualPriceFieldIdsRef.current.size > 0) {
      setCustomerRepricePromptOpen(true);
    }

    fields.forEach((field, idx) => {
      const line = watchedLines?.[idx];
      if (!line?.inventoryItemId || manualPriceFieldIdsRef.current.has(field.id)) return;
      void resolveLinePrice(field.id, {
        inventoryItemId: line.inventoryItemId,
        quantity: line.orderedQuantity || '1',
        customerId: watchedCustomerId,
        branchId: watchedBranchId,
      });
    });
  }, [fields, resolveLinePrice, watchedBranchId, watchedCustomerId, watchedLines, watchedSalesChannelId]);

  const handleConfirmOverwriteManualOverrides = () => {
    setCustomerRepricePromptOpen(false);
    fields.forEach((field, idx) => {
      const line = watchedLines?.[idx];
      if (!line?.inventoryItemId) return;
      if (manualPriceFieldIdsRef.current.has(field.id)) {
        void resolveLinePrice(
          field.id,
          {
            inventoryItemId: line.inventoryItemId,
            quantity: line.orderedQuantity || '1',
            customerId: watchedCustomerId,
            branchId: watchedBranchId,
          },
          { force: true }
        );
      }
    });
  };

  // Aggregate requested quantities per (inventoryItemId, warehouseId) across all lines
  const pairTotals = useMemo(() => {
    const map = new Map<string, { totalQty: Decimal; count: number }>();
    for (const line of watchedLines ?? []) {
      if (!line?.inventoryItemId || !line?.warehouseId) continue;
      const key = `${line.inventoryItemId}:${line.warehouseId}`;
      let qtyDec = new Decimal(0);
      try {
        qtyDec = new Decimal(line.orderedQuantity || '0');
      } catch {
        qtyDec = new Decimal(0);
      }
      const existing = map.get(key);
      if (existing) {
        existing.totalQty = existing.totalQty.plus(qtyDec);
        existing.count += 1;
      } else {
        map.set(key, { totalQty: qtyDec, count: 1 });
      }
    }
    return map;
  }, [watchedLines]);

  // Compute stock availability state per line
  const linesStockStates: ComputedLineStockState[] = useMemo(() => {
    const allowPolicyBackorder =
      effectivePolicy.allowBackorders ||
      effectivePolicy.insufficientStockPolicy === 'BACKORDER_REMAINDER';

    return (watchedLines ?? []).map((line) => {
      const hasSelection = Boolean(line?.inventoryItemId && line?.warehouseId);
      const itemOption = line?.inventoryItemId ? itemsById.get(line.inventoryItemId) : undefined;
      const whOption = line?.warehouseId ? warehousesById.get(line.warehouseId) : undefined;
      const itemStock = line?.inventoryItemId ? stockByItemMap.get(line.inventoryItemId) : undefined;
      const whStock = itemStock?.warehouses.find((w) => w.warehouseId === line?.warehouseId);

      const isStockTracked = itemStock?.isStockTracked ?? itemOption?.isStockTracked ?? true;
      const uomCode = itemStock?.uomCode ?? itemOption?.uomCode ?? t('common.unitFallback');
      const allowNegativeStock =
        whStock?.allowNegativeStock ?? whOption?.allowNegativeStock ?? false;

      if (!hasSelection) {
        return {
          hasSelection: false,
          isLoading: false,
          isStockTracked,
          quantityOnHand: '0.0000',
          quantityReserved: '0.0000',
          quantityAvailable: '0.0000',
          requestedTotalForPair: '0.0000',
          lineCountForPair: 0,
          uomCode,
          allowNegativeStock,
          allowBackorders: allowPolicyBackorder,
          status: 'AVAILABLE',
          isBlocked: false,
          maxSettableForThisLine: 0,
        };
      }

      if (!itemStock && stockQuery.isFetching) {
        return {
          hasSelection: true,
          isLoading: true,
          isStockTracked,
          quantityOnHand: '0.0000',
          quantityReserved: '0.0000',
          quantityAvailable: '0.0000',
          requestedTotalForPair: '0.0000',
          lineCountForPair: 1,
          uomCode,
          allowNegativeStock,
          allowBackorders: allowPolicyBackorder,
          status: 'AVAILABLE',
          isBlocked: false,
          maxSettableForThisLine: 0,
        };
      }

      if (!isStockTracked) {
        return {
          hasSelection: true,
          isLoading: false,
          isStockTracked: false,
          quantityOnHand: '0.0000',
          quantityReserved: '0.0000',
          quantityAvailable: '0.0000',
          requestedTotalForPair: line.orderedQuantity || '0',
          lineCountForPair: 1,
          uomCode,
          allowNegativeStock,
          allowBackorders: allowPolicyBackorder,
          status: 'NOT_TRACKED',
          isBlocked: false,
          maxSettableForThisLine: 0,
        };
      }

      const onHandStr = whStock?.quantityOnHand ?? '0.0000';
      const reservedStr = whStock?.quantityReserved ?? '0.0000';
      const availStr = whStock?.quantityAvailable ?? '0.0000';
      const availDec = new Decimal(availStr);

      const pairKey = `${line.inventoryItemId}:${line.warehouseId}`;
      const pairInfo = pairTotals.get(pairKey);
      const totalPairQty = pairInfo?.totalQty ?? new Decimal(line.orderedQuantity || '0');
      const lineCountForPair = pairInfo?.count ?? 1;

      let thisLineQty = new Decimal(0);
      try {
        thisLineQty = new Decimal(line.orderedQuantity || '0');
      } catch {
        thisLineQty = new Decimal(0);
      }

      const otherLinesQty = Decimal.max(0, totalPairQty.minus(thisLineQty));
      const maxSettable = Decimal.max(0, availDec.minus(otherLinesQty));
      const shortage = Decimal.max(0, totalPairQty.minus(availDec));
      const allowOverride = allowNegativeStock || allowPolicyBackorder;

      let status: StockAvailabilityStatus = 'AVAILABLE';
      if (shortage.gt(0)) {
        if (availDec.lte(0)) {
          status = allowOverride ? 'OUT_OF_STOCK_BACKORDER_ALLOWED' : 'OUT_OF_STOCK_BLOCKED';
        } else {
          status = allowOverride ? 'INSUFFICIENT_BACKORDER_ALLOWED' : 'INSUFFICIENT_BLOCKED';
        }
      }

      const isBlocked =
        status === 'INSUFFICIENT_BLOCKED' || status === 'OUT_OF_STOCK_BLOCKED';

      return {
        hasSelection: true,
        isLoading: false,
        isStockTracked: true,
        quantityOnHand: onHandStr,
        quantityReserved: reservedStr,
        quantityAvailable: availStr,
        requestedTotalForPair: totalPairQty.toFixed(4),
        lineCountForPair,
        uomCode,
        allowNegativeStock,
        allowBackorders: allowPolicyBackorder,
        status,
        isBlocked,
        maxSettableForThisLine: Number(maxSettable.toFixed(4)),
      };
    });
  }, [
    effectivePolicy.allowBackorders,
    effectivePolicy.insufficientStockPolicy,
    itemsById,
    pairTotals,
    stockByItemMap,
    stockQuery.isFetching,
    warehousesById,
    watchedLines,
  ]);

  const blockedLines = useMemo(() => {
    const out: Array<{ idx: number; sku: string; warehouseName: string; available: string; requested: string; uomCode: string }> = [];
    linesStockStates.forEach((st, idx) => {
      if (!st.isBlocked) return;
      const line = watchedLines?.[idx];
      const item = line?.inventoryItemId ? itemsById.get(line.inventoryItemId) : undefined;
      const wh = line?.warehouseId ? warehousesById.get(line.warehouseId) : undefined;
      out.push({
        idx,
        sku: item?.sku ?? t('common.itemFallback'),
        warehouseName: wh?.name ?? t('common.warehouseFallback'),
        available: st.quantityAvailable,
        requested: st.requestedTotalForPair,
        uomCode: st.uomCode,
      });
    });
    return out;
  }, [itemsById, linesStockStates, t, warehousesById, watchedLines]);

  const isAnyStockUnresolved = linesStockStates.some((st) => st.isLoading);
  const hasBlockedStock = blockedLines.length > 0;

  // Derived branch display when Branch selector is left empty
  const resolvedBranchInfo = useMemo(() => {
    if (watchedBranchId) {
      const selected = branchesById.get(watchedBranchId);
      return {
        isAuto: false,
        name: selected?.name ?? t('wizard.optionMeta.selectedBranch'),
      };
    }
    const firstLineWhId = watchedLines?.[0]?.warehouseId;
    const firstWh = firstLineWhId ? warehousesById.get(firstLineWhId) : undefined;
    if (firstWh) {
      return {
        isAuto: true,
        name: firstWh.branchName,
      };
    }
    const fallbackBranch = branches[0];
    return {
      isAuto: true,
      name: fallbackBranch?.name ?? t('wizard.optionMeta.companyDefaultBranch'),
    };
  }, [branches, branchesById, t, warehousesById, watchedBranchId, watchedLines]);

  // Financial totals
  const totals = useMemo(() => {
    let subtotal = new Decimal(0);
    let discountTotal = new Decimal(0);
    let taxTotal = new Decimal(0);
    let grandTotal = new Decimal(0);
    let totalUnits = new Decimal(0);
    let maxDiscountPct = 0;

    for (const line of watchedLines ?? []) {
      const f = computeLineFinancials(line);
      subtotal = subtotal.plus(f.gross);
      discountTotal = discountTotal.plus(f.disc);
      taxTotal = taxTotal.plus(f.tax);
      grandTotal = grandTotal.plus(f.lineTotal);
      try {
        totalUnits = totalUnits.plus(new Decimal(line.orderedQuantity || '0'));
      } catch {
        // ignore invalid intermediate input
      }
      const dPct = Number(line.discountPercent || '0');
      if (!Number.isNaN(dPct) && dPct > maxDiscountPct) {
        maxDiscountPct = dPct;
      }
    }

    const requiresDiscountApproval =
      effectivePolicy.requiresManagerApprovalForDiscount &&
      maxDiscountPct > Number(effectivePolicy.maxUnapprovedDiscountPercent || '10');

    return {
      subtotal,
      discountTotal,
      taxTotal,
      grandTotal,
      totalUnits,
      requiresDiscountApproval,
      maxDiscountPct,
    };
  }, [
    effectivePolicy.maxUnapprovedDiscountPercent,
    effectivePolicy.requiresManagerApprovalForDiscount,
    watchedLines,
  ]);

  // Combobox options
  const customerOptions: ComboboxOption[] = useMemo(
    () =>
      customers.map((c) => ({
        value: c.id,
        label: c.name,
        badge: c.code,
        keywords: [c.name, c.code],
      })),
    [customers]
  );

  const branchOptions: ComboboxOption[] = useMemo(
    () =>
      branches.map((b) => ({
        value: b.id,
        label: b.name,
        badge: b.code,
        keywords: [b.name, b.code ?? ''],
      })),
    [branches]
  );

  const itemOptions: ComboboxOption[] = useMemo(
    () =>
      items.map((it) => ({
        value: it.id,
        label: it.name,
        subLabel: t('wizard.optionMeta.itemSubLabel', {
          sku: it.sku,
          uom: it.uomCode,
          nonStock: !it.isStockTracked ? t('wizard.optionMeta.nonStockSuffix') : '',
        }),
        badge: it.sku,
        keywords: [it.sku, it.name, it.variantName ?? '', it.uomCode],
      })),
    [items, t]
  );

  // Build prioritized warehouse options per selected product & selected branch
  const getWarehouseOptionsForLine = useCallback(
    (inventoryItemId: string): ComboboxOption[] => {
      const itemStock = inventoryItemId ? stockByItemMap.get(inventoryItemId) : undefined;
      const itemMeta = inventoryItemId ? itemsById.get(inventoryItemId) : undefined;

      const sorted = [...warehouses].sort((a, b) => {
        if (watchedBranchId) {
          const rank = (w: SalesOrderWizardWarehouseOption) => {
            if (w.branchId === watchedBranchId) return 0;
            if (w.servicedBranchIds?.includes(watchedBranchId) || w.isCentral) return 1;
            return 2;
          };
          const diff = rank(a) - rank(b);
          if (diff !== 0) return diff;
        }
        if (Boolean(a.isCentral) !== Boolean(b.isCentral)) {
          return a.isCentral ? -1 : 1;
        }
        return a.name.localeCompare(b.name, getIntlLocale(i18n.language));
      });

      return sorted.map((wh) => {
        const whStock = itemStock?.warehouses.find((w) => w.warehouseId === wh.id);
        const isBranchMatch = Boolean(watchedBranchId && wh.branchId === watchedBranchId);
        const isServicing = Boolean(
          watchedBranchId && wh.servicedBranchIds?.includes(watchedBranchId)
        );

        const tags: string[] = [wh.branchName];
        if (isBranchMatch) tags.push(t('wizard.optionMeta.selectedBranch'));
        else if (isServicing) tags.push(t('wizard.optionMeta.servicesBranch'));
        if (wh.isCentral) tags.push(t('wizard.optionMeta.central'));
        if (wh.allowNegativeStock) tags.push(t('wizard.optionMeta.negStockOk'));

        let stockBadge: string | undefined;
        if (inventoryItemId) {
          if (itemMeta && !itemMeta.isStockTracked) {
            stockBadge = t('wizard.optionMeta.nonStock');
          } else if (whStock) {
            const avail = new Decimal(whStock.quantityAvailable);
            stockBadge = avail.gt(0)
              ? t('wizard.optionMeta.avail', {
                  qty: formatQuantityShort(whStock.quantityAvailable),
                  uom: itemStock?.uomCode ?? '',
                })
              : t('wizard.optionMeta.outOfStock');
          } else if (stockQuery.isFetching) {
            stockBadge = t('wizard.optionMeta.checking');
          }
        }

        return {
          value: wh.id,
          label: wh.name,
          subLabel: tags.join(' • '),
          badge: stockBadge,
          keywords: [
            wh.name,
            wh.code ?? '',
            wh.branchName,
            wh.isCentral ? t('wizard.optionMeta.centralSearchKeyword') : '',
          ],
        };
      });
    },
    [i18n.language, itemsById, stockByItemMap, stockQuery.isFetching, t, warehouses, watchedBranchId]
  );

  const handleAddLine = () => {
    const preferredWarehouse =
      (watchedBranchId
        ? warehouses.find((w) => w.branchId === watchedBranchId)
        : undefined) ??
      warehouses[0];

    const defaultItem = items[0];
    append({
      inventoryItemId: defaultItem?.id ?? '',
      warehouseId: preferredWarehouse?.id ?? '',
      orderedQuantity: '1',
      unitPrice: defaultItem?.defaultPrice ?? '0.00',
      discountPercent: '0.00',
      taxRate: defaultItem?.defaultTaxRate ?? '0.00',
      priceListId: null,
      priceListVersionId: null,
      priceListCode: null,
      priceListName: null,
      basePrice: null,
      priceSource: null,
      pricingSnapshot: null,
    });
  };

  // Resolve price for newly appended lines when they appear with a preselected item
  const knownFieldIdsRef = useRef<Set<string>>(new Set(fields.map((f) => f.id)));
  useEffect(() => {
    for (let i = 0; i < fields.length; i += 1) {
      const f = fields[i];
      if (!knownFieldIdsRef.current.has(f.id)) {
        knownFieldIdsRef.current.add(f.id);
        const line = watchedLines?.[i];
        if (line?.inventoryItemId) {
          void resolveLinePrice(f.id, {
            inventoryItemId: line.inventoryItemId,
            quantity: line.orderedQuantity || '1',
            customerId: watchedCustomerId,
            branchId: watchedBranchId,
          });
        }
      }
    }
  }, [fields, resolveLinePrice, watchedBranchId, watchedCustomerId, watchedLines]);

  const channelOptions: ComboboxOption[] = useMemo(
    () =>
      (effectiveChannelQuery.data?.allowedChannels ?? []).map((ch) => ({
        value: ch.id,
        label: getLocalizedSalesEntityName(ch as { name: string; nameAr?: string | null }, i18n.language),
        badge: ch.isDefault
          ? t('wizard.optionMeta.channelDefault', { code: ch.code })
          : ch.code,
        keywords: [ch.name, ch.code, ch.channelTypeCode],
      })),
    [effectiveChannelQuery.data, i18n.language, t]
  );

  const hasUnresolvedChannelConflict =
    effectiveChannelQuery.data?.status === 'CONFLICT_REQUIRES_SELECTION' &&
    !watchedSalesChannelId;

  const onFormSubmit = form.handleSubmit(async (values) => {
    if (hasBlockedStock || isAnyStockUnresolved || hasUnresolvedChannelConflict) return;

    await onSubmitOrder({
      customerId: values.customerId,
      branchId: values.branchId?.trim() ? values.branchId.trim() : undefined,
      salesChannelId: values.salesChannelId?.trim() ? values.salesChannelId.trim() : undefined,
      orderDate: values.orderDate,
      deliveryDate: values.deliveryDate?.trim() ? values.deliveryDate.trim() : undefined,
      notes: values.notes?.trim() ? values.notes.trim() : undefined,
      lines: values.lines.map((l) => ({
        inventoryItemId: l.inventoryItemId,
        warehouseId: l.warehouseId,
        orderedQuantity: l.orderedQuantity,
        unitPrice: l.unitPrice,
        discountPercent: l.discountPercent || '0.00',
        taxRate: l.taxRate || '0.00',
        priceListId: l.priceListId ?? null,
        priceListVersionId: l.priceListVersionId ?? null,
        priceListCode: l.priceListCode ?? null,
        priceListName: l.priceListName ?? null,
        basePrice: l.basePrice ?? null,
        priceSource: l.priceSource ?? null,
        pricingSnapshot: l.pricingSnapshot ?? null,
        manualPriceReason: l.manualPriceReason ?? null,
      })),
    });
  });

  const currencyDecimals = Math.max(2, Math.min(4, currency.decimalPlaces || 2));
  const currencyCode = currency.code || 'EGP';
  const currencyPrefix = currency.symbol || currency.code || 'EGP';

  return (
    <TooltipProvider delayDuration={200}>
      <form onSubmit={onFormSubmit} className="space-y-6" noValidate>
        {/* Header / Commercial Context Card */}
        <Card className="shadow-sm border-border/70">
          <CardHeader className="border-b border-border/60 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  {t('wizard.title')}
                </CardTitle>
                <CardDescription className="mt-1">
                  {t('wizard.subtitle')}
                </CardDescription>
              </div>
              <Badge variant="outline" className="self-start sm:self-center gap-1.5 px-2.5 py-1">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                {resolvedBranchInfo.isAuto
                  ? t('wizard.autoBranchBadge', { name: resolvedBranchInfo.name })
                  : t('wizard.branchBadge', { name: resolvedBranchInfo.name })}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Customer */}
            <div className="space-y-1.5">
              <Label htmlFor="so-customer" className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-muted-foreground" />
                {t('wizard.customerLabel')} <span className="text-destructive">*</span>
              </Label>
              <Controller
                control={form.control}
                name="customerId"
                render={({ field, fieldState }) => (
                  <>
                    <Combobox
                      id="so-customer"
                      options={customerOptions}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder={t('wizard.customerPlaceholder')}
                      searchPlaceholder={t('wizard.customerSearch')}
                      emptyText={t('wizard.customerEmpty')}
                      error={Boolean(fieldState.error)}
                    />
                    {fieldState.error && (
                      <p className="text-[11px] text-destructive">
                        {translateSalesValidationError(t, fieldState.error.message)}
                      </p>
                    )}
                  </>
                )}
              />
            </div>

            {/* Branch (Optional) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="so-branch" className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                  {t('wizard.branchLabel')}{' '}
                  <span className="text-[10px] text-muted-foreground">{t('common.optional')}</span>
                </Label>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent>
                    {t('wizard.branchTooltip')}
                  </TooltipContent>
                </Tooltip>
              </div>
              <Controller
                control={form.control}
                name="branchId"
                render={({ field }) => (
                  <Combobox
                    id="so-branch"
                    options={branchOptions}
                    value={field.value || ''}
                    onChange={field.onChange}
                    allowClear
                    clearLabel={t('wizard.branchPlaceholder')}
                    placeholder={t('wizard.branchPlaceholder')}
                    searchPlaceholder={t('wizard.branchSearch')}
                    emptyText={t('wizard.branchEmpty')}
                  />
                )}
              />
              {!watchedBranchId && (
                <p className="text-[11px] text-muted-foreground">
                  {t('wizard.branchAutoHelper', { name: resolvedBranchInfo.name })}
                </p>
              )}
            </div>

            {/* Sales Channel (Resolved Default or Conflict Prompt) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="so-sales-channel" className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-muted-foreground" />
                  {t('wizard.salesChannelLabel')}
                </Label>
                {effectiveChannelQuery.data?.resolutionSource &&
                  effectiveChannelQuery.data.resolutionSource !== 'NONE' && (
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                      {translateSalesEnum(
                        t,
                        'resolutionSource',
                        effectiveChannelQuery.data.resolutionSource
                      )}
                    </Badge>
                  )}
              </div>
              <Controller
                control={form.control}
                name="salesChannelId"
                render={({ field }) => (
                  <Combobox
                    id="so-sales-channel"
                    options={channelOptions}
                    value={field.value || ''}
                    onChange={field.onChange}
                    disabled={
                      effectiveChannelQuery.data != null &&
                      !effectiveChannelQuery.data.canSwitchChannel &&
                      Boolean(effectiveChannelQuery.data.resolvedChannelId)
                    }
                    placeholder={
                      hasUnresolvedChannelConflict
                        ? t('wizard.salesChannelConflictPlaceholder')
                        : t('wizard.salesChannelPlaceholder')
                    }
                    searchPlaceholder={t('wizard.salesChannelSearch')}
                    emptyText={t('wizard.salesChannelEmpty')}
                  />
                )}
              />
              {hasUnresolvedChannelConflict && (
                <p className="text-[11px] text-[var(--status-amber-text)] flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                  {t('wizard.channelConflictWarning')}
                </p>
              )}
            </div>

            {/* Order Date */}
            <div className="space-y-1.5">
              <Label htmlFor="so-order-date" className="flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-muted-foreground" />
                {t('wizard.orderDateLabel')} <span className="text-destructive">*</span>
              </Label>
              <Controller
                control={form.control}
                name="orderDate"
                render={({ field, fieldState }) => (
                  <>
                    <DatePicker
                      id="so-order-date"
                      value={field.value}
                      onChange={field.onChange}
                      placeholder={t('wizard.orderDatePlaceholder')}
                    />
                    {fieldState.error && (
                      <p className="text-[11px] text-destructive">
                        {translateSalesValidationError(t, fieldState.error.message)}
                      </p>
                    )}
                  </>
                )}
              />
            </div>

            {/* Expected Delivery Date */}
            <div className="space-y-1.5">
              <Label htmlFor="so-delivery-date" className="flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-muted-foreground" />
                {t('wizard.deliveryDateLabel')}
              </Label>
              <Controller
                control={form.control}
                name="deliveryDate"
                render={({ field, fieldState }) => (
                  <>
                    <DatePicker
                      id="so-delivery-date"
                      value={field.value || undefined}
                      onChange={field.onChange}
                      minDate={watchedOrderDate || undefined}
                      allowClear
                      placeholder={t('wizard.deliveryDatePlaceholder')}
                    />
                    {fieldState.error && (
                      <p className="text-[11px] text-destructive">
                        {translateSalesValidationError(t, fieldState.error.message)}
                      </p>
                    )}
                  </>
                )}
              />
            </div>
          </CardContent>
        </Card>

        {/* Order Lines & Multi-Warehouse Allocation Card */}
        <Card className="shadow-sm border-border/70">
          <CardHeader className="border-b border-border/60 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <CardTitle className="text-base flex items-center gap-2">
                  <Warehouse className="w-4 h-4 text-primary" />
                  {t('wizard.linesHeading')}
                </CardTitle>

                {sortedUniqueItemIds.length > 0 && (
                  <>
                    {isAnyStockUnresolved ? (
                      <Badge variant="secondary" className="gap-1 text-[11px]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        {t('wizard.verifyingStock')}
                      </Badge>
                    ) : hasBlockedStock ? (
                      <Badge variant="destructive" className="gap-1 text-[11px]">
                        <AlertTriangle className="h-3 w-3" />
                        {t('wizard.lineShortageCount', { count: blockedLines.length })}
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="gap-1 text-[11px] border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)]"
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {t('wizard.stockVerified')}
                      </Badge>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => stockQuery.refetch()}
                  disabled={stockQuery.isFetching || sortedUniqueItemIds.length === 0}
                  className="h-8 text-xs"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 me-1.5 ${stockQuery.isFetching ? 'animate-spin' : ''}`}
                  />
                  {t('wizard.refreshStock')}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleAddLine}>
                  <Plus className="w-3.5 h-3.5 me-1.5" />
                  {t('wizard.addLine')}
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-3">
            <AnimatePresence initial={false}>
              {fields.map((field, idx) => {
                const line = watchedLines?.[idx];
                const stockState = linesStockStates[idx];
                const lineFin = line
                  ? computeLineFinancials(line)
                  : { lineTotal: new Decimal(0), disc: new Decimal(0) };
                const warehouseOptions = getWarehouseOptionsForLine(line?.inventoryItemId ?? '');
                const isPriceResolving = Boolean(resolvingPriceFieldIds[field.id]);
                const discountNum = Number(line?.discountPercent || '0');
                const exceedsUnapprovedDiscount =
                  effectivePolicy.requiresManagerApprovalForDiscount &&
                  !Number.isNaN(discountNum) &&
                  discountNum > Number(effectivePolicy.maxUnapprovedDiscountPercent || '10');

                return (
                  <motion.div
                    key={field.id}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className={`p-3.5 rounded-lg border space-y-3 transition-colors ${
                      stockState?.isBlocked
                        ? 'border-destructive/60 bg-destructive/5'
                        : 'border-border/80 bg-muted/20'
                    }`}
                  >
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                      {/* Product / Item */}
                      <div className="lg:col-span-3 space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {t('wizard.productLabel')} <span className="text-destructive">*</span>
                        </Label>
                        <Controller
                          control={form.control}
                          name={`lines.${idx}.inventoryItemId`}
                          render={({ field: itemField, fieldState }) => (
                            <>
                              <Combobox
                                options={itemOptions}
                                value={itemField.value}
                                onChange={(newItemId) => {
                                  itemField.onChange(newItemId);
                                  manualPriceFieldIdsRef.current.delete(field.id);
                                  const selectedMeta = itemsById.get(newItemId);
                                  if (selectedMeta) {
                                    form.setValue(
                                      `lines.${idx}.taxRate`,
                                      selectedMeta.defaultTaxRate,
                                      { shouldValidate: true }
                                    );
                                  }
                                  void resolveLinePrice(
                                    field.id,
                                    {
                                      inventoryItemId: newItemId,
                                      quantity: line?.orderedQuantity || '1',
                                      customerId: watchedCustomerId,
                                      branchId: watchedBranchId,
                                    },
                                    { force: true }
                                  );
                                }}
                                placeholder={t('wizard.productPlaceholder')}
                                searchPlaceholder={t('wizard.productSearch')}
                                emptyText={t('wizard.productEmpty')}
                                triggerClassName="h-9 text-xs"
                                error={Boolean(fieldState.error)}
                              />
                              {fieldState.error && (
                                <p className="text-[11px] text-destructive">
                                  {translateSalesValidationError(t, fieldState.error.message)}
                                </p>
                              )}
                            </>
                          )}
                        />
                      </div>

                      {/* Fulfillment Warehouse */}
                      <div className="lg:col-span-3 space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {t('wizard.warehouseLabel')} <span className="text-destructive">*</span>
                        </Label>
                        <Controller
                          control={form.control}
                          name={`lines.${idx}.warehouseId`}
                          render={({ field: whField, fieldState }) => (
                            <>
                              <Combobox
                                options={warehouseOptions}
                                value={whField.value}
                                onChange={whField.onChange}
                                placeholder={t('wizard.warehousePlaceholder')}
                                searchPlaceholder={t('wizard.warehouseSearch')}
                                emptyText={t('wizard.warehouseEmpty')}
                                triggerClassName="h-9 text-xs"
                                error={Boolean(fieldState.error)}
                              />
                              {fieldState.error && (
                                <p className="text-[11px] text-destructive">
                                  {translateSalesValidationError(t, fieldState.error.message)}
                                </p>
                              )}
                            </>
                          )}
                        />
                      </div>

                      {/* Quantity */}
                      <div className="lg:col-span-1 space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {t('wizard.qtyLabel')} <span className="text-destructive">*</span>
                        </Label>
                        <Controller
                          control={form.control}
                          name={`lines.${idx}.orderedQuantity`}
                          render={({ field: qtyField, fieldState }) => (
                            <>
                              <Input
                                type="number"
                                min="0.0001"
                                step="any"
                                value={qtyField.value}
                                onChange={qtyField.onChange}
                                onBlur={() => {
                                  qtyField.onBlur();
                                  if (
                                    line?.inventoryItemId &&
                                    !manualPriceFieldIdsRef.current.has(field.id)
                                  ) {
                                    void resolveLinePrice(field.id, {
                                      inventoryItemId: line.inventoryItemId,
                                      quantity: qtyField.value || '1',
                                      customerId: watchedCustomerId,
                                      branchId: watchedBranchId,
                                    });
                                  }
                                }}
                                className={`h-9 text-xs font-mono ${
                                  fieldState.error || stockState?.isBlocked
                                    ? 'border-destructive focus-visible:ring-destructive'
                                    : ''
                                }`}
                              />
                              {fieldState.error && (
                                <p className="text-[11px] text-destructive">
                                  {translateSalesValidationError(t, fieldState.error.message)}
                                </p>
                              )}
                            </>
                          )}
                        />
                      </div>

                      {/* Unit Price */}
                      <div className="lg:col-span-2 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <Label className="text-[11px] text-muted-foreground">
                            {t('wizard.unitPriceLabel', { currency: currencyCode })}
                          </Label>
                          {line?.priceSource === 'MANUAL' ? (
                            <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                              {translateSalesEnum(t, 'priceSource', 'MANUAL')}
                            </Badge>
                          ) : line?.priceListCode ? (
                            <Badge
                              variant="secondary"
                              className="text-[9px] px-1 py-0 h-4 gap-0.5 max-w-[90px] truncate"
                              title={line.priceListName ?? line.priceListCode}
                            >
                              <Tag className="w-2.5 h-2.5 shrink-0" />
                              {line.priceListCode}
                            </Badge>
                          ) : null}
                        </div>
                        <Controller
                          control={form.control}
                          name={`lines.${idx}.unitPrice`}
                          render={({ field: priceField, fieldState }) => (
                            <>
                              <div className="flex items-center gap-1">
                                <Input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={priceField.value}
                                  onChange={(e) => {
                                    manualPriceFieldIdsRef.current.add(field.id);
                                    form.setValue(`lines.${idx}.priceSource`, 'MANUAL');
                                    priceField.onChange(e.target.value);
                                  }}
                                  className="h-9 text-xs font-mono"
                                />
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      disabled={!line?.inventoryItemId || isPriceResolving}
                                      onClick={() =>
                                        void resolveLinePrice(
                                          field.id,
                                          {
                                            inventoryItemId: line?.inventoryItemId ?? '',
                                            quantity: line?.orderedQuantity || '1',
                                            customerId: watchedCustomerId,
                                            branchId: watchedBranchId,
                                          },
                                          { force: true }
                                        )
                                      }
                                      className="h-9 w-8 shrink-0"
                                    >
                                      {isPriceResolving ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Sparkles className="w-3.5 h-3.5 text-primary" />
                                      )}
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {t('wizard.resolvePriceTooltip')}
                                  </TooltipContent>
                                </Tooltip>
                              </div>
                              {fieldState.error && (
                                <p className="text-[11px] text-destructive">
                                  {translateSalesValidationError(t, fieldState.error.message)}
                                </p>
                              )}
                              {(() => {
                                const refStr = line?.basePrice;
                                if (!refStr || line?.priceSource !== 'MANUAL') return null;
                                const refDec = new Decimal(refStr || '0');
                                const reqDec = new Decimal(priceField.value || '0');
                                const diffDec = reqDec.minus(refDec);
                                if (diffDec.isZero()) return null;
                                const pctDec = refDec.gt(0) && diffDec.lt(0)
                                  ? refDec.minus(reqDec).div(refDec).times(100)
                                  : new Decimal(0);
                                const maxLimit = Number(
                                  effectiveOverridePolicyQuery.data?.effectiveMaxDiscountPercent ??
                                    effectivePolicy.maxUnapprovedDiscountPercent ??
                                    '10'
                                );
                                const needsApproval =
                                  (diffDec.lt(0) && pctDec.gt(maxLimit)) ||
                                  (diffDec.gt(0) &&
                                    effectiveOverridePolicyQuery.data?.allowPriceIncrease === false);
                                return (
                                  <div className="mt-1 space-y-1 text-[10px]">
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="text-muted-foreground">
                                        {t('wizard.refPrice', {
                                          price: formatLocaleCurrency(
                                            refDec.toFixed(2),
                                            currencyCode,
                                            i18n.language
                                          ),
                                        })}
                                      </span>
                                      <span className={diffDec.lt(0) ? 'text-[var(--status-amber-text)]' : 'text-[var(--status-blue-text)]'}>
                                        ({diffDec.lt(0) ? `-${pctDec.toFixed(1)}%` : `+${diffDec.toFixed(2)}`})
                                      </span>
                                      <Badge
                                        variant={needsApproval ? 'destructive' : 'outline'}
                                        className="text-[9px] px-1 py-0 h-4"
                                      >
                                        {needsApproval
                                          ? t('wizard.approvalRequired')
                                          : t('wizard.withinAllowedLimit')}
                                      </Badge>
                                    </div>
                                    <Input
                                      placeholder={t('wizard.overrideReasonPlaceholder')}
                                      value={line.manualPriceReason ?? ''}
                                      onChange={(e) =>
                                        form.setValue(
                                          `lines.${idx}.manualPriceReason`,
                                          e.target.value
                                        )
                                      }
                                      className="h-7 text-[11px]"
                                    />
                                  </div>
                                );
                              })()}
                              {(() => {
                                const minPriceStr =
                                  (line?.pricingSnapshot as any)?.minimumSellingPrice
                                    ?.effectiveMinimumPrice ?? null;
                                if (!minPriceStr) return null;
                                const unitDec = new Decimal(priceField.value || '0');
                                const discPctDec = new Decimal(line?.discountPercent || '0').div(100);
                                const netUnitDec = unitDec.times(new Decimal(1).minus(discPctDec));
                                const minDec = new Decimal(minPriceStr);
                                if (netUnitDec.gte(minDec)) return null;
                                const shortfall = minDec.minus(netUnitDec);
                                return (
                                  <div className="mt-1 flex items-center gap-1 text-[10px] text-destructive">
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                    <span>
                                      {t('wizard.belowMinFloor', {
                                        floor: formatLocaleCurrency(
                                          minDec.toFixed(2),
                                          currencyCode,
                                          i18n.language
                                        ),
                                        shortfall: formatLocaleCurrency(
                                          shortfall.toFixed(2),
                                          currencyCode,
                                          i18n.language
                                        ),
                                      })}
                                    </span>
                                  </div>
                                );
                              })()}
                            </>
                          )}
                        />
                      </div>

                      {/* Discount % */}
                      <div className="lg:col-span-1 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <Label className="text-[11px] text-muted-foreground">
                            {t('wizard.discLabel')}
                          </Label>
                          {exceedsUnapprovedDiscount && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <ShieldAlert className="w-3.5 h-3.5 text-[var(--status-amber-text)] cursor-help" />
                              </TooltipTrigger>
                              <TooltipContent>
                                {t('wizard.discExceedsTooltip', {
                                  percent: effectivePolicy.maxUnapprovedDiscountPercent,
                                })}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                        <Controller
                          control={form.control}
                          name={`lines.${idx}.discountPercent`}
                          render={({ field: discField, fieldState }) => (
                            <>
                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                value={discField.value}
                                onChange={discField.onChange}
                                className={`h-9 text-xs font-mono ${
                                  exceedsUnapprovedDiscount ? 'border-amber-500/60' : ''
                                }`}
                              />
                              {fieldState.error && (
                                <p className="text-[11px] text-destructive">
                                  {translateSalesValidationError(t, fieldState.error.message)}
                                </p>
                              )}
                            </>
                          )}
                        />
                      </div>

                      {/* Tax % */}
                      <div className="lg:col-span-1 space-y-1">
                        <Label className="text-[11px] text-muted-foreground">
                          {t('wizard.taxLabel')}
                        </Label>
                        <Controller
                          control={form.control}
                          name={`lines.${idx}.taxRate`}
                          render={({ field: taxField, fieldState }) => (
                            <>
                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                value={taxField.value}
                                onChange={taxField.onChange}
                                className="h-9 text-xs font-mono"
                              />
                              {fieldState.error && (
                                <p className="text-[11px] text-destructive">
                                  {translateSalesValidationError(t, fieldState.error.message)}
                                </p>
                              )}
                            </>
                          )}
                        />
                      </div>

                      {/* Line Total + Remove */}
                      <div className="lg:col-span-1 flex lg:flex-col items-center lg:items-end justify-between gap-1 pt-1 lg:pt-0">
                        <span className="text-[11px] text-muted-foreground">
                          {t('wizard.totalLabel')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold font-mono tabular-nums">
                            {formatLocaleCurrency(
                              lineFin.lineTotal.toFixed(currencyDecimals),
                              currencyCode,
                              i18n.language
                            )}
                          </span>
                          {fields.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                manualPriceFieldIdsRef.current.delete(field.id);
                                remove(idx);
                              }}
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                              title={t('wizard.removeLineTitle')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Live Stock Balance Check Bar */}
                    <div className="pt-2 border-t border-border/50">
                      <SalesOrderLineStockBadge
                        hasSelection={stockState?.hasSelection ?? false}
                        isLoading={stockState?.isLoading ?? false}
                        isStockTracked={stockState?.isStockTracked ?? true}
                        quantityOnHand={stockState?.quantityOnHand ?? '0.0000'}
                        quantityReserved={stockState?.quantityReserved ?? '0.0000'}
                        quantityAvailable={stockState?.quantityAvailable ?? '0.0000'}
                        requestedTotalForPair={stockState?.requestedTotalForPair ?? '0.0000'}
                        lineCountForPair={stockState?.lineCountForPair ?? 0}
                        uomCode={stockState?.uomCode ?? t('common.unitFallback')}
                        allowNegativeStock={stockState?.allowNegativeStock ?? false}
                        allowBackorders={stockState?.allowBackorders ?? false}
                        status={stockState?.status ?? 'AVAILABLE'}
                        maxSettableForThisLine={stockState?.maxSettableForThisLine ?? 0}
                        onSetMax={() => {
                          if (!stockState || stockState.maxSettableForThisLine <= 0) return;
                          form.setValue(
                            `lines.${idx}.orderedQuantity`,
                            String(stockState.maxSettableForThisLine),
                            { shouldValidate: true, shouldDirty: true }
                          );
                        }}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </CardContent>
        </Card>

        {/* Notes & Financial Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7 shadow-sm border-border/70">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">{t('wizard.notesHeading')}</CardTitle>
              <CardDescription className="text-xs">
                {t('wizard.notesDescription')}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Controller
                control={form.control}
                name="notes"
                render={({ field, fieldState }) => (
                  <>
                    <Textarea
                      rows={4}
                      placeholder={t('wizard.notesPlaceholder')}
                      value={field.value ?? ''}
                      onChange={field.onChange}
                    />
                    {fieldState.error && (
                      <p className="text-[11px] text-destructive">
                        {translateSalesValidationError(t, fieldState.error.message)}
                      </p>
                    )}
                  </>
                )}
              />
            </CardContent>
          </Card>

          <Card className="lg:col-span-5 shadow-sm border-border/70">
            <CardHeader className="pb-3 border-b border-border/60">
              <CardTitle className="text-sm flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-primary" />
                  {t('wizard.summaryHeading')}
                </span>
                <Badge variant="outline" className="text-[11px] font-mono">
                  {currencyCode}
                </Badge>
              </CardTitle>
            </CardHeader>

            <CardContent className="p-4 space-y-3">
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('wizard.orderBranchLabel')}</span>
                  <span className="font-medium text-foreground">
                    {resolvedBranchInfo.name}
                    {resolvedBranchInfo.isAuto ? t('wizard.autoSuffix') : ''}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('wizard.linesUnitsLabel')}</span>
                  <span className="font-mono text-foreground">
                    {t('wizard.linesUnitsValue', {
                      count: fields.length,
                      units: formatQuantityShort(totals.totalUnits.toFixed(4)),
                    })}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('wizard.subtotalGross')}</span>
                  <span className="font-mono text-foreground">
                    {formatLocaleCurrency(
                      totals.subtotal.toFixed(currencyDecimals),
                      currencyCode,
                      i18n.language
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('wizard.lineDiscounts')}</span>
                  <span className="font-mono text-[var(--status-amber-text)]">
                    -{formatLocaleCurrency(
                      totals.discountTotal.toFixed(currencyDecimals),
                      currencyCode,
                      i18n.language
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>{t('wizard.estimatedTax')}</span>
                  <span className="font-mono text-foreground">
                    {formatLocaleCurrency(
                      totals.taxTotal.toFixed(currencyDecimals),
                      currencyCode,
                      i18n.language
                    )}
                  </span>
                </div>
                <div className="pt-2 border-t border-border/60 flex justify-between items-baseline">
                  <span className="text-sm font-semibold">{t('wizard.estimatedOrderTotal')}</span>
                  <span className="text-xl font-bold font-mono text-primary">
                    {formatLocaleCurrency(
                      totals.grandTotal.toFixed(currencyDecimals),
                      currencyCode,
                      i18n.language
                    )}
                  </span>
                </div>
              </div>

              {promoPreviewQuery.data && (
                <DiscountBreakdownCard
                  appliedPromotions={promoPreviewQuery.data.appliedPromotions}
                  giftLines={promoPreviewQuery.data.giftLines}
                  rejectedPromotions={promoPreviewQuery.data.rejectedPromotions}
                  fallbackUsed={promoPreviewQuery.data.fallbackUsed}
                  currencySymbol={currencyPrefix}
                />
              )}

              {totals.requiresDiscountApproval && (
                <div className="rounded-md border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] p-2.5 flex items-start gap-2 text-xs text-[var(--status-amber-text)]">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    {t('wizard.discountApprovalWarning', {
                      discount: formatLocaleNumber(totals.maxDiscountPct, i18n.language, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      }),
                      limit: effectivePolicy.maxUnapprovedDiscountPercent,
                      status: translateSalesEnum(t, 'orderStatus', 'PENDING_APPROVAL'),
                    })}
                  </div>
                </div>
              )}

              {hasBlockedStock && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 space-y-1 text-xs text-destructive">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {t('wizard.insufficientStockHeading')}
                  </div>
                  <ul className="list-disc ps-5 space-y-0.5 text-[11px]">
                    {blockedLines.map((b) => (
                      <li key={b.idx}>
                        {t('wizard.insufficientStockLine', {
                          lineNumber: b.idx + 1,
                          sku: b.sku,
                          warehouseName: b.warehouseName,
                          requested: formatQuantityShort(b.requested),
                          available: formatQuantityShort(b.available),
                          uom: b.uomCode,
                        })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {submitError && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {submitError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                {onCancel && (
                  <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
                    {t('common.cancel')}
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    hasBlockedStock ||
                    isAnyStockUnresolved ||
                    !form.formState.isValid
                  }
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 me-2 animate-spin" />
                      {t('wizard.creatingOrder')}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 me-2" />
                      {t('wizard.saveSalesOrder')}
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <AlertDialog
          open={customerRepricePromptOpen}
          onOpenChange={setCustomerRepricePromptOpen}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('wizard.repriceModal.title')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('wizard.repriceModal.description')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setCustomerRepricePromptOpen(false)}>
                {t('wizard.repriceModal.keepManual')}
              </AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmOverwriteManualOverrides}>
                {t('wizard.repriceModal.recalculateAll')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </form>
    </TooltipProvider>
  );
}
