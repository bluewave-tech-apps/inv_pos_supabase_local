/**
 * Unit Tests: POS Terminal Cashier Enhancements
 * Covers:
 * - Real product variant barcode/QR/SKU lookup + price list resolution + stock balance & cross-warehouse preview
 * - Searchable DB promotions & coupons filtering (valid vs upcoming vs hidden expired)
 * - POS Settings enforcement during checkout (require_customer_on_sale, allow_split_payments, max_payment_methods_per_sale)
 * - RBAC role/permission enforcement across POS capabilities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockDb = vi.hoisted(() => ({
  inventoryItems: [] as any[],
  promotions: [] as any[],
  coupons: [] as any[],
  posSettings: [] as any[],
  terminal: null as any,
  session: null as any,
  invoice: null as any,
  employee: null as any,
  rbacAllowedPerms: new Set<string>(),
}));

vi.mock('@/modules/rbac/services/operation-authorizer.server', () => ({
  authorizeOperation: vi.fn(async ({ requiredPermission }: any) => {
    const allowed = mockDb.rbacAllowedPerms.has(requiredPermission);
    return {
      allowed,
      reason: allowed ? 'AUTHORIZED' : `Missing permission ${requiredPermission}`,
    };
  }),
}));

vi.mock('@/lib/db/prisma', () => {
  const txMock: any = {
    salesInvoice: {
      findUnique: vi.fn(async () => null),
    },
    posTerminal: {
      findFirst: vi.fn(async () => mockDb.terminal),
      findUnique: vi.fn(async () => mockDb.terminal),
    },
    posSession: {
      findUnique: vi.fn(async () => mockDb.session),
      findFirst: vi.fn(async () => mockDb.session),
    },
    currency: {
      findFirst: vi.fn(async () => ({ id: 1, code: 'USD', isActive: true })),
    },
    posTerminalPaymentMethod: {
      findMany: vi.fn(async () => []),
    },
    posSetting: {
      findMany: vi.fn(async ({ where }: any) =>
        mockDb.posSettings.filter(
          (s) =>
            s.settingGroup === where.settingGroup && s.settingKey === where.settingKey
        )
      ),
    },
  };

  return {
    prisma: {
      inventoryItem: {
        findMany: vi.fn(async () => mockDb.inventoryItems),
      },
      promotion: {
        findMany: vi.fn(async ({ where }: any) => {
          const now = where?.validTo?.gte ? new Date(where.validTo.gte) : new Date();
          return mockDb.promotions.filter((p) => {
            if (p.deletedAt) return false;
            if (where?.status?.in && !where.status.in.includes(p.status)) return false;
            if (new Date(p.validTo).getTime() < now.getTime()) return false;
            return true;
          });
        }),
      },
      coupon: {
        findMany: vi.fn(async ({ where }: any) => {
          const now = where?.validTo?.gte ? new Date(where.validTo.gte) : new Date();
          return mockDb.coupons.filter((c) => {
            if (where?.status?.in && !where.status.in.includes(c.status)) return false;
            if (new Date(c.validTo).getTime() < now.getTime()) return false;
            return true;
          });
        }),
      },
      employee: {
        findUnique: vi.fn(async () => mockDb.employee),
      },
      posTerminal: {
        findFirst: vi.fn(async () => mockDb.terminal),
        findUnique: vi.fn(async () => mockDb.terminal),
      },
      posTerminalEmployee: {
        findFirst: vi.fn(async () => ({ id: 'assign-1' })),
      },
      posSetting: {
        findMany: vi.fn(async ({ where }: any) =>
          mockDb.posSettings.filter(
            (s) =>
              s.settingGroup === where.settingGroup && s.settingKey === where.settingKey
          )
        ),
      },
      salesInvoice: {
        findUnique: vi.fn(async () => null),
      },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
    },
  };
});

import { posSalesService } from '@/modules/pos/services/pos-sales.service';
import { posPromotionService } from '@/modules/pos/services/pos-promotion.service';
import { posAuthorizationService } from '@/modules/pos/services/pos-authorization.service';

describe('POS Terminal Cashier Enhancements', () => {
  beforeEach(() => {
    mockDb.inventoryItems = [
      {
        id: 271n,
        inventoryCode: 'INV-SWEET-12',
        productVariantId: 435n,
        stockUomId: 1n,
        stockUom: { symbol: 'pack' },
        productVariant: {
          productId: 713n,
          variantCode: 'PACK-12',
          variantName: 'Sweet chocolate - pack of 12 pices',
          sku: 'SKU-SWEET-00001-PACK-12',
          product: {
            id: 713n,
            name: 'Sweet chocolate',
            primarySku: 'SWEET-00001',
            barcodes: [{ barcode: 'SWEET000001', isPrimary: true }],
            priceListItems: [],
          },
          barcodes: [
            { barcode: 'SWEET-12-EAN', isPrimary: true },
            { barcode: 'SWEET-12-ALT', isPrimary: false },
          ],
          attributeValues: [
            { attribute: { name: 'Pack Size' }, attributeValue: { value: '12 pcs', colorHex: null } },
          ],
          priceListItems: [
            {
              unitPrice: '48.5000',
              priceListVersionId: 10n,
              version: { priceList: { id: 2n, code: 'RETAIL-DEFAULT', name: 'Retail', isDefault: true } },
            },
          ],
        },
        stockBalances: [
          {
            warehouseId: 492n,
            quantityOnHand: '50.0000',
            quantityReserved: '5.0000',
            warehouse: { id: 492n, name: 'Warehouse Alpha', warehouseCode: 'WH-A' },
          },
          {
            warehouseId: 871n,
            quantityOnHand: '12.0000',
            quantityReserved: '0.0000',
            warehouse: { id: 871n, name: 'Warehouse Beta', warehouseCode: 'WH-B' },
          },
        ],
        reorderPolicies: [{ safetyStock: '3.0000' }],
      },
      {
        id: 270n,
        inventoryCode: 'INV-SWEET-6',
        productVariantId: 436n,
        stockUomId: 1n,
        stockUom: { symbol: 'pack' },
        productVariant: {
          productId: 713n,
          variantCode: 'PACK-6',
          variantName: 'Sweet chocolate - pack of 6 pices',
          sku: 'SKU-SWEET-00001-PACK-6',
          product: {
            id: 713n,
            name: 'Sweet chocolate',
            primarySku: 'SWEET-00001',
            barcodes: [],
            priceListItems: [],
          },
          barcodes: [{ barcode: 'SWEET-6-EAN', isPrimary: true }],
          attributeValues: [],
          priceListItems: [],
        },
        stockBalances: [],
        reorderPolicies: [],
      },
    ];

    const now = Date.now();
    mockDb.promotions = [
      {
        id: 1n,
        code: 'ACTIVE15',
        name: 'Active 15% Off',
        promotionType: 'PERCENTAGE_DISCOUNT',
        status: 'ACTIVE',
        deletedAt: null,
        validFrom: new Date(now - 86_400_000),
        validTo: new Date(now + 86_400_000 * 10),
        maxTotalUses: 100,
        currentTotalUses: 5,
        versions: [
          {
            rewards: [{ rewardType: 'PERCENTAGE', discountPercent: '15.0000' }],
          },
        ],
      },
      {
        id: 2n,
        code: 'SUMMER20',
        name: 'Upcoming Summer 20%',
        promotionType: 'PERCENTAGE_DISCOUNT',
        status: 'SCHEDULED',
        deletedAt: null,
        validFrom: new Date(now + 86_400_000 * 3),
        validTo: new Date(now + 86_400_000 * 30),
        maxTotalUses: null,
        currentTotalUses: 0,
        versions: [
          {
            rewards: [{ rewardType: 'PERCENTAGE', discountPercent: '20.0000' }],
          },
        ],
      },
      {
        id: 3n,
        code: 'EXPIRED50',
        name: 'Expired Promo',
        promotionType: 'PERCENTAGE_DISCOUNT',
        status: 'ACTIVE',
        deletedAt: null,
        validFrom: new Date(now - 86_400_000 * 20),
        validTo: new Date(now - 86_400_000 * 2),
        versions: [
          {
            rewards: [{ rewardType: 'PERCENTAGE', discountPercent: '50.0000' }],
          },
        ],
      },
    ];

    mockDb.coupons = [
      {
        id: 11n,
        code: 'SAVE10NOW',
        status: 'CREATED',
        maxRedemptions: 10,
        currentRedemptions: 2,
        reservedCount: 0,
        validFrom: new Date(now - 86_400_000),
        validTo: new Date(now + 86_400_000 * 5),
        campaign: {
          name: 'VIP $10 Coupon',
          promotion: {
            id: 21n,
            name: 'VIP $10 Off',
            promotionType: 'FIXED_DISCOUNT',
            status: 'ACTIVE',
            deletedAt: null,
            validFrom: new Date(now - 86_400_000),
            validTo: new Date(now + 86_400_000 * 5),
            versions: [{ rewards: [{ rewardType: 'FIXED_AMOUNT', discountAmount: '10.0000' }] }],
          },
        },
      },
    ];

    mockDb.employee = { id: 10n, status: 'ACTIVE', primaryBranchId: 1n };
    mockDb.terminal = {
      id: 'term-1',
      companyId: 1n,
      branchId: 1n,
      storeId: 'store-1',
      assignedWarehouseId: 492n,
      terminalCode: 'T-01',
      status: 'ACTIVE',
      isActive: true,
      terminalType: 'COUNTER',
      allowOfflineSales: false,
      allowDiscounts: true,
      allowReturns: true,
      allowCashSales: true,
      allowCardSales: true,
      warehouseSelectionPolicy: 'DEFAULT_ONLY',
      returnWarehousePolicy: 'DEFAULT_WAREHOUSE',
      deletedAt: null,
      company: { id: 1n, defaultCurrencyId: 1 },
    };
    mockDb.session = {
      id: 100n,
      companyId: 1n,
      terminalId: 'term-1',
      posTerminalId: 'term-1',
      status: 'OPEN',
      cashierEmployeeId: 10n,
      registerSessionId: null,
    };
    mockDb.posSettings = [];
    mockDb.rbacAllowedPerms = new Set(['pos.product.lookup', 'pos.sale.create']);
  });

  it('returns real variant names, published price list prices, and net available stock + other warehouses', async () => {
    const items = await posSalesService.lookupProductsForPOS({
      companyId: '1',
      warehouseId: '492',
      includeOtherWarehouses: true,
    });

    expect(items).toHaveLength(2);
    const pack12 = items[0];
    expect(pack12.variantName).toBe('Sweet chocolate - pack of 12 pices');
    expect(pack12.unitPrice).toBe('48.5000');
    expect(pack12.hasPublishedPrice).toBe(true);
    expect(pack12.priceListCode).toBe('RETAIL-DEFAULT');
    expect(pack12.quantityOnHand).toBe('50.0000');
    expect(pack12.quantityReserved).toBe('5.0000');
    expect(pack12.safetyStock).toBe('3.0000');
    expect(pack12.quantityAvailable).toBe('42.0000');
    expect(pack12.allBarcodes).toContain('SWEET-12-ALT');
    expect(pack12.otherWarehousesStock).toEqual([
      {
        warehouseId: '871',
        warehouseName: 'Warehouse Beta',
        warehouseCode: 'WH-B',
        quantityAvailable: '12.0000',
      },
    ]);

    const inStockOnly = await posSalesService.lookupProductsForPOS({
      companyId: '1',
      warehouseId: '492',
      inStockOnly: true,
    });
    expect(inStockOnly).toHaveLength(1);
    expect(inStockOnly[0].inventoryItemId).toBe('271');
  });

  it('resolves exact product variant from QR JSON payload and alternate barcode', async () => {
    const qrRes = await posSalesService.lookupProductByScanCode({
      companyId: '1',
      warehouseId: '492',
      code: JSON.stringify({ barcode: 'SWEET-12-ALT', sku: 'SKU-SWEET-00001-PACK-12' }),
    });

    expect(qrRes.extractedCode).toBe('SWEET-12-ALT');
    expect(qrRes.matched?.inventoryItemId).toBe('271');
    expect(qrRes.matched?.unitPrice).toBe('48.5000');
  });

  it('filters promotions & coupons by date window: hides expired, marks future as UPCOMING, returns VALID offers with values', async () => {
    const offers = await posPromotionService.searchEligiblePromotionsAndCoupons({
      companyId: '1',
    });

    const codes = offers.map((o) => o.code);
    expect(codes).not.toContain('EXPIRED50');
    expect(codes).toContain('ACTIVE15');
    expect(codes).toContain('SUMMER20');
    expect(codes).toContain('SAVE10NOW');

    const activePromo = offers.find((o) => o.code === 'ACTIVE15');
    expect(activePromo?.availability).toBe('VALID');
    expect(activePromo?.rewardSummary).toBe('15% OFF');

    const upcomingPromo = offers.find((o) => o.code === 'SUMMER20');
    expect(upcomingPromo?.availability).toBe('UPCOMING');
    expect(upcomingPromo?.rewardSummary).toBe('20% OFF');

    const activeCoupon = offers.find((o) => o.code === 'SAVE10NOW');
    expect(activeCoupon?.kind).toBe('COUPON');
    expect(activeCoupon?.availability).toBe('VALID');
    expect(activeCoupon?.rewardSummary).toBe('10.00 OFF');
  });

  it('enforces POS settings (require_customer_on_sale and allow_split_payments) during checkout', async () => {
    mockDb.posSettings = [
      {
        scopeType: 'TERMINAL',
        posTerminalId: 'term-1',
        settingGroup: 'GENERAL',
        settingKey: 'require_customer_on_sale',
        settingValue: true,
      },
    ];

    await expect(
      posSalesService.executeCheckout({
        posTerminalId: 'term-1',
        posSessionId: '100',
        customerId: null,
        idempotencyKey: 'idem-req-cust-1',
        items: [
          {
            inventoryItemId: '271',
            quantity: '1',
            unitOfMeasureId: '1',
            unitPrice: '48.5000',
          },
        ],
        payments: [{ paymentMethod: 'CASH', amount: '48.5000' }],
      } as any)
    ).rejects.toThrow(/requires a registered customer profile/i);

    mockDb.posSettings = [
      {
        scopeType: 'COMPANY',
        settingGroup: 'PAYMENT',
        settingKey: 'allow_split_payments',
        settingValue: false,
      },
    ];

    await expect(
      posSalesService.executeCheckout({
        posTerminalId: 'term-1',
        posSessionId: '100',
        customerId: '1',
        idempotencyKey: 'idem-no-split-1',
        items: [
          {
            inventoryItemId: '271',
            quantity: '1',
            unitOfMeasureId: '1',
            unitPrice: '48.5000',
          },
        ],
        payments: [
          { paymentMethod: 'CASH', amount: '20.0000' },
          { paymentMethod: 'CARD', amount: '28.5000' },
        ],
      } as any)
    ).rejects.toThrow(/Split-tender payments are disabled/i);
  });

  it('enforces RBAC role permissions across POS parts via posAuthorizationService', async () => {
    mockDb.rbacAllowedPerms = new Set(['pos.sale.create', 'pos.product.lookup']);

    const saleEval = await posAuthorizationService.evaluate({
      companyId: 1n,
      employeeId: 10n,
      requiredPermission: 'pos.sale.create',
      terminalId: 'term-1',
    });
    expect(saleEval.allowed).toBe(true);

    const refundEval = await posAuthorizationService.evaluate({
      companyId: 1n,
      employeeId: 10n,
      requiredPermission: 'pos.return.create',
      terminalId: 'term-1',
    });
    expect(refundEval.allowed).toBe(false);
    expect(refundEval.reason).toContain('pos.return.create');
  });
});
