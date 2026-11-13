/**
 * Supplier Master Service
 * Feature: 009-supplier-management
 * Core vendor master data operations, lifecycle state transitions, and directory queries.
 * @module modules/suppliers/services/supplier.service
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import type {
  SupplierStatus,
  SupplierDetailDTO,
  SupplierListItemDTO,
  SupplierStatusHistoryDTO,
  CreateSupplierRequest,
  UpdateSupplierRequest,
  TransitionSupplierStatusRequest,
  SupplierFilter,
} from '../types/supplier.types';
import {
  CreateSupplierRequestSchema,
  UpdateSupplierRequestSchema,
  TransitionSupplierStatusRequestSchema,
  SupplierFilterSchema,
} from '../schemas/supplier.schema';
import { SupplierAuditService } from './supplier-audit.service';

export class SupplierService {
  private auditService = new SupplierAuditService();

  /**
   * Allowed state machine transitions
   */
  private static readonly VALID_TRANSITIONS: Record<SupplierStatus, SupplierStatus[]> = {
    DRAFT: ['PENDING_APPROVAL'],
    PENDING_APPROVAL: ['ACTIVE', 'DRAFT'],
    ACTIVE: ['INACTIVE', 'SUSPENDED', 'BLOCKED'],
    INACTIVE: ['PENDING_APPROVAL'],
    SUSPENDED: ['ACTIVE', 'BLOCKED'],
    BLOCKED: ['ACTIVE'],
  };

  /**
   * Register a new supplier in DRAFT status
   */
  async createSupplier(
    request: CreateSupplierRequest,
    employeeId?: string | null
  ): Promise<SupplierDetailDTO> {
    const validated = CreateSupplierRequestSchema.parse(request);
    const companyId = BigInt(validated.companyId);

    // 1. Verify code uniqueness
    const existingCode = await prisma.supplier.findFirst({
      where: { code: validated.code },
    });
    if (existingCode) {
      throw new Error(`Supplier with code '${validated.code}' already exists`);
    }

    // 2. Verify tax number uniqueness within company if provided
    if (validated.taxNumber && validated.taxNumber.trim() !== '') {
      const existingTax = await prisma.supplier.findFirst({
        where: {
          companyId,
          taxNumber: validated.taxNumber.trim(),
        },
      });
      if (existingTax) {
        throw new Error(`Tax number '${validated.taxNumber}' already registered for another supplier`);
      }
    }

    // 3. Category validation
    const categoryId = validated.categoryId ? BigInt(validated.categoryId) : null;
    if (categoryId) {
      const cat = await prisma.supplierCategory.findUnique({
        where: { id: categoryId },
      });
      if (!cat) {
        throw new Error('Assigned category does not exist');
      }
    }

    const creditLimitDecimal = new Decimal(validated.creditLimit || '0.0000');
    let currencyId = validated.currencyId ? parseInt(validated.currencyId, 10) : null;
    if (!currencyId) {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { defaultCurrencyId: true },
      });
      if (company?.defaultCurrencyId) {
        currencyId = company.defaultCurrencyId;
      }
    }

    const created = await prisma.supplier.create({
      data: {
        companyId,
        code: validated.code,
        name: validated.name,
        legalName: validated.legalName ?? null,
        supplierType: validated.supplierType ?? 'COMPANY',
        categoryId,
        taxNumber: validated.taxNumber ?? null,
        commercialRegister: validated.commercialRegister ?? null,
        currencyId,
        paymentMode: validated.paymentMode ?? 'CREDIT',
        paymentTerms: validated.paymentTerms ?? null,
        creditLimit: creditLimitDecimal,
        creditPeriodDays: validated.creditPeriodDays ?? 30,
        status: 'DRAFT',
        complianceStatus: 'PENDING',
        website: validated.website || null,
        email: validated.email || null,
        phone: validated.phone || null,
        isActive: true,
        notes: validated.notes ?? null,
      },
      include: {
        category: true,
        currency: true,
        contacts: { where: { isPrimary: true } },
        _count: {
          select: {
            contacts: true,
            addresses: true,
            bankAccounts: true,
            supplierProducts: true,
            documents: true,
            purchaseOrders: true,
          },
        },
      },
    });

    return this.mapToDetailDTO(created);
  }

  /**
   * Update supplier master data
   */
  async updateSupplier(
    request: UpdateSupplierRequest,
    _employeeId?: string | null
  ): Promise<SupplierDetailDTO> {
    const validated = UpdateSupplierRequestSchema.parse(request);
    const id = BigInt(validated.id);

    const existing = await prisma.supplier.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new Error('Supplier not found');
    }

    // Check taxNumber uniqueness if changing
    if (validated.taxNumber && validated.taxNumber.trim() !== '') {
      const taxConflict = await prisma.supplier.findFirst({
        where: {
          companyId: existing.companyId,
          taxNumber: validated.taxNumber.trim(),
          id: { not: id },
        },
      });
      if (taxConflict) {
        throw new Error(`Tax number '${validated.taxNumber}' already registered for another supplier`);
      }
    }

    const data: any = {};
    if (validated.name !== undefined) data.name = validated.name;
    if (validated.legalName !== undefined) data.legalName = validated.legalName;
    if (validated.supplierType !== undefined) data.supplierType = validated.supplierType;
    if (validated.categoryId !== undefined) {
      data.categoryId = validated.categoryId ? BigInt(validated.categoryId) : null;
    }
    if (validated.taxNumber !== undefined) data.taxNumber = validated.taxNumber;
    if (validated.commercialRegister !== undefined) data.commercialRegister = validated.commercialRegister;
    if (validated.currencyId !== undefined) {
      data.currencyId = validated.currencyId ? parseInt(validated.currencyId, 10) : null;
    }
    if (validated.paymentMode !== undefined) data.paymentMode = validated.paymentMode;
    if (validated.paymentTerms !== undefined) data.paymentTerms = validated.paymentTerms;
    if (validated.creditLimit !== undefined) data.creditLimit = new Decimal(validated.creditLimit);
    if (validated.creditPeriodDays !== undefined) data.creditPeriodDays = validated.creditPeriodDays;
    if (validated.website !== undefined) data.website = validated.website || null;
    if (validated.email !== undefined) data.email = validated.email || null;
    if (validated.phone !== undefined) data.phone = validated.phone || null;
    if (validated.notes !== undefined) data.notes = validated.notes;
    if (validated.isActive !== undefined) data.isActive = validated.isActive;

    const updated = await prisma.supplier.update({
      where: { id },
      data,
      include: {
        category: true,
        currency: true,
        contacts: { where: { isPrimary: true } },
        _count: {
          select: {
            contacts: true,
            addresses: true,
            bankAccounts: true,
            supplierProducts: true,
            documents: true,
            purchaseOrders: true,
          },
        },
      },
    });

    return this.mapToDetailDTO(updated);
  }

  /**
   * Transition supplier lifecycle status with audit logging and state machine enforcement
   */
  async transitionStatus(
    request: TransitionSupplierStatusRequest,
    employeeId: string
  ): Promise<SupplierDetailDTO> {
    const validated = TransitionSupplierStatusRequestSchema.parse(request);
    const supplierId = BigInt(validated.supplierId);

    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
    });
    if (!supplier) {
      throw new Error('Supplier not found');
    }

    const currentStatus = supplier.status as SupplierStatus;
    const toStatus = validated.toStatus;

    if (currentStatus === toStatus) {
      throw new Error(`Supplier is already in status '${toStatus}'`);
    }

    // Verify valid transition in state machine
    const allowedTargets = SupplierService.VALID_TRANSITIONS[currentStatus] || [];
    if (!allowedTargets.includes(toStatus)) {
      throw new Error(
        `Invalid status transition from '${currentStatus}' to '${toStatus}'. Permitted transitions: ${allowedTargets.join(', ')}`
      );
    }

    // Execute state transition atomically with audit logging
    const updated = await prisma.$transaction(async (tx) => {
      // 1. Update supplier status
      const s = await tx.supplier.update({
        where: { id: supplierId },
        data: {
          status: toStatus,
          isActive: toStatus === 'ACTIVE',
        },
        include: {
          category: true,
          currency: true,
          contacts: { where: { isPrimary: true } },
          _count: {
            select: {
              contacts: true,
              addresses: true,
              bankAccounts: true,
              supplierProducts: true,
              documents: true,
              purchaseOrders: true,
            },
          },
        },
      });

      // 2. Append to immutable supplier_status_history
      await tx.supplierStatusHistory.create({
        data: {
          supplierId,
          fromStatus: currentStatus,
          toStatus,
          reason: validated.reason,
          changedByEmployeeId: BigInt(employeeId),
        },
      });

      return s;
    });

    // 3. Log to enterprise security audit log
    await this.auditService.logStatusTransition({
      supplierId: validated.supplierId,
      fromStatus: currentStatus,
      toStatus,
      reason: validated.reason,
      employeeId,
    });

    return this.mapToDetailDTO(updated);
  }

  /**
   * Get single supplier detail by ID
   */
  async getSupplierById(id: string): Promise<SupplierDetailDTO | null> {
    const supplier = await prisma.supplier.findUnique({
      where: { id: BigInt(id) },
      include: {
        category: true,
        currency: true,
        company: { include: { defaultCurrency: true } },
        contacts: { where: { isPrimary: true } },
        _count: {
          select: {
            contacts: true,
            addresses: true,
            bankAccounts: true,
            supplierProducts: true,
            documents: true,
            purchaseOrders: true,
          },
        },
      },
    });

    if (!supplier) return null;
    return this.mapToDetailDTO(supplier);
  }

  /**
   * Query suppliers catalog with filtering, sorting, and pagination
   */
  async listSuppliers(filter: SupplierFilter): Promise<{
    items: SupplierListItemDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const validated = SupplierFilterSchema.parse(filter || {});
    const where: any = {};

    if (validated.companyId) {
      where.companyId = BigInt(validated.companyId);
    }
    if (validated.status) {
      where.status = validated.status;
    }
    if (validated.categoryId) {
      where.categoryId = BigInt(validated.categoryId);
    }
    if (validated.supplierType) {
      where.supplierType = validated.supplierType;
    }
    if (validated.paymentMode) {
      where.paymentMode = validated.paymentMode;
    }
    if (validated.complianceStatus) {
      where.complianceStatus = validated.complianceStatus;
    }
    if (validated.isActive !== undefined) {
      where.isActive = validated.isActive;
    }
    if (validated.search) {
      where.OR = [
        { code: { contains: validated.search, mode: 'insensitive' } },
        { name: { contains: validated.search, mode: 'insensitive' } },
        { legalName: { contains: validated.search, mode: 'insensitive' } },
        { taxNumber: { contains: validated.search, mode: 'insensitive' } },
      ];
    }

    const page = validated.page || 1;
    const limit = validated.limit || 20;
    const skip = (page - 1) * limit;

    const [total, rows] = await Promise.all([
      prisma.supplier.count({ where }),
      prisma.supplier.findMany({
        where,
        include: {
          category: true,
          contacts: { where: { isPrimary: true } },
        },
        orderBy: { [validated.sortBy || 'name']: validated.sortOrder || 'asc' },
        skip,
        take: limit,
      }),
    ]);

    const items: SupplierListItemDTO[] = rows.map((r) => this.mapToListItemDTO(r));

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Retrieve immutable lifecycle status history
   */
  async getStatusHistory(supplierId: string): Promise<SupplierStatusHistoryDTO[]> {
    const history = await prisma.supplierStatusHistory.findMany({
      where: { supplierId: BigInt(supplierId) },
      include: {
        changedByEmployee: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return history.map((h) => ({
      id: h.id.toString(),
      supplierId: h.supplierId.toString(),
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      reason: h.reason,
      changedByEmployeeId: h.changedByEmployeeId.toString(),
      changedByEmployeeName: `${h.changedByEmployee.firstName} ${h.changedByEmployee.lastName}`,
      createdAt: h.createdAt.toISOString(),
    }));
  }

  private mapToListItemDTO(s: any): SupplierListItemDTO {
    const primaryContact = s.contacts?.[0] ?? null;

    return {
      id: s.id.toString(),
      code: s.code,
      name: s.name,
      legalName: s.legalName ?? null,
      supplierType: s.supplierType as any,
      categoryId: s.categoryId ? s.categoryId.toString() : null,
      categoryName: s.category?.name ?? null,
      taxNumber: s.taxNumber ?? null,
      commercialRegister: s.commercialRegister ?? null,
      status: s.status as any,
      complianceStatus: s.complianceStatus as any,
      paymentMode: s.paymentMode as any,
      creditLimit: new Decimal(s.creditLimit.toString()).toFixed(4),
      creditPeriodDays: s.creditPeriodDays,
      evaluationScore: s.evaluationScore ? parseFloat(s.evaluationScore.toString()) : null,
      evaluationGrade: s.evaluationGrade ?? null,
      primaryContactName: primaryContact?.name ?? null,
      primaryContactPhone: primaryContact?.phone || primaryContact?.mobile || null,
      primaryContactEmail: primaryContact?.email ?? null,
      isActive: s.isActive,
      createdAt: s.createdAt.toISOString(),
    };
  }

  private mapToDetailDTO(s: any): SupplierDetailDTO {
    const base = this.mapToListItemDTO(s);

    return {
      ...base,
      companyId: s.companyId.toString(),
      currencyId: s.currencyId ? s.currencyId.toString() : s.company?.defaultCurrencyId ? s.company.defaultCurrencyId.toString() : null,
      currencyCode: s.currency?.code ?? s.company?.defaultCurrency?.code ?? null,
      paymentTerms: s.paymentTerms ?? null,
      website: s.website ?? null,
      email: s.email ?? null,
      phone: s.phone ?? null,
      rating: s.rating ?? 5,
      creditRating: s.creditRating ?? null,
      notes: s.notes ?? null,
      contactsCount: s._count?.contacts ?? 0,
      addressesCount: s._count?.addresses ?? 0,
      bankAccountsCount: s._count?.bankAccounts ?? 0,
      productsCount: s._count?.supplierProducts ?? 0,
      documentsCount: s._count?.documents ?? 0,
      activePriceAgreementsCount: 0,
      pendingApprovalsCount: 0,
    };
  }
}

