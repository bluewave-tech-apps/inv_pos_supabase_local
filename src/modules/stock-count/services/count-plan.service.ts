/**
 * Stock Count Plan Service
 * Feature: 019-stock-count-management (T013)
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import { DocumentSequenceService } from '@/modules/documents/services/document-sequence.service';
import { formatCost4, formatPercent2 } from '../utils/count-math';
import {
  CreateCountPlanSchema,
  UpdateCountPlanSchema,
  type CreateCountPlanInput,
  type UpdateCountPlanInput,
} from '../schemas/count-plan.schema';
import type { CountPlanDTO } from '../types/stock-count.types';

export class CountPlanService {
  private documentSequenceService = new DocumentSequenceService();

  /**
   * Create a new reusable stock count plan
   */
  async createPlan(
    input: CreateCountPlanInput,
    actorEmployeeId?: string,
    tx?: Prisma.TransactionClient
  ): Promise<CountPlanDTO> {
    const validated = CreateCountPlanSchema.parse(input);
    const client = tx ?? prisma;

    const companyIdBigInt = BigInt(validated.companyId);
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    // Generate concurrency-safe plan number
    const planNumber = await this.documentSequenceService.nextNumber(
      {
        companyId: validated.companyId,
        documentType: 'STOCK_COUNT_PLAN',
        prefix: 'CNT-PLAN',
      },
      client
    );

    const plan = await client.inventoryCountPlan.create({
      data: {
        companyId: companyIdBigInt,
        planNumber,
        name: validated.name,
        description: validated.description ?? null,
        countType: validated.countType as any,
        defaultLockMode: validated.defaultLockMode as any,
        isBlindCount: validated.isBlindCount,
        varianceThresholdQty: validated.varianceThresholdQty ? validated.varianceThresholdQty : null,
        varianceThresholdPct: validated.varianceThresholdPct ? validated.varianceThresholdPct : null,
        varianceThresholdVal: validated.varianceThresholdVal ? validated.varianceThresholdVal : null,
        recountThresholdPct: validated.recountThresholdPct ? validated.recountThresholdPct : null,
        recountThresholdVal: validated.recountThresholdVal ? validated.recountThresholdVal : null,
        requireSegregation: validated.requireSegregation,
        cronSchedule: validated.cronSchedule ?? null,
        createdByEmployeeId: actorEmpIdBigInt,
        updatedByEmployeeId: actorEmpIdBigInt,
        scopes: {
          create: validated.scopes.map((s) => ({
            warehouseId: BigInt(s.warehouseId),
            zoneId: s.zoneId ? BigInt(s.zoneId) : null,
            locationId: s.locationId ? BigInt(s.locationId) : null,
            categoryId: s.categoryId ? BigInt(s.categoryId) : null,
            productId: s.productId ? BigInt(s.productId) : null,
            variantId: s.variantId ? BigInt(s.variantId) : null,
          })),
        },
      },
      include: {
        scopes: {
          include: {
            warehouse: { select: { name: true } },
            location: { select: { locationCode: true } },
            category: { select: { name: true } },
            product: { select: { name: true } },
          },
        },
        _count: {
          select: { sessions: true },
        },
      },
    });

    return this.mapToDTO(plan);
  }

  /**
   * Update an existing count plan
   */
  async updatePlan(
    input: UpdateCountPlanInput,
    actorEmployeeId?: string,
    tx?: Prisma.TransactionClient
  ): Promise<CountPlanDTO> {
    const validated = UpdateCountPlanSchema.parse(input);
    const client = tx ?? prisma;
    const actorEmpIdBigInt = actorEmployeeId ? BigInt(actorEmployeeId) : null;

    const existing = await client.inventoryCountPlan.findUnique({
      where: { id: validated.id },
    });
    if (!existing) {
      throw new Error(`Stock Count Plan not found: ${validated.id}`);
    }

    const updated = await client.inventoryCountPlan.update({
      where: { id: validated.id },
      data: {
        name: validated.name !== undefined ? validated.name : undefined,
        description: validated.description !== undefined ? validated.description : undefined,
        countType: validated.countType ? (validated.countType as any) : undefined,
        defaultLockMode: validated.defaultLockMode ? (validated.defaultLockMode as any) : undefined,
        isBlindCount: validated.isBlindCount !== undefined ? validated.isBlindCount : undefined,
        varianceThresholdQty: validated.varianceThresholdQty !== undefined ? validated.varianceThresholdQty : undefined,
        varianceThresholdPct: validated.varianceThresholdPct !== undefined ? validated.varianceThresholdPct : undefined,
        varianceThresholdVal: validated.varianceThresholdVal !== undefined ? validated.varianceThresholdVal : undefined,
        recountThresholdPct: validated.recountThresholdPct !== undefined ? validated.recountThresholdPct : undefined,
        recountThresholdVal: validated.recountThresholdVal !== undefined ? validated.recountThresholdVal : undefined,
        requireSegregation: validated.requireSegregation !== undefined ? validated.requireSegregation : undefined,
        cronSchedule: validated.cronSchedule !== undefined ? validated.cronSchedule : undefined,
        isActive: validated.isActive !== undefined ? validated.isActive : undefined,
        updatedByEmployeeId: actorEmpIdBigInt,
      },
      include: {
        scopes: {
          include: {
            warehouse: { select: { name: true } },
            location: { select: { locationCode: true } },
            category: { select: { name: true } },
            product: { select: { name: true } },
          },
        },
        _count: {
          select: { sessions: true },
        },
      },
    });

    return this.mapToDTO(updated);
  }

  /**
   * Get single count plan by ID
   */
  async getPlanById(id: string): Promise<CountPlanDTO | null> {
    const plan = await prisma.inventoryCountPlan.findUnique({
      where: { id },
      include: {
        scopes: {
          include: {
            warehouse: { select: { name: true } },
            location: { select: { locationCode: true } },
            category: { select: { name: true } },
            product: { select: { name: true } },
          },
        },
        _count: {
          select: { sessions: true },
        },
      },
    });

    if (!plan) return null;
    return this.mapToDTO(plan);
  }

  /**
   * List count plans for a company
   */
  async listPlans(params: {
    companyId: string;
    isActive?: boolean;
    countType?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ items: CountPlanDTO[]; total: number }> {
    const where: Prisma.InventoryCountPlanWhereInput = {
      companyId: BigInt(params.companyId),
      isActive: params.isActive !== undefined ? params.isActive : undefined,
      countType: params.countType ? (params.countType as any) : undefined,
      name: params.search
        ? { contains: params.search, mode: 'insensitive' }
        : undefined,
    };

    const [items, total] = await Promise.all([
      prisma.inventoryCountPlan.findMany({
        where,
        include: {
          scopes: {
            include: {
              warehouse: { select: { name: true } },
              location: { select: { locationCode: true } },
              category: { select: { name: true } },
              product: { select: { name: true } },
            },
          },
          _count: {
            select: { sessions: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: params.limit ?? 50,
        skip: params.offset ?? 0,
      }),
      prisma.inventoryCountPlan.count({ where }),
    ]);

    return {
      items: items.map((p) => this.mapToDTO(p)),
      total,
    };
  }

  private mapToDTO(plan: any): CountPlanDTO {
    return {
      id: plan.id,
      companyId: plan.companyId.toString(),
      planNumber: plan.planNumber,
      name: plan.name,
      description: plan.description ?? null,
      countType: plan.countType,
      defaultLockMode: plan.defaultLockMode,
      isBlindCount: plan.isBlindCount,
      varianceThresholdQty: plan.varianceThresholdQty !== null && plan.varianceThresholdQty !== undefined ? formatCost4(plan.varianceThresholdQty) : null,
      varianceThresholdPct: plan.varianceThresholdPct !== null && plan.varianceThresholdPct !== undefined ? formatPercent2(plan.varianceThresholdPct) : null,
      varianceThresholdVal: plan.varianceThresholdVal !== null && plan.varianceThresholdVal !== undefined ? formatCost4(plan.varianceThresholdVal) : null,
      recountThresholdPct: plan.recountThresholdPct !== null && plan.recountThresholdPct !== undefined ? formatPercent2(plan.recountThresholdPct) : null,
      recountThresholdVal: plan.recountThresholdVal !== null && plan.recountThresholdVal !== undefined ? formatCost4(plan.recountThresholdVal) : null,
      requireSegregation: plan.requireSegregation,
      cronSchedule: plan.cronSchedule ?? null,
      isActive: plan.isActive,
      scopesCount: plan.scopes?.length ?? 0,
      activeSessionsCount: plan._count?.sessions ?? 0,
      scopes: plan.scopes?.map((s: any) => ({
        id: s.id,
        planId: s.planId,
        warehouseId: s.warehouseId.toString(),
        warehouseName: s.warehouse?.name,
        zoneId: s.zoneId ? s.zoneId.toString() : null,
        locationId: s.locationId ? s.locationId.toString() : null,
        locationCode: s.location?.locationCode,
        categoryId: s.categoryId ? s.categoryId.toString() : null,
        categoryName: s.category?.name,
        productId: s.productId ? s.productId.toString() : null,
        productName: s.product?.name,
        variantId: s.variantId ? s.variantId.toString() : null,
      })),
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
    };
  }
}

export const countPlanService = new CountPlanService();
