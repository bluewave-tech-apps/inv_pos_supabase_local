/**
 * Unit & Integration Tests: Supplier-Product Catalog & UOM Association
 * Feature: 009-supplier-management (US4: T038)
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import { SupplierService } from '@/modules/suppliers/services/supplier.service';
import { SupplierProductService } from '@/modules/suppliers/services/supplier-product.service';

describe('US4: Supplier-Product Catalog & Purchasing Units Association', () => {
  const supplierService = new SupplierService();
  const productService = new SupplierProductService();

  let companyId: bigint;
  let employeeId: bigint;
  let supplier1Id: bigint;
  let supplier2Id: bigint;
  let testProductId: bigint;
  let baseUomId: bigint;
  let sameCategoryUomId: bigint;
  let incompatibleUomId: bigint;
  const suffix = Date.now().toString().slice(-6);

  beforeAll(async () => {
    // 1. Locate company
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } });
    companyId = company.id;

    // 2. Locate employee
    const employee = await prisma.employee.findFirstOrThrow({
      where: { primaryBranch: { companyId: company.id } },
    });
    employeeId = employee.id;

    // 3. Locate UOMs:
    // Base unit (e.g. Piece / Unit)
    const baseUom = await prisma.unitOfMeasure.findFirstOrThrow({
      where: { isBaseUnit: true },
    });
    baseUomId = baseUom.id;

    // Same category UOM (e.g. Box / Pack in same unit category)
    const sameCatUom = await prisma.unitOfMeasure.findFirst({
      where: { categoryId: baseUom.categoryId, id: { not: baseUom.id } },
    });
    if (sameCatUom) {
      sameCategoryUomId = sameCatUom.id;
    } else {
      // Create one in the same category
      const createdUom = await prisma.unitOfMeasure.create({
        data: {
          categoryId: baseUom.categoryId,
          code: `BOX-${suffix}`,
          name: `Box of Units ${suffix}`,
          isBaseUnit: false,
          factorToBase: new Decimal('12.000000000000'),
        },
      });
      sameCategoryUomId = createdUom.id;
    }

    // Incompatible UOM (different unit category, e.g. Litre or Meter vs Unit)
    const diffCatUom = await prisma.unitOfMeasure.findFirst({
      where: { categoryId: { not: baseUom.categoryId } },
    });
    if (diffCatUom) {
      incompatibleUomId = diffCatUom.id;
    } else {
      const diffCat = await prisma.unitCategory.create({
        data: {
          code: `VOL-${suffix}`,
          name: `Volume Category ${suffix}`,
        },
      });
      const createdDiffUom = await prisma.unitOfMeasure.create({
        data: {
          categoryId: diffCat.id,
          code: `LITRE-${suffix}`,
          name: `Litre ${suffix}`,
          isBaseUnit: true,
          factorToBase: new Decimal('1.000000000000'),
        },
      });
      incompatibleUomId = createdDiffUom.id;
    }

    // 4. Create test product
    const category = await prisma.productCategory.findFirstOrThrow();
    const product = await prisma.product.create({
      data: {
        companyId,
        productCode: `PRD-SUP-${suffix}`,
        name: `Supplier Test Product ${suffix}`,
        categoryId: category.id,
        baseUomId,
        primarySku: `SKU-SUP-${suffix}`,
      },
    });
    testProductId = product.id;

    // 5. Create two test suppliers
    const s1 = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-P1-${suffix}`,
        name: `Product Supplier 1 ${suffix}`,
      },
      employeeId.toString()
    );
    supplier1Id = BigInt(s1.id);

    const s2 = await supplierService.createSupplier(
      {
        companyId: companyId.toString(),
        code: `SUP-P2-${suffix}`,
        name: `Product Supplier 2 ${suffix}`,
      },
      employeeId.toString()
    );
    supplier2Id = BigInt(s2.id);
  });

  it('rejects product linking when purchase UOM has no valid conversion to base UOM', async () => {
    await expect(
      productService.linkProduct(
        {
          supplierId: supplier1Id.toString(),
          productId: testProductId.toString(),
          purchaseUomId: incompatibleUomId.toString(),
          minOrderQuantity: '10.0000',
          leadTimeDays: 7,
        },
        { companyId, employeeId }
      )
    ).rejects.toThrow(/No valid UOM conversion/i);
  });

  it('links product to supplier with valid purchase UOM and logistics parameters', async () => {
    const linked = await productService.linkProduct(
      {
        supplierId: supplier1Id.toString(),
        productId: testProductId.toString(),
        purchaseUomId: sameCategoryUomId.toString(),
        minOrderQuantity: '5.0000',
        leadTimeDays: 14,
        supplierSku: `VEN-SKU-${suffix}`,
        supplierBarcode: `890123456789`,
        isPreferred: true,
      },
      { companyId, employeeId }
    );

    expect(linked.id).toBeDefined();
    expect(linked.productId).toBe(testProductId.toString());
    expect(linked.supplierId).toBe(supplier1Id.toString());
    expect(Number(linked.minOrderQuantity)).toBe(5);
    expect(linked.leadTimeDays).toBe(14);
    expect(linked.isPreferred).toBe(true);
    expect(linked.supplierSku).toBe(`VEN-SKU-${suffix}`);
  });

  it('rejects duplicate mapping of the same product/variant to the same supplier', async () => {
    await expect(
      productService.linkProduct(
        {
          supplierId: supplier1Id.toString(),
          productId: testProductId.toString(),
          purchaseUomId: baseUomId.toString(),
          minOrderQuantity: '1.0000',
          leadTimeDays: 7,
        },
        { companyId, employeeId }
      )
    ).rejects.toThrow(/already exists/i);
  });

  it('atomically manages preferred supplier designation for the same catalog product', async () => {
    // Supplier 1 is currently preferred.
    // Now link Supplier 2 to the same product and mark Supplier 2 as preferred.
    const linked2 = await productService.linkProduct(
      {
        supplierId: supplier2Id.toString(),
        productId: testProductId.toString(),
        purchaseUomId: baseUomId.toString(),
        minOrderQuantity: '10.0000',
        leadTimeDays: 5,
        isPreferred: true,
      },
      { companyId, employeeId }
    );

    expect(linked2.isPreferred).toBe(true);

    // Verify Supplier 1 is no longer preferred
    const s1Mapping = await prisma.supplierProduct.findFirstOrThrow({
      where: {
        supplierId: supplier1Id,
        productId: testProductId,
      },
    });

    expect(s1Mapping.isPreferred).toBe(false);
  });

  it('updates supplier product parameters and allows toggling preferred status', async () => {
    const list = await productService.listSupplierProducts(supplier1Id, companyId);
    expect(list.length).toBe(1);

    const updated = await productService.updateProductMapping(
      {
        id: list[0].id,
        supplierId: supplier1Id.toString(),
        minOrderQuantity: '20.0000',
        leadTimeDays: 10,
        isPreferred: true, // Re-assert preferred on Supplier 1
      },
      { companyId, employeeId }
    );

    expect(Number(updated.minOrderQuantity)).toBe(20);
    expect(updated.leadTimeDays).toBe(10);
    expect(updated.isPreferred).toBe(true);

    // Verify Supplier 2 was demoted
    const s2Mapping = await prisma.supplierProduct.findFirstOrThrow({
      where: { supplierId: supplier2Id, productId: testProductId },
    });
    expect(s2Mapping.isPreferred).toBe(false);
  });
});
