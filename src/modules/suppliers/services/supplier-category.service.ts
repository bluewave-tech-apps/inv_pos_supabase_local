/**
 * Supplier Category Management Service
 * Feature: 009-supplier-management
 * @module modules/suppliers/services/supplier-category.service
 */

import { prisma } from '@/lib/db/prisma';
import type {
  SupplierCategoryDTO,
  CreateSupplierCategoryRequest,
  UpdateSupplierCategoryRequest,
} from '../types/supplier.types';
import {
  CreateSupplierCategoryRequestSchema,
  UpdateSupplierCategoryRequestSchema,
} from '../schemas/supplier.schema';

export class SupplierCategoryService {
  /**
   * Create a new supplier category
   */
  async createCategory(request: CreateSupplierCategoryRequest): Promise<SupplierCategoryDTO> {
    const validated = CreateSupplierCategoryRequestSchema.parse(request);
    const companyId = BigInt(validated.companyId);

    const existing = await prisma.supplierCategory.findFirst({
      where: {
        companyId,
        code: validated.code,
      },
    });

    if (existing) {
      throw new Error(`Supplier category with code '${validated.code}' already exists`);
    }

    const created = await prisma.supplierCategory.create({
      data: {
        companyId,
        code: validated.code,
        name: validated.name,
        description: validated.description ?? null,
        isActive: validated.isActive ?? true,
      },
    });

    return this.mapToDTO(created);
  }

  /**
   * Update category details
   */
  async updateCategory(request: UpdateSupplierCategoryRequest): Promise<SupplierCategoryDTO> {
    const validated = UpdateSupplierCategoryRequestSchema.parse(request);
    const id = BigInt(validated.id);

    const updated = await prisma.supplierCategory.update({
      where: { id },
      data: {
        ...(validated.name !== undefined ? { name: validated.name } : {}),
        ...(validated.description !== undefined ? { description: validated.description } : {}),
        ...(validated.isActive !== undefined ? { isActive: validated.isActive } : {}),
      },
      include: {
        _count: {
          select: { suppliers: true },
        },
      },
    });

    return this.mapToDTO(updated);
  }

  /**
   * Get category by ID
   */
  async getCategoryById(id: string): Promise<SupplierCategoryDTO | null> {
    const category = await prisma.supplierCategory.findUnique({
      where: { id: BigInt(id) },
      include: {
        _count: {
          select: { suppliers: true },
        },
      },
    });

    if (!category) return null;
    return this.mapToDTO(category);
  }

  /**
   * List categories for a company
   */
  async listCategories(params: {
    companyId: string;
    search?: string;
    isActive?: boolean;
  }): Promise<SupplierCategoryDTO[]> {
    const where: any = {
      companyId: BigInt(params.companyId),
    };

    if (params.isActive !== undefined) {
      where.isActive = params.isActive;
    }

    if (params.search) {
      where.OR = [
        { code: { contains: params.search, mode: 'insensitive' } },
        { name: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const categories = await prisma.supplierCategory.findMany({
      where,
      include: {
        _count: {
          select: { suppliers: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return categories.map((c) => this.mapToDTO(c));
  }

  private mapToDTO(entity: any): SupplierCategoryDTO {
    return {
      id: entity.id.toString(),
      companyId: entity.companyId.toString(),
      code: entity.code,
      name: entity.name,
      description: entity.description ?? null,
      isActive: entity.isActive,
      suppliersCount: entity._count?.suppliers ?? 0,
      createdAt: entity.createdAt.toISOString(),
      updatedAt: entity.updatedAt.toISOString(),
    };
  }
}

