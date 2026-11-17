/**
 * POS Checkout, Product Lookup, Suspended Carts & Receipts Server Functions
 * Features: 010-transactions-management & 014-pos-management-module (T038)
 */

import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { getTenantContext } from '@/modules/products/api/tenant-context.server';
import { posSalesService } from '../services/pos-sales.service';
import { posCheckoutService } from '../services/pos-checkout.service';
import { posTerminalService } from '../services/pos-terminal.service';
import { posAuthorizationService } from '../services/pos-authorization.service';
import { customerService } from '@/modules/sales/services/customer.service';
import {
  POSCheckoutRequestSchema,
  CreatePosTerminalSchema,
  CreateCustomerSchema,
  SuspendCartSchema,
} from '../schemas/pos.schema';
import { getPosGiftCardAdapter } from '../adapters/pos-gift-card.adapter';

export const executePOSCheckoutServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => POSCheckoutRequestSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    return await posCheckoutService.checkout(
      {
        ...data,
        companyId: data.companyId || ctx.companyId.toString(),
      },
      ctx.employeeId ? ctx.employeeId.toString() : undefined,
      {
        enforceRbac: Boolean(ctx.employeeId),
        authUserId: ctx.userId ?? undefined,
      }
    );
  });

export const lookupPOSProductsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        warehouseId: z.string(),
        search: z.string().optional(),
        categoryId: z.string().optional(),
        limit: z.number().int().optional(),
        inStockOnly: z.boolean().optional(),
        includeOtherWarehouses: z.boolean().optional(),
        posTerminalId: z.string().optional(),
        customerId: z.string().optional().nullable(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.product.lookup',
        legacyAliasPermission: 'pos.sale.create',
        terminalId: data.posTerminalId,
        requireAssignedToTerminal: false,
      });
    }
    return await posSalesService.lookupProductsForPOS({
      companyId: data.companyId || ctx.companyId.toString(),
      warehouseId: data.warehouseId,
      search: data.search,
      categoryId: data.categoryId,
      limit: data.limit,
      inStockOnly: data.inStockOnly,
      includeOtherWarehouses: data.includeOtherWarehouses,
      posTerminalId: data.posTerminalId,
      customerId: data.customerId,
    });
  });

export const lookupPOSProductByBarcodeServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        warehouseId: z.string(),
        code: z.string().min(1),
        posTerminalId: z.string().optional().nullable(),
        customerId: z.string().optional().nullable(),
        storeId: z.string().optional().nullable(),
        branchId: z.string().optional().nullable(),
        includeOtherWarehouses: z.boolean().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.product.lookup',
        legacyAliasPermission: 'pos.sale.create',
        terminalId: data.posTerminalId ?? undefined,
        requireAssignedToTerminal: false,
      });
    }
    return await posSalesService.lookupProductByScanCode({
      companyId: data.companyId || ctx.companyId.toString(),
      warehouseId: data.warehouseId,
      code: data.code,
      posTerminalId: data.posTerminalId ?? null,
      customerId: data.customerId ?? null,
      storeId: data.storeId ?? null,
      branchId: data.branchId ?? null,
      includeOtherWarehouses: data.includeOtherWarehouses,
    });
  });

export const listPOSTerminalsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().optional(),
        storeId: z.string().optional(),
        onlyActive: z.boolean().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.terminal.view',
        legacyAliasPermission: 'pos.sale.create',
        requireAssignedToTerminal: false,
      });
    }
    return await posTerminalService.listTerminals({
      companyId: data?.companyId || ctx.companyId.toString(),
      branchId: data?.branchId,
      storeId: data?.storeId,
      onlyActive: data?.onlyActive,
    });
  });

export const createPOSTerminalServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreatePosTerminalSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.terminal.create',
        legacyAliasPermission: 'pos.terminal.manage',
        requireAssignedToTerminal: false,
      });
    }
    return await posTerminalService.createTerminal(data, ctx.companyId.toString());
  });

export const listCustomersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        search: z.string().optional(),
        onlyActive: z.boolean().optional(),
        limit: z.number().int().optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.customer.select',
        legacyAliasPermission: 'pos.sale.create',
        requireAssignedToTerminal: false,
      });
    }
    const { customerService: unifiedCustomerService } = await import(
      '@/modules/customers/services/customer.service'
    );
    const items = await unifiedCustomerService.searchCustomersForPos(
      data?.companyId || ctx.companyId.toString(),
      {
        q: data?.search,
        limit: Math.min(data?.limit ?? 20, 50),
      }
    );
    return items.map((c) => ({
      ...c,
      code: c.customerCode,
      name: c.displayName,
      availableCreditBalance: c.availableStoreCredit,
    }));
  });

export const createCustomerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => CreateCustomerSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.customer.quick_create',
        legacyAliasPermission: 'pos.sale.create',
        requireAssignedToTerminal: false,
      });
    }
    const { customerService: unifiedCustomerService } = await import(
      '@/modules/customers/services/customer.service'
    );
    const nameParts = data.name.trim().split(/\s+/);
    const created = await unifiedCustomerService.createCustomer(
      ctx.companyId,
      {
        customerType: 'INDIVIDUAL',
        displayName: data.name.trim(),
        customerCode: data.code?.trim() || undefined,
        customerGroupId: data.customerGroupId ?? null,
        phone: data.phone ?? null,
        email: data.email ?? null,
        taxNumber: data.taxId ?? null,
        source: 'POS',
        individualDetails: {
          firstName: nameParts[0] || data.name.trim(),
          lastName: nameParts.slice(1).join(' ') || '-',
        },
      },
      ctx.employeeId
    );
    return {
      ...created,
      code: created.customerCode,
      name: created.displayName,
      availableCreditBalance: created.availableStoreCredit,
    };
  });

export const resolvePOSProductPriceServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        productId: z.string(),
        productVariantId: z.string().optional().nullable(),
        unitOfMeasureId: z.string().default('1'),
        quantity: z.string().default('1'),
        customerId: z.string().optional().nullable(),
        posTerminalId: z.string().optional().nullable(),
        storeId: z.string().optional().nullable(),
        branchId: z.string().optional().nullable(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const { PosPricingService } = await import('../services/pos-pricing.service');
    return await PosPricingService.resolveScannedItemPrice({
      companyId: data.companyId || ctx.companyId.toString(),
      productId: data.productId,
      productVariantId: data.productVariantId ?? null,
      unitOfMeasureId: data.unitOfMeasureId,
      quantity: data.quantity,
      customerId: data.customerId ?? null,
      posTerminalId: data.posTerminalId ?? null,
      storeId: data.storeId ?? null,
      branchId: data.branchId ?? null,
    });
  });

export const recalculatePOSCartForCustomerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        customerId: z.string().nullable(),
        customerGroupIds: z.array(z.string()).optional(),
        posTerminalId: z.string().optional(),
        storeId: z.string().optional(),
        branchId: z.string().optional(),
        items: z.array(
          z.object({
            inventoryItemId: z.string(),
            productId: z.string().optional(),
            productVariantId: z.string().optional().nullable(),
            unitOfMeasureId: z.string().optional(),
            name: z.string().optional(),
            quantity: z.string(),
            unitPrice: z.string(),
            currentPriceListCode: z.string().optional().nullable(),
            manualPrice: z.string().optional().nullable(),
            manualPriceReason: z.string().optional().nullable(),
          })
        ),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const companyId = data.companyId || ctx.companyId.toString();

    const { PosPricingService } = await import('../services/pos-pricing.service');
    const diff = await PosPricingService.calculateCustomerChangePriceDiff({
      companyId,
      newCustomerId: data.customerId,
      newCustomerGroupIds: data.customerGroupIds,
      posTerminalId: data.posTerminalId,
      storeId: data.storeId,
      branchId: data.branchId,
      items: data.items.map((i) => ({
        inventoryItemId: i.inventoryItemId,
        productId: i.productId || i.inventoryItemId,
        productVariantId: i.productVariantId,
        unitOfMeasureId: i.unitOfMeasureId || '1',
        name: i.name || `Item #${i.inventoryItemId}`,
        quantity: i.quantity,
        currentUnitPrice: i.unitPrice,
        currentPriceListCode: i.currentPriceListCode,
        manualPrice: i.manualPrice,
        manualPriceReason: i.manualPriceReason,
      })),
    });

    return diff;
  });

export const validatePosCheckoutPricingServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        customerId: z.string().optional().nullable(),
        posTerminalId: z.string().optional().nullable(),
        storeId: z.string().optional().nullable(),
        branchId: z.string().optional().nullable(),
        items: z.array(
          z.object({
            inventoryItemId: z.string(),
            productId: z.string().optional(),
            productVariantId: z.string().optional().nullable(),
            unitOfMeasureId: z.string().optional(),
            quantity: z.string(),
            unitPrice: z.string(),
            isManualPriceOverride: z.boolean().optional(),
            manualPriceReason: z.string().optional().nullable(),
            approvedByEmployeeId: z.string().optional().nullable(),
          })
        ),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const companyId = data.companyId || ctx.companyId.toString();
    const { PosPricingService } = await import('../services/pos-pricing.service');

    const validationErrors: string[] = [];
    const snapshots: Record<string, any> = {};

    for (const item of data.items) {
      const res = await PosPricingService.resolveScannedItemPrice({
        companyId,
        productId: item.productId || item.inventoryItemId,
        productVariantId: item.productVariantId,
        unitOfMeasureId: item.unitOfMeasureId || '1',
        quantity: item.quantity,
        customerId: data.customerId,
        posTerminalId: data.posTerminalId,
        storeId: data.storeId,
        branchId: data.branchId,
        manualPrice: item.isManualPriceOverride ? item.unitPrice : undefined,
        manualPriceReason: item.manualPriceReason ?? undefined,
      });

      if (res.status === 'CONFLICT') {
        validationErrors.push(
          `Pricing conflict for item ${item.inventoryItemId}: ${res.explanation || 'Conflicting price lists'}`
        );
      } else if (
        (res.status === 'MISSING_PRICE' ||
          res.status === 'INVALID_CONTEXT' ||
          res.status === 'MANUAL_OVERRIDE_REQUIRED') &&
        !item.isManualPriceOverride
      ) {
        validationErrors.push(`Price missing for item ${item.inventoryItemId}: ${res.explanation}`);
      } else if (res.status === 'RESOLVED') {
        snapshots[item.inventoryItemId] = res.snapshot;
        if (!item.isManualPriceOverride && Number(item.unitPrice) !== Number(res.finalUnitPrice)) {
          validationErrors.push(
            `Cart price ${item.unitPrice} does not match authoritative price ${res.finalUnitPrice} for item ${item.inventoryItemId}`
          );
        }
      }
    }

    return {
      isValid: validationErrors.length === 0,
      validationErrors,
      snapshots,
    };
  });

export const previewPOSPromotionsServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().default('1'),
        storeId: z.string().optional().nullable(),
        warehouseId: z.string().optional().nullable(),
        posTerminalId: z.string().optional().nullable(),
        customerId: z.string().optional().nullable(),
        couponCodes: z.array(z.string()).default([]),
        promotionCodes: z.array(z.string()).default([]),
        lines: z.array(
          z.object({
            lineId: z.string(),
            inventoryItemId: z.string(),
            productId: z.string().optional().nullable(),
            variantId: z.string().optional().nullable(),
            categoryId: z.string().optional().nullable(),
            brandId: z.string().optional().nullable(),
            quantity: z.union([z.string(), z.number()]),
            unitPrice: z.union([z.string(), z.number()]),
          })
        ),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.sale.create',
        legacyAliasPermission: 'pos.discount.apply',
        terminalId: data.posTerminalId ?? undefined,
        requireAssignedToTerminal: false,
      });
    }
    const { posPromotionService } = await import('../services/pos-promotion.service');
    return await posPromotionService.previewCartPromotions({
      ...data,
      companyId: data.companyId || ctx.companyId.toString(),
    });
  });

export const searchPOSPromotionsAndCouponsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        search: z.string().optional(),
        customerId: z.string().optional().nullable(),
        limit: z.number().int().min(1).max(60).optional(),
      })
      .optional()
      .parse(data ?? {})
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.sale.create',
        legacyAliasPermission: 'pos.discount.apply',
        requireAssignedToTerminal: false,
      });
    }
    const { posPromotionService } = await import('../services/pos-promotion.service');
    return await posPromotionService.searchEligiblePromotionsAndCoupons({
      companyId: data?.companyId || ctx.companyId.toString(),
      search: data?.search,
      customerId: data?.customerId ?? null,
      limit: data?.limit,
    });
  });

export const validatePOSCouponServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        code: z.string().min(1),
        customerId: z.string().optional().nullable(),
        branchId: z.string().optional().nullable(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.sale.create',
        legacyAliasPermission: 'pos.discount.apply',
        requireAssignedToTerminal: false,
      });
    }
    const { posPromotionService } = await import('../services/pos-promotion.service');
    return await posPromotionService.validateCouponForPos({
      ...data,
      companyId: data.companyId || ctx.companyId.toString(),
    });
  });

export const authorizePOSManualDiscountServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string().optional(),
        branchId: z.string().default('1'),
        approvedByEmployeeId: z.string().optional().nullable(),
        cartSubtotal: z.union([z.string(), z.number()]),
        manualDiscountAmount: z.union([z.string(), z.number()]),
        appliedPromotionsCount: z.number().int().default(0),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const { posPromotionService } = await import('../services/pos-promotion.service');
    return await posPromotionService.authorizeManualDiscount({
      ...data,
      companyId: data.companyId || ctx.companyId.toString(),
      cashierEmployeeId: ctx.employeeId?.toString() ?? null,
    });
  });

// ============================================================================
// SUSPENDED CARTS, RECEIPTS & GIFT CARDS (014-pos-management-module T038)
// ============================================================================

export const suspendPOSCartServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => SuspendCartSchema.parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (!ctx.employeeId) throw new Error('Employee authentication required.');
    return await posSalesService.suspendCart(
      data,
      ctx.employeeId.toString(),
      ctx.companyId.toString(),
      { enforceRbac: true, authUserId: ctx.userId ?? undefined }
    );
  });

export const listSuspendedPOSCartsServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().optional(),
        status: z
          .enum(['SUSPENDED', 'RESUMED', 'COMPLETED', 'CANCELLED', 'EXPIRED'])
          .optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.cart.resume',
        legacyAliasPermission: 'pos.sale.create',
        terminalId: data?.terminalId,
        requireAssignedToTerminal: false,
      });
    }
    return await posSalesService.listSuspendedCarts(ctx.companyId.toString(), data);
  });

export const resumePOSCartServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => z.object({ cartId: z.string().uuid() }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (!ctx.employeeId) throw new Error('Employee authentication required.');
    return await posSalesService.resumeSuspendedCart(
      ctx.companyId.toString(),
      data.cartId,
      ctx.employeeId.toString(),
      { enforceRbac: true, authUserId: ctx.userId ?? undefined }
    );
  });

export const cancelSuspendedPOSCartServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z.object({ cartId: z.string().uuid(), reason: z.string().max(300).optional() }).parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (!ctx.employeeId) throw new Error('Employee authentication required.');
    await posAuthorizationService.assertAccess({
      companyId: ctx.companyId,
      employeeId: ctx.employeeId,
      authUserId: ctx.userId ?? undefined,
      requiredPermission: 'pos.cart.resume',
      requireAssignedToTerminal: false,
    });
    return await posSalesService.cancelSuspendedCart(
      ctx.companyId.toString(),
      data.cartId,
      ctx.employeeId.toString(),
      data.reason
    );
  });

export const getPOSReceiptServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ invoiceId: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.sale.history.view',
        requireAssignedToTerminal: false,
      });
    }
    return await posSalesService.getInvoiceReceipt(ctx.companyId.toString(), data.invoiceId);
  });

export const reprintPOSReceiptServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) =>
    z
      .object({
        invoiceId: z.string().min(1),
        copyCount: z.number().int().min(1).max(5).default(1),
        printerName: z.string().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (!ctx.employeeId) throw new Error('Employee authentication required.');
    return await posSalesService.reprintReceipt({
      companyId: ctx.companyId.toString(),
      invoiceId: data.invoiceId,
      employeeId: ctx.employeeId.toString(),
      copyCount: data.copyCount,
      printerName: data.printerName,
      enforceRbac: true,
      authUserId: ctx.userId ?? undefined,
    });
  });

export const listPOSSalesHistoryServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        terminalId: z.string().optional(),
        posSessionId: z.string().optional(),
        status: z.string().optional(),
        search: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
      .optional()
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    if (ctx.employeeId) {
      await posAuthorizationService.assertAccess({
        companyId: ctx.companyId,
        employeeId: ctx.employeeId,
        authUserId: ctx.userId ?? undefined,
        requiredPermission: 'pos.sale.history.view',
        terminalId: data?.terminalId,
        requireAssignedToTerminal: false,
      });
    }
    return await posSalesService.listSalesHistory(ctx.companyId.toString(), data);
  });

export const checkPOSGiftCardBalanceServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) => z.object({ cardNumber: z.string().min(4) }).parse(data))
  .handler(async ({ data }) => {
    const ctx = await getTenantContext();
    const adapter = getPosGiftCardAdapter();
    return await adapter.getBalance(ctx.companyId.toString(), data.cardNumber);
  });
