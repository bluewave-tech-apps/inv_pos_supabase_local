/**
 * Supplier Product Catalog & UOM Service
 * Feature: 009-supplier-management (US4: T040)
 * @module modules/suppliers/services/supplier-product.service
 */

import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import {
  CreateSupplierProductSchema,
  UpdateSupplierProductSchema,
  type CreateSupplierProductInput,
  type UpdateSupplierProductInput,
} from '../schemas/supplier-product.schema';
import { SupplierAuditService } from './supplier-audit.service';
import { parseBigIntId } from '../utils/supplier-auth.server';
import type { SupplierProductDTO } from '../types/supplier.types';

export class SupplierProductService {
  private auditService: SupplierAuditService;

  constructor() {
    this.auditService = new SupplierAuditService();
  }

  /**
   * Link a central catalog product or variant to a supplier
   */
  async linkProduct(
    input: CreateSupplierProductInput,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<SupplierProductDTO> {
    const validated = CreateSupplierProductSchema.parse(input);
    const supplierId = parseBigIntId(validated.supplierId, 'supplierId');
    const productId = parseBigIntId(validated.productId, 'productId');
    const variantId = validated.variantId
      ? parseBigIntId(validated.variantId, 'variantId')
      : null;
    const purchaseUomId = parseBigIntId(validated.purchaseUomId, 'purchaseUomId');

    // 1. Verify supplier belongs to company
    const supplier = await prisma.supplier.findFirstOrThrow({
      where: { id: supplierId, companyId: context.companyId },
    });

    // 2. Verify product exists and load base UOM
    const product = await prisma.product.findFirstOrThrow({
      where: { id: productId, companyId: context.companyId },
      include: { baseUom: true },
    });

    // 3. Verify variant (if specified) belongs to product
    let variant = null;
    if (variantId) {
      variant = await prisma.productVariant.findFirstOrThrow({
        where: { id: variantId, productId },
      });
    }

    // 4. Verify purchase UOM and conversion factor
    const purchaseUom = await prisma.unitOfMeasure.findUniqueOrThrow({
      where: { id: purchaseUomId },
    });

    const conversionFactor = await this.resolveConversionFactor(
      productId,
      purchaseUom,
      product.baseUom
    );

    // 5. Check duplicate mapping
    const existingMapping = await prisma.supplierProduct.findFirst({
      where: {
        supplierId,
        productId,
        variantId,
      },
    });

    if (existingMapping) {
      throw new Error('Product mapping already exists for this supplier.');
    }

    // 6. Atomically persist mapping and adjust preferred vendor flag if true
    const created = await prisma.$transaction(async (tx) => {
      if (validated.isPreferred) {
        await tx.supplierProduct.updateMany({
          where: {
            productId,
            variantId,
            isPreferred: true,
          },
          data: { isPreferred: false },
        });
      }

      return tx.supplierProduct.create({
        data: {
          supplierId,
          productId,
          variantId,
          supplierSku: validated.supplierSku || null,
          supplierBarcode: validated.supplierBarcode || null,
          purchaseUomId,
          minOrderQuantity: new Decimal(validated.minOrderQuantity),
          leadTimeDays: validated.leadTimeDays,
          isPreferred: validated.isPreferred,
          notes: validated.notes || null,
        },
        include: {
          product: { include: { baseUom: true } },
          variant: true,
          purchaseUom: true,
        },
      });
    });

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'PRODUCT_LINKED',
      actorEmployeeId: context.employeeId,
      details: `Linked product ${product.productCode} (${product.name}) with purchase UOM ${purchaseUom.name}. Preferred: ${validated.isPreferred}`,
    });

    return this.mapToDTO(created, conversionFactor);
  }

  /**
   * Update logistics parameters and preferred flag for a supplier product
   */
  async updateProductMapping(
    input: UpdateSupplierProductInput,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<SupplierProductDTO> {
    const validated = UpdateSupplierProductSchema.parse(input);
    const mappingId = parseBigIntId(validated.id, 'mappingId');
    const supplierId = parseBigIntId(validated.supplierId, 'supplierId');

    const existing = await prisma.supplierProduct.findFirstOrThrow({
      where: {
        id: mappingId,
        supplierId,
        supplier: { companyId: context.companyId },
      },
      include: {
        product: { include: { baseUom: true } },
        purchaseUom: true,
      },
    });

    let purchaseUom = existing.purchaseUom;
    if (validated.purchaseUomId && BigInt(validated.purchaseUomId) !== existing.purchaseUomId) {
      purchaseUom = await prisma.unitOfMeasure.findUniqueOrThrow({
        where: { id: BigInt(validated.purchaseUomId) },
      });
      await this.resolveConversionFactor(
        existing.productId,
        purchaseUom,
        existing.product.baseUom
      );
    }

    const conversionFactor = await this.resolveConversionFactor(
      existing.productId,
      purchaseUom,
      existing.product.baseUom
    );

    const updated = await prisma.$transaction(async (tx) => {
      if (validated.isPreferred === true) {
        await tx.supplierProduct.updateMany({
          where: {
            productId: existing.productId,
            variantId: existing.variantId,
            isPreferred: true,
            id: { not: mappingId },
          },
          data: { isPreferred: false },
        });
      }

      return tx.supplierProduct.update({
        where: { id: mappingId },
        data: {
          supplierSku: validated.supplierSku !== undefined ? validated.supplierSku : existing.supplierSku,
          supplierBarcode: validated.supplierBarcode !== undefined ? validated.supplierBarcode : existing.supplierBarcode,
          purchaseUomId: validated.purchaseUomId ? BigInt(validated.purchaseUomId) : existing.purchaseUomId,
          minOrderQuantity: validated.minOrderQuantity
            ? new Decimal(validated.minOrderQuantity)
            : existing.minOrderQuantity,
          leadTimeDays: validated.leadTimeDays ?? existing.leadTimeDays,
          isPreferred: validated.isPreferred ?? existing.isPreferred,
          isActive: validated.isActive ?? existing.isActive,
          notes: validated.notes !== undefined ? validated.notes : existing.notes,
        },
        include: {
          product: { include: { baseUom: true } },
          variant: true,
          purchaseUom: true,
        },
      });
    });

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'PRODUCT_MAPPING_UPDATED',
      actorEmployeeId: context.employeeId,
      details: `Updated mapping for product ${existing.product.productCode}`,
    });

    return this.mapToDTO(updated, conversionFactor);
  }

  /**
   * List all products linked to a supplier
   */
  async listSupplierProducts(supplierId: bigint, companyId: bigint): Promise<SupplierProductDTO[]> {
    const mappings = await prisma.supplierProduct.findMany({
      where: {
        supplierId,
        supplier: { companyId },
      },
      include: {
        product: { include: { baseUom: true } },
        variant: true,
        purchaseUom: true,
      },
      orderBy: [{ isPreferred: 'desc' }, { createdAt: 'desc' }],
    });

    const productIds = Array.from(new Set(mappings.map((m) => m.productId)));
    const customConversions =
      productIds.length > 0
        ? await prisma.productUnitConversion.findMany({
            where: { productId: { in: productIds } },
          })
        : [];
    const customConvMap = new Map<string, Decimal>();
    for (const c of customConversions) {
      customConvMap.set(
        `${c.productId.toString()}::${c.fromUomId.toString()}::${c.toUomId.toString()}`,
        new Decimal(c.conversionFactor.toString())
      );
    }

    const results: SupplierProductDTO[] = [];
    for (const mapping of mappings) {
      const purchaseUom = mapping.purchaseUom;
      const baseUom = mapping.product.baseUom;
      let factor = '1.0000';

      if (purchaseUom.id === baseUom.id) {
        factor = '1.0000';
      } else if (purchaseUom.categoryId === baseUom.categoryId) {
        const pFactor = new Decimal(purchaseUom.factorToBase.toString());
        const bFactor = new Decimal(baseUom.factorToBase.toString());
        if (!bFactor.isZero()) {
          factor = pFactor.dividedBy(bFactor).toFixed(4);
        }
      } else {
        const key = `${mapping.productId.toString()}::${purchaseUom.id.toString()}::${baseUom.id.toString()}`;
        const custom = customConvMap.get(key);
        if (custom) {
          factor = custom.toFixed(4);
        }
      }

      results.push(this.mapToDTO(mapping, factor));
    }

    return results;
  }

  /**
   * Delete a product mapping
   */
  async deleteProductMapping(
    mappingId: bigint,
    supplierId: bigint,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<void> {
    const mapping = await prisma.supplierProduct.findFirstOrThrow({
      where: {
        id: mappingId,
        supplierId,
        supplier: { companyId: context.companyId },
      },
      include: { product: true },
    });

    await prisma.supplierProduct.delete({
      where: { id: mappingId },
    });

    await this.auditService.logSecurityEvent({
      supplierId,
      action: 'PRODUCT_UNLINKED',
      actorEmployeeId: context.employeeId,
      details: `Removed catalog link for product ${mapping.product.productCode}`,
    });
  }

  /**
   * Resolve conversion factor from purchase UOM to product base UOM
   */
  private async resolveConversionFactor(
    productId: bigint,
    purchaseUom: any,
    baseUom: any
  ): Promise<Decimal> {
    // 1. Direct match: purchase UOM is base UOM
    if (purchaseUom.id === baseUom.id) {
      return new Decimal(1);
    }

    // 2. Same category: conversion via standard factorToBase
    if (purchaseUom.categoryId === baseUom.categoryId) {
      const pFactor = new Decimal(purchaseUom.factorToBase.toString());
      const bFactor = new Decimal(baseUom.factorToBase.toString());
      if (!bFactor.isZero()) {
        return pFactor.dividedBy(bFactor);
      }
    }

    // 3. Custom product-specific conversion
    const customConversion = await prisma.productUnitConversion.findFirst({
      where: {
        productId,
        fromUomId: purchaseUom.id,
        toUomId: baseUom.id,
      },
    });

    if (customConversion) {
      return new Decimal(customConversion.conversionFactor.toString());
    }

    throw new Error(
      `Cannot link product: No valid UOM conversion exists between purchase UOM '${purchaseUom.name}' and product base UOM '${baseUom.name}'.`
    );
  }

  private mapToDTO(mapping: any, conversionFactor: Decimal | string): SupplierProductDTO {
    const factorStr =
      typeof conversionFactor === 'string'
        ? conversionFactor
        : conversionFactor.toFixed(4);

    return {
      id: mapping.id.toString(),
      supplierId: mapping.supplierId.toString(),
      productId: mapping.productId.toString(),
      productName: mapping.product?.name || '',
      productSku: mapping.product?.primarySku || '',
      variantId: mapping.variantId ? mapping.variantId.toString() : null,
      variantName: mapping.variant ? mapping.variant.variantName : null,
      supplierSku: mapping.supplierSku,
      supplierBarcode: mapping.supplierBarcode,
      purchaseUomId: mapping.purchaseUomId.toString(),
      purchaseUomName: mapping.purchaseUom?.name || '',
      baseUomName: mapping.product?.baseUom?.name || '',
      uomConversionFactor: factorStr,
      minOrderQuantity: mapping.minOrderQuantity.toString(),
      leadTimeDays: mapping.leadTimeDays,
      isPreferred: mapping.isPreferred,
      isActive: mapping.isActive,
      currentContractPrice: null,
      notes: mapping.notes,
      createdAt: mapping.createdAt.toISOString(),
    };
  }
}

