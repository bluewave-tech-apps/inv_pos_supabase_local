/**
 * Supplier Purchasing & Goods Receipt Integration Server Functions & API
 * Feature: 009-supplier-management (US9: T059)
 * @module modules/suppliers/api/supplier-purchasing.api
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import {
  parseBigIntId,
  requireAuthorizedSupplierContext,
} from '../utils/supplier-auth.server';
import { SupplierPurchasingService } from '../services/supplier-purchasing.service';

const getPurchasingService = () => new SupplierPurchasingService();

/**
 * Get purchase orders for a supplier
 */
export const getSupplierPurchaseOrdersServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'purchasing.orders.view',
    ]);
    return await getPurchasingService().getSupplierPurchaseOrders(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });

/**
 * Get dock goods receipts for a supplier
 */
export const getSupplierGoodsReceiptsServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'purchasing.receipt.view',
    ]);
    return await getPurchasingService().getSupplierGoodsReceipts(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });

/**
 * Get aggregated purchasing metrics for a supplier
 */
export const getSupplierPurchasingMetricsServerFn = createServerFn({ method: 'GET' })
  .validator((supplierId: unknown) => z.string().min(1).parse(supplierId))
  .handler(async ({ data: supplierId }) => {
    const ctx = await requireAuthorizedSupplierContext([
      'suppliers.supplier.view',
      'purchasing.orders.view',
    ]);
    return await getPurchasingService().getSupplierPurchasingMetrics(
      parseBigIntId(supplierId, 'supplierId'),
      ctx.companyId
    );
  });

