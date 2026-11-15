/**
 * Seed Script: Sales Types, Default Sales Policies, Sample Credit Profiles & RBAC Permissions
 * Feature: 016-sales-management (T019)
 */

import 'dotenv/config';
import { prisma } from '../../src/lib/db/prisma';
import { STANDARD_PERMISSIONS } from '../../src/modules/rbac/registry/permissions.catalog';
import { DEFAULT_ROLES } from '../../src/modules/rbac/registry/default-roles';
import { STANDARD_SCREENS } from '../../src/modules/rbac/registry/screens.registry';

const DEFAULT_SALES_TYPES = [
  {
    code: 'CASH',
    name: 'Cash Sale',
    description: 'Immediate full settlement at order/POS confirmation',
    requiresCustomer: false,
    requiresCreditCheck: false,
    defaultPaymentTermsDays: 0,
    allowPartialFulfillment: true,
    allowPartialPayment: false,
    allowMultipleInvoices: false,
  },
  {
    code: 'CREDIT_30',
    name: 'Net-30 Credit Sale',
    description: 'Standard B2B/VIP deferred credit terms (30 days)',
    requiresCustomer: true,
    requiresCreditCheck: true,
    defaultPaymentTermsDays: 30,
    allowPartialFulfillment: true,
    allowPartialPayment: true,
    allowMultipleInvoices: true,
  },
  {
    code: 'WHOLESALE',
    name: 'Wholesale Sale',
    description: 'Bulk warehouse fulfillment with split dispatch and multi-invoicing',
    requiresCustomer: true,
    requiresCreditCheck: true,
    defaultPaymentTermsDays: 15,
    allowPartialFulfillment: true,
    allowPartialPayment: true,
    allowMultipleInvoices: true,
  },
  {
    code: 'COD',
    name: 'Cash on Delivery',
    description: 'Deferred settlement collected upon courier/driver delivery',
    requiresCustomer: true,
    requiresCreditCheck: false,
    defaultPaymentTermsDays: 0,
    allowPartialFulfillment: false,
    allowPartialPayment: false,
    allowMultipleInvoices: false,
  },
  {
    code: 'B2B_CONTRACT',
    name: 'B2B Contract Sale',
    description: 'Enterprise contracted accounts with credit governance and milestone billing',
    requiresCustomer: true,
    requiresCreditCheck: true,
    defaultPaymentTermsDays: 45,
    allowPartialFulfillment: true,
    allowPartialPayment: true,
    allowMultipleInvoices: true,
  },
];

async function upsertSalesPolicy(data: {
  companyId: bigint;
  salesChannelId: string | null;
  salesTypeId: bigint | null;
  policyName: string;
  invoiceIssuancePolicy: string;
  stockReservationPolicy: string;
  insufficientStockPolicy: string;
  paymentEnforcementPolicy: string;
  minimumDepositPercent: number;
  reservationExpiryMinutes: number;
  allowBackorders: boolean;
  allowSplitFulfillment: boolean;
  requiresManagerApprovalForDiscount: boolean;
  maxUnapprovedDiscountPercent: number;
}) {
  const existing = await prisma.salesPolicy.findFirst({
    where: {
      companyId: data.companyId,
      salesChannelId: data.salesChannelId,
      salesTypeId: data.salesTypeId,
    },
  });

  if (existing) {
    return prisma.salesPolicy.update({
      where: { id: existing.id },
      data: {
        policyName: data.policyName,
        invoiceIssuancePolicy: data.invoiceIssuancePolicy,
        stockReservationPolicy: data.stockReservationPolicy,
        insufficientStockPolicy: data.insufficientStockPolicy,
        paymentEnforcementPolicy: data.paymentEnforcementPolicy,
        minimumDepositPercent: data.minimumDepositPercent,
        reservationExpiryMinutes: data.reservationExpiryMinutes,
        allowBackorders: data.allowBackorders,
        allowSplitFulfillment: data.allowSplitFulfillment,
        requiresManagerApprovalForDiscount: data.requiresManagerApprovalForDiscount,
        maxUnapprovedDiscountPercent: data.maxUnapprovedDiscountPercent,
      },
    });
  }

  return prisma.salesPolicy.create({ data });
}

export async function seedSalesManagement() {
  console.log('Seeding Sales Management module...');

  // 1. Ensure RBAC Module, Permissions, Screens & Roles for Sales exist
  let salesModule = await prisma.module.findUnique({ where: { key: 'sales' } });
  if (!salesModule) {
    salesModule = await prisma.module.create({
      data: {
        key: 'sales',
        name: 'Sales Management',
        description: 'Enterprise commercial orders, split fulfillments, invoicing, credit & payment allocation',
        icon: 'shopping-bag',
        routePrefix: '/sales',
        displayOrder: 40,
        isActive: true,
        isNavVisible: true,
      },
    });
    console.log('✓ Created RBAC module: sales');
  }

  const salesPermissions = STANDARD_PERMISSIONS.filter((p) => p.moduleKey === 'sales');
  const permIdByKey = new Map<string, string>();
  for (const perm of salesPermissions) {
    const record = await prisma.permission.upsert({
      where: { key: perm.key },
      create: {
        key: perm.key,
        moduleId: salesModule.id,
        resource: perm.resource,
        action: perm.action,
        displayName: perm.displayName,
        description: perm.description,
        sensitivity: perm.sensitivity,
        isActive: true,
      },
      update: {
        displayName: perm.displayName,
        description: perm.description,
        sensitivity: perm.sensitivity,
        isActive: true,
      },
    });
    permIdByKey.set(perm.key, record.id);
  }
  console.log(`✓ Synced ${salesPermissions.length} sales permissions.`);

  const salesScreens = STANDARD_SCREENS.filter((s) => s.moduleKey === 'sales');
  for (const scr of salesScreens) {
    await prisma.screen.upsert({
      where: { key: scr.key },
      create: {
        key: scr.key,
        moduleId: salesModule.id,
        name: scr.name,
        description: scr.description,
        routePath: scr.routePath,
        requiredPermissionKey: scr.requiredPermissionKey,
        displayOrder: scr.displayOrder,
        isNavVisible: scr.isNavVisible,
        isActive: true,
      },
      update: {
        name: scr.name,
        description: scr.description,
        routePath: scr.routePath,
        requiredPermissionKey: scr.requiredPermissionKey,
        displayOrder: scr.displayOrder,
        isNavVisible: scr.isNavVisible,
        isActive: true,
      },
    });
  }
  console.log(`✓ Synced ${salesScreens.length} sales screens.`);

  for (const roleDef of DEFAULT_ROLES) {
    const role = await prisma.role.upsert({
      where: { key: roleDef.key },
      create: {
        key: roleDef.key,
        name: roleDef.name,
        description: roleDef.description,
        roleType: roleDef.roleType,
        isSystemProtected: roleDef.isSystemProtected,
        isActive: true,
      },
      update: {},
    });

    const roleSalesKeys = roleDef.defaultPermissionKeys.filter((k) => permIdByKey.has(k));
    for (const k of roleSalesKeys) {
      const permissionId = permIdByKey.get(k)!;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        create: { roleId: role.id, permissionId },
        update: {},
      });
    }
  }
  console.log('✓ Synced sales permissions onto default roles.');

  // 2. Seed per active company
  const fallbackCurrency = await prisma.currency.findFirst({ orderBy: { id: 'asc' } });
  const companies = await prisma.company.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  });

  for (const company of companies) {
    const companyId = company.id;
    const defaultCurrencyId = company.defaultCurrencyId ?? fallbackCurrency?.id ?? 1;

    // 2a. Sales Types
    const typeMap = new Map<string, bigint>();
    for (const st of DEFAULT_SALES_TYPES) {
      const record = await prisma.salesType.upsert({
        where: { companyId_code: { companyId, code: st.code } },
        create: {
          companyId,
          ...st,
          isActive: true,
        },
        update: {
          name: st.name,
          description: st.description,
          requiresCustomer: st.requiresCustomer,
          requiresCreditCheck: st.requiresCreditCheck,
          defaultPaymentTermsDays: st.defaultPaymentTermsDays,
          allowPartialFulfillment: st.allowPartialFulfillment,
          allowPartialPayment: st.allowPartialPayment,
          allowMultipleInvoices: st.allowMultipleInvoices,
        },
      });
      typeMap.set(st.code, record.id);
    }

    // 2b. Global Default Company Sales Policy
    await upsertSalesPolicy({
      companyId,
      salesChannelId: null,
      salesTypeId: null,
      policyName: 'Company Global Default Policy',
      invoiceIssuancePolicy: 'ON_GOODS_DISPATCH',
      stockReservationPolicy: 'ON_ORDER_CONFIRMATION',
      insufficientStockPolicy: 'ALLOW_SPLIT_WAREHOUSES',
      paymentEnforcementPolicy: 'PAYMENT_BEFORE_DISPATCH',
      minimumDepositPercent: 0,
      reservationExpiryMinutes: 1440,
      allowBackorders: false,
      allowSplitFulfillment: true,
      requiresManagerApprovalForDiscount: true,
      maxUnapprovedDiscountPercent: 10,
    });

    // 2c. Per-Type Policies
    const cashId = typeMap.get('CASH')!;
    await upsertSalesPolicy({
      companyId,
      salesChannelId: null,
      salesTypeId: cashId,
      policyName: 'Cash Sale Policy',
      invoiceIssuancePolicy: 'ON_PAYMENT_CONFIRMATION',
      stockReservationPolicy: 'ON_ORDER_CONFIRMATION',
      insufficientStockPolicy: 'REJECT_ORDER',
      paymentEnforcementPolicy: 'FULL_PREPAYMENT',
      minimumDepositPercent: 100,
      reservationExpiryMinutes: 120,
      allowBackorders: false,
      allowSplitFulfillment: true,
      requiresManagerApprovalForDiscount: true,
      maxUnapprovedDiscountPercent: 10,
    });

    const creditId = typeMap.get('CREDIT_30')!;
    await upsertSalesPolicy({
      companyId,
      salesChannelId: null,
      salesTypeId: creditId,
      policyName: 'Net-30 Credit Policy',
      invoiceIssuancePolicy: 'ON_GOODS_DISPATCH',
      stockReservationPolicy: 'ON_ORDER_CONFIRMATION',
      insufficientStockPolicy: 'BACKORDER_REMAINDER',
      paymentEnforcementPolicy: 'DEFERRED_CREDIT',
      minimumDepositPercent: 0,
      reservationExpiryMinutes: 4320,
      allowBackorders: true,
      allowSplitFulfillment: true,
      requiresManagerApprovalForDiscount: true,
      maxUnapprovedDiscountPercent: 15,
    });

    const wholesaleId = typeMap.get('WHOLESALE')!;
    await upsertSalesPolicy({
      companyId,
      salesChannelId: null,
      salesTypeId: wholesaleId,
      policyName: 'Wholesale Fulfillment Policy',
      invoiceIssuancePolicy: 'ON_GOODS_DISPATCH',
      stockReservationPolicy: 'ON_ORDER_CONFIRMATION',
      insufficientStockPolicy: 'ALLOW_SPLIT_WAREHOUSES',
      paymentEnforcementPolicy: 'PARTIAL_DEPOSIT',
      minimumDepositPercent: 25,
      reservationExpiryMinutes: 2880,
      allowBackorders: true,
      allowSplitFulfillment: true,
      requiresManagerApprovalForDiscount: true,
      maxUnapprovedDiscountPercent: 20,
    });

    const codId = typeMap.get('COD')!;
    await upsertSalesPolicy({
      companyId,
      salesChannelId: null,
      salesTypeId: codId,
      policyName: 'Cash On Delivery Policy',
      invoiceIssuancePolicy: 'ON_GOODS_DISPATCH',
      stockReservationPolicy: 'ON_ORDER_CONFIRMATION',
      insufficientStockPolicy: 'ACCEPT_AVAILABLE_ONLY',
      paymentEnforcementPolicy: 'CASH_ON_DELIVERY',
      minimumDepositPercent: 0,
      reservationExpiryMinutes: 1440,
      allowBackorders: false,
      allowSplitFulfillment: false,
      requiresManagerApprovalForDiscount: true,
      maxUnapprovedDiscountPercent: 10,
    });

    // 2d. POS Channel specific policy if POS channel exists
    const posChannel = await prisma.salesChannel.findFirst({
      where: { companyId, code: { in: ['POS', 'POS_MAIN', 'DEFAULT_POS'] } },
    });
    if (posChannel) {
      await upsertSalesPolicy({
        companyId,
        salesChannelId: posChannel.id,
        salesTypeId: cashId,
        policyName: 'POS Immediate Cash Checkout Policy',
        invoiceIssuancePolicy: 'ON_PAYMENT_CONFIRMATION',
        stockReservationPolicy: 'ON_ORDER_CONFIRMATION',
        insufficientStockPolicy: 'REJECT_ORDER',
        paymentEnforcementPolicy: 'FULL_PREPAYMENT',
        minimumDepositPercent: 100,
        reservationExpiryMinutes: 60,
        allowBackorders: false,
        allowSplitFulfillment: false,
        requiresManagerApprovalForDiscount: true,
        maxUnapprovedDiscountPercent: 10,
      });
    }

    // 2e. Sample Customer Credit Profiles for first 5 active customers without profiles
    const customers = await prisma.customer.findMany({
      where: { companyId, isActive: true },
      take: 5,
      orderBy: { id: 'asc' },
    });

    for (const customer of customers) {
      await prisma.customerCreditProfile.upsert({
        where: { customerId: customer.id },
        create: {
          companyId,
          customerId: customer.id,
          creditLimit: 5000.0,
          paymentTermsDays: 30,
          gracePeriodDays: 5,
          maxOverdueDaysAllowed: 15,
          isCreditHold: false,
          currencyId: defaultCurrencyId,
          notes: 'Default seeded credit profile',
        },
        update: {},
      });
    }

    console.log(
      `✓ Company [${companyId.toString()}] ${company.legalName}: Seeded 5 sales types, policies, and ${customers.length} customer credit profiles.`
    );
  }

  console.log('✓ Sales Management seeding complete.');
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith('sales-management.seed.ts')
) {
  seedSalesManagement()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Failed to seed Sales Management module:', err);
      process.exit(1);
    });
}
