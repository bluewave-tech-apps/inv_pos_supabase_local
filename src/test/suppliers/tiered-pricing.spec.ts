/**
 * Unit & Integration Tests: Historical Supplier Pricing & Quantity-Based Price Breaks
 * Feature: 009-supplier-management (US5: T044)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import { SupplierService } from '@/modules/suppliers/services/supplier.service';
import { SupplierProductService } from '@/modules/suppliers/services/supplier-product.service';
import { SupplierPricingService } from '@/modules/suppliers/services/supplier-pricing.service';

describe('US5: Historical Supplier Pricing & Tiered Breaks', () => {
  const supplierService = new SupplierService();
  const productService = new SupplierProductService();
  const pricingService = new SupplierPricingService();

  let companyId: bigint;
  let employee1Id: bigint;
  let employee2Id: bigint;
  let supplierId: bigint;
  let productId: bigint;
  let supplierProductId: bigint;
  let currencyId: number;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Locate company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // 2. Locate employees
    const employees = await prisma.employee.findMany({
      where: { primaryBranch: { companyId: company.id } },
      take: 2,
    });
    employee1Id = employees[0].id;
    employee2Id = employees.length > 1 ? employees[1].id : employees[0].id;

    // 3. Currency
    const currency = await prisma.currency.findFirstOrThrow({ where: { isActive: true } });
    currencyId = currency.id;

    // 4. Base UOM & Category
    const baseUom = await prisma.unitOfMeasure.findFirstOrThrow({ where: { isBaseUnit: true } });
    const productCategory = await prisma.productCategory.findFirstOrThrow();

    // 5. Product & Supplier
    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-PRC-${suffix}`,
        name: `Pricing Test Product ${suffix}`,
        categoryId: productCategory.id,
        baseUomId: baseUom.id,
        primarySku: `SKU-PRC-${suffix}`,
      },
    });
    productId = product.id;

    const supplier = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-PRC-${suffix}`,
        name: `Pricing Supplier ${suffix}`,
      },
      employee1Id.toString()
    );
    supplierId = BigInt(supplier.id);

    // 6. Link Product
    const mapping = await productService.linkProduct(
      {
        supplierId: supplierId.toString(),
        productId: productId.toString(),
        purchaseUomId: baseUom.id.toString(),
        minOrderQuantity: '1.0000',
        leadTimeDays: 7,
      },
      { companyId, employeeId: employee1Id }
    );
    supplierProductId = BigInt(mapping.id);
  });

  it('rejects price schedules with non-positive prices or overlapping quantity breaks', async () => {
    // Zero or negative price
    await expect(
      pricingService.createPriceSchedule(
        {
          supplierProductId: supplierProductId.toString(),
          currencyId: currencyId.toString(),
          effectiveFrom: '2026-01-01T00:00:00.000Z',
          effectiveTo: '2026-12-31T23:59:59.999Z',
          priceBreaks: [
            { minQuantity: '1.0000', maxQuantity: '50.0000', unitPrice: '0.0000' },
          ],
        },
        { companyId, employeeId: employee1Id }
      )
    ).rejects.toThrow(/Price must be strictly positive/i);

    // Overlapping quantity breaks (e.g. 1-50 and 40-100)
    await expect(
      pricingService.createPriceSchedule(
        {
          supplierProductId: supplierProductId.toString(),
          currencyId: currencyId.toString(),
          effectiveFrom: '2026-01-01T00:00:00.000Z',
          effectiveTo: '2026-12-31T23:59:59.999Z',
          priceBreaks: [
            { minQuantity: '1.0000', maxQuantity: '50.0000', unitPrice: '100.0000' },
            { minQuantity: '40.0000', maxQuantity: '100.0000', unitPrice: '90.0000' },
          ],
        },
        { companyId, employeeId: employee1Id }
      )
    ).rejects.toThrow(/Quantity breaks overlap/i);
  });

  it('creates a draft price schedule with valid volume tiers and approves it', async () => {
    const schedule = await pricingService.createPriceSchedule(
      {
        supplierProductId: supplierProductId.toString(),
        currencyId: currencyId.toString(),
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: '2026-12-31T23:59:59.999Z',
        priceBreaks: [
          { minQuantity: '1.0000', maxQuantity: '49.0000', unitPrice: '100.0000' },
          { minQuantity: '50.0000', maxQuantity: '99.0000', unitPrice: '95.0000' },
          { minQuantity: '100.0000', maxQuantity: null, unitPrice: '90.0000' },
        ],
      },
      { companyId, employeeId: employee1Id }
    );

    expect(schedule.id).toBeDefined();
    expect(schedule.status).toBe('DRAFT');
    expect(schedule.priceBreaks.length).toBe(3);

    // Approve schedule
    const approved = await pricingService.approvePriceSchedule(
      {
        priceScheduleId: schedule.id,
        decision: 'APPROVED',
      },
      { companyId, employeeId: employee2Id }
    );

    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedAt).toBeDefined();
  });

  it('resolves correct tiered unit price based on purchased quantity and order date', async () => {
    const testDate = new Date('2026-06-15T12:00:00.000Z');

    // 1. Quantity 25 -> Tier 1 (1-49): unit price 100.0000
    const res25 = await pricingService.resolvePrice({
      supplierProductId,
      quantity: new Decimal('25.0000'),
      currencyId,
      orderDate: testDate,
    });
    expect(res25).not.toBeNull();
    expect(res25!.unitPrice.toNumber()).toBe(100);

    // 2. Quantity 60 -> Tier 2 (50-99): unit price 95.0000
    const res60 = await pricingService.resolvePrice({
      supplierProductId,
      quantity: new Decimal('60.0000'),
      currencyId,
      orderDate: testDate,
    });
    expect(res60).not.toBeNull();
    expect(res60!.unitPrice.toNumber()).toBe(95);

    // 3. Quantity 150 -> Tier 3 (100+): unit price 90.0000
    const res150 = await pricingService.resolvePrice({
      supplierProductId,
      quantity: new Decimal('150.0000'),
      currencyId,
      orderDate: testDate,
    });
    expect(res150).not.toBeNull();
    expect(res150!.unitPrice.toNumber()).toBe(90);
  });

  it('prevents overlapping approved price agreements via database trigger', async () => {
    // Create an overlapping schedule (e.g. 2026-06-01 to 2026-09-01)
    const overlapSchedule = await pricingService.createPriceSchedule(
      {
        supplierProductId: supplierProductId.toString(),
        currencyId: currencyId.toString(),
        effectiveFrom: '2026-06-01T00:00:00.000Z',
        effectiveTo: '2026-09-01T23:59:59.999Z',
        priceBreaks: [
          { minQuantity: '1.0000', maxQuantity: null, unitPrice: '88.0000' },
        ],
      },
      { companyId, employeeId: employee1Id }
    );

    // Attempting to approve it triggers the SQL overlap constraint
    await expect(
      pricingService.approvePriceSchedule(
        {
          priceScheduleId: overlapSchedule.id,
          decision: 'APPROVED',
        },
        { companyId, employeeId: employee2Id }
      )
    ).rejects.toThrow(/conflicting active approved price agreement already exists/i);
  });
});

