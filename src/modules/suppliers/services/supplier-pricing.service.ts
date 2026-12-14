/**
 * Supplier Tiered Pricing Service
 * Feature: 009-supplier-management (US5: T046)
 * @module modules/suppliers/services/supplier-pricing.service
 */

import { prisma } from '@/lib/db/prisma';
import { Decimal } from 'decimal.js';
import {
  CreatePriceScheduleSchema,
  ApprovePriceScheduleSchema,
  type CreatePriceScheduleInput,
  type ApprovePriceScheduleInput,
} from '../schemas/supplier-pricing.schema';
import { parseBigIntId } from '../utils/supplier-auth.server';
import { SupplierAuditService } from './supplier-audit.service';
import type {
  SupplierProductPriceDTO,
  PriceScheduleStatus,
} from '../types/supplier.types';

export class SupplierPricingService {
  private auditService: SupplierAuditService;

  constructor() {
    this.auditService = new SupplierAuditService();
  }

  /**
   * Create a new draft price schedule with tiered volume price breaks
   */
  async createPriceSchedule(
    input: CreatePriceScheduleInput,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<SupplierProductPriceDTO> {
    const validated = CreatePriceScheduleSchema.parse(input);
    const supplierProductId = parseBigIntId(
      validated.supplierProductId,
      'supplierProductId'
    );
    const currencyId = Number(parseBigIntId(validated.currencyId, 'currencyId'));

    // Verify mapping exists and belongs to company
    const mapping = await prisma.supplierProduct.findFirstOrThrow({
      where: {
        id: supplierProductId,
        supplier: { companyId: context.companyId },
      },
      include: {
        supplier: true,
        product: true,
      },
    });

    const effectiveFrom = new Date(validated.effectiveFrom);
    const effectiveTo = validated.effectiveTo ? new Date(validated.effectiveTo) : null;

    const schedule = await prisma.$transaction(async (tx) => {
      const price = await tx.supplierProductPrice.create({
        data: {
          supplierProductId,
          currencyId,
          effectiveFrom,
          effectiveTo,
          status: 'DRAFT',
          isActive: true,
          priceBreaks: {
            create: validated.priceBreaks.map((b) => ({
              minQuantity: new Decimal(b.minQuantity),
              maxQuantity: b.maxQuantity ? new Decimal(b.maxQuantity) : null,
              unitPrice: new Decimal(b.unitPrice),
            })),
          },
        },
        include: {
          currency: true,
          priceBreaks: { orderBy: { minQuantity: 'asc' } },
          approvedByEmployee: true,
        },
      });

      return price;
    });

    await this.auditService.logSecurityEvent({
      supplierId: mapping.supplierId,
      action: 'PRICE_SCHEDULE_CREATED',
      actorEmployeeId: context.employeeId,
      details: `Created draft price schedule for product ${mapping.product.productCode} (${validated.priceBreaks.length} tiers)`,
    });

    return this.mapToDTO(schedule);
  }

  /**
   * Approve or reject a supplier price schedule
   */
  async approvePriceSchedule(
    input: ApprovePriceScheduleInput,
    context: { companyId: bigint; employeeId: bigint }
  ): Promise<SupplierProductPriceDTO> {
    const validated = ApprovePriceScheduleSchema.parse(input);
    const priceScheduleId = parseBigIntId(validated.priceScheduleId, 'priceScheduleId');

    const existing = await prisma.supplierProductPrice.findFirstOrThrow({
      where: {
        id: priceScheduleId,
        supplierProduct: {
          supplier: { companyId: context.companyId },
        },
      },
      include: {
        supplierProduct: {
          include: { supplier: true, product: true },
        },
      },
    });

    // Update status (trigger trg_supplier_product_prices_check_overlap executes on APPROVED)
    const updated = await prisma.supplierProductPrice.update({
      where: { id: priceScheduleId },
      data: {
        status: validated.decision,
        approvedByEmployeeId: context.employeeId,
        approvedAt: new Date(),
      },
      include: {
        currency: true,
        priceBreaks: { orderBy: { minQuantity: 'asc' } },
        approvedByEmployee: true,
      },
    });

    await this.auditService.logSecurityEvent({
      supplierId: existing.supplierProduct.supplierId,
      action: `PRICE_SCHEDULE_${validated.decision}`,
      actorEmployeeId: context.employeeId,
      details: `${validated.decision} price schedule (ID: ${priceScheduleId}) for ${existing.supplierProduct.product.productCode}${
        validated.comments ? `. Comments: ${validated.comments}` : ''
      }`,
    });

    return this.mapToDTO(updated);
  }

  /**
   * Deterministically resolves unit price given order quantity, date, and currency
   */
  async resolvePrice(params: {
    supplierProductId: bigint;
    quantity: Decimal;
    currencyId: number;
    orderDate: Date;
  }): Promise<{
    unitPrice: Decimal;
    priceScheduleId: bigint;
    priceBreakId: bigint;
    tierMinQuantity: Decimal;
    tierMaxQuantity: Decimal | null;
  } | null> {
    const { supplierProductId, quantity, currencyId, orderDate } = params;

    const schedules = await prisma.supplierProductPrice.findMany({
      where: {
        supplierProductId,
        currencyId,
        status: 'APPROVED',
        isActive: true,
        effectiveFrom: { lte: orderDate },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: orderDate } }],
      },
      include: {
        priceBreaks: { orderBy: { minQuantity: 'desc' } },
      },
      orderBy: { effectiveFrom: 'desc' },
      take: 1,
    });

    if (schedules.length === 0) {
      return null;
    }

    const schedule = schedules[0];
    for (const tier of schedule.priceBreaks) {
      const minQty = new Decimal(tier.minQuantity.toString());
      const maxQty = tier.maxQuantity ? new Decimal(tier.maxQuantity.toString()) : null;

      if (quantity.greaterThanOrEqualTo(minQty)) {
        if (!maxQty || quantity.lessThanOrEqualTo(maxQty)) {
          return {
            unitPrice: new Decimal(tier.unitPrice.toString()),
            priceScheduleId: schedule.id,
            priceBreakId: tier.id,
            tierMinQuantity: minQty,
            tierMaxQuantity: maxQty,
          };
        }
      }
    }

    return null;
  }

  /**
   * List price schedules for a specific supplier product mapping
   */
  async listPriceSchedules(
    supplierProductId: bigint,
    companyId: bigint
  ): Promise<SupplierProductPriceDTO[]> {
    const schedules = await prisma.supplierProductPrice.findMany({
      where: {
        supplierProductId,
        supplierProduct: { supplier: { companyId } },
      },
      include: {
        currency: true,
        priceBreaks: { orderBy: { minQuantity: 'asc' } },
        approvedByEmployee: true,
      },
      orderBy: { effectiveFrom: 'desc' },
    });

    return schedules.map(this.mapToDTO);
  }

  /**
   * List all price schedules for a supplier across all linked products
   */
  async listAllSupplierPriceSchedules(
    supplierId: bigint,
    companyId: bigint
  ): Promise<
    Array<
      SupplierProductPriceDTO & {
        productName: string;
        productSku: string;
        supplierSku: string | null;
      }
    >
  > {
    const schedules = await prisma.supplierProductPrice.findMany({
      where: {
        supplierProduct: {
          supplierId,
          supplier: { companyId },
        },
      },
      include: {
        supplierProduct: {
          include: { product: true },
        },
        currency: true,
        priceBreaks: { orderBy: { minQuantity: 'asc' } },
        approvedByEmployee: true,
      },
      orderBy: [{ status: 'asc' }, { effectiveFrom: 'desc' }],
    });

    return schedules.map((s) => ({
      ...this.mapToDTO(s),
      productName: s.supplierProduct.product.name,
      productSku: s.supplierProduct.product.primarySku,
      supplierSku: s.supplierProduct.supplierSku,
    }));
  }

  private mapToDTO(schedule: any): SupplierProductPriceDTO {
    return {
      id: schedule.id.toString(),
      supplierProductId: schedule.supplierProductId.toString(),
      currencyId: schedule.currencyId.toString(),
      currencyCode: schedule.currency?.code || 'EGP',
      effectiveFrom: schedule.effectiveFrom.toISOString(),
      effectiveTo: schedule.effectiveTo ? schedule.effectiveTo.toISOString() : null,
      status: schedule.status as PriceScheduleStatus,
      approvedByEmployeeName: schedule.approvedByEmployee
        ? `${schedule.approvedByEmployee.firstName} ${schedule.approvedByEmployee.lastName}`
        : null,
      approvedAt: schedule.approvedAt ? schedule.approvedAt.toISOString() : null,
      isActive: schedule.isActive,
      priceBreaks: (schedule.priceBreaks || []).map((b: any) => ({
        id: b.id.toString(),
        minQuantity: b.minQuantity.toString(),
        maxQuantity: b.maxQuantity ? b.maxQuantity.toString() : null,
        unitPrice: b.unitPrice.toString(),
      })),
      createdAt: schedule.createdAt.toISOString(),
    };
  }
}

