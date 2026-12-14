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
  SupplierListSummaryDTO,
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
import { parseBigIntId } from '../utils/supplier-auth.server';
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
    request: Omit<CreateSupplierRequest, 'companyId'> & { companyId?: string },
    _employeeId?: string | null
  ): Promise<SupplierDetailDTO> {
    const validated = CreateSupplierRequestSchema.parse(request);
    if (!validated.companyId) {
      throw new Error('Company context is required');
    }
    const companyId = parseBigIntId(validated.companyId, 'companyId');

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

    // 3. Category validation (scoped by companyId)
    const categoryId = validated.categoryId ? parseBigIntId(validated.categoryId, 'categoryId') : null;
    if (categoryId) {
      const cat = await prisma.supplierCategory.findFirst({
        where: { id: categoryId, companyId },
      });
      if (!cat) {
        throw new Error('Assigned category does not exist in your company');
      }
    }

    const creditLimitDecimal = new Decimal(validated.creditLimit || '0.0000');
    let currencyId = validated.currencyId
      ? Number(parseBigIntId(validated.currencyId, 'currencyId'))
      : null;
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
    const id = parseBigIntId(validated.id, 'supplierId');
    const scopedCompanyId = validated.companyId
      ? parseBigIntId(validated.companyId, 'companyId')
      : undefined;

    const existing = await prisma.supplier.findFirst({
      where: {
        id,
        ...(scopedCompanyId ? { companyId: scopedCompanyId } : {}),
      },
    });
    if (!existing) {
      throw new Error('Supplier not found in your company');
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

    const data: Record<string, unknown> = {};
    if (validated.name !== undefined) data.name = validated.name;
    if (validated.legalName !== undefined) data.legalName = validated.legalName;
    if (validated.supplierType !== undefined) data.supplierType = validated.supplierType;
    if (validated.categoryId !== undefined) {
      if (validated.categoryId) {
        const catId = parseBigIntId(validated.categoryId, 'categoryId');
        const cat = await prisma.supplierCategory.findFirst({
          where: { id: catId, companyId: existing.companyId },
        });
        if (!cat) {
          throw new Error('Assigned category does not exist in your company');
        }
        data.categoryId = catId;
      } else {
        data.categoryId = null;
      }
    }
    if (validated.taxNumber !== undefined) data.taxNumber = validated.taxNumber;
    if (validated.commercialRegister !== undefined) data.commercialRegister = validated.commercialRegister;
    if (validated.currencyId !== undefined) {
      data.currencyId = validated.currencyId
        ? Number(parseBigIntId(validated.currencyId, 'currencyId'))
        : null;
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
    employeeId: string,
    companyId?: string
  ): Promise<SupplierDetailDTO> {
    const validated = TransitionSupplierStatusRequestSchema.parse(request);
    const supplierId = parseBigIntId(validated.supplierId, 'supplierId');
    const actorEmpId = parseBigIntId(employeeId, 'employeeId');
    const scopedCompanyId = companyId ? parseBigIntId(companyId, 'companyId') : undefined;

    const supplier = await prisma.supplier.findFirst({
      where: {
        id: supplierId,
        ...(scopedCompanyId ? { companyId: scopedCompanyId } : {}),
      },
    });
    if (!supplier) {
      throw new Error('Supplier not found in your company');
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

    // Execute state transition atomically with status history logging
    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.supplier.update({
        where: { id: supplierId },
        data: {
          status: toStatus,
          isActive: toStatus === 'ACTIVE',
        },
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

      await tx.supplierStatusHistory.create({
        data: {
          supplierId,
          fromStatus: currentStatus,
          toStatus,
          reason: validated.reason,
          changedByEmployeeId: actorEmpId,
        },
      });

      return s;
    });

    // Log security event only (status history already recorded atomically inside transaction)
    await this.auditService.logStatusTransition({
      supplierId: validated.supplierId,
      fromStatus: currentStatus,
      toStatus,
      reason: validated.reason,
      employeeId,
      recordHistory: false,
    });

    const stats = await this.loadDetailStats(supplierId, updated.status);
    return this.mapToDetailDTO(updated, stats);
  }

  /**
   * Get single supplier detail by ID (scoped to company when provided)
   */
  async getSupplierById(id: string, companyId?: string): Promise<SupplierDetailDTO | null> {
    const supplierId = parseBigIntId(id, 'supplierId');
    const scopedCompanyId = companyId ? parseBigIntId(companyId, 'companyId') : undefined;

    const supplier = await prisma.supplier.findFirst({
      where: {
        id: supplierId,
        ...(scopedCompanyId ? { companyId: scopedCompanyId } : {}),
      },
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
    const stats = await this.loadDetailStats(supplier.id, supplier.status);
    return this.mapToDetailDTO(supplier, stats);
  }

  /**
   * Query suppliers catalog with filtering, sorting, and pagination + tenant KPI summary
   */
  async listSuppliers(filter: SupplierFilter): Promise<{
    items: SupplierListItemDTO[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    summary: SupplierListSummaryDTO;
  }> {
    const validated = SupplierFilterSchema.parse(filter || {});
    const where: Record<string, unknown> = {};
    const tenantWhere: Record<string, unknown> = {};

    if (validated.companyId) {
      const cid = parseBigIntId(validated.companyId, 'companyId');
      where.companyId = cid;
      tenantWhere.companyId = cid;
    }
    if (validated.status) {
      where.status = validated.status;
    }
    if (validated.categoryId) {
      where.categoryId = parseBigIntId(validated.categoryId, 'categoryId');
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

    const [
      total,
      rows,
      tenantTotal,
      activeCount,
      pendingApprovalCount,
      suspendedOrBlockedCount,
      nonCompliantCount,
    ] = await Promise.all([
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
      prisma.supplier.count({ where: tenantWhere }),
      prisma.supplier.count({ where: { ...tenantWhere, status: 'ACTIVE' } }),
      prisma.supplier.count({ where: { ...tenantWhere, status: 'PENDING_APPROVAL' } }),
      prisma.supplier.count({
        where: { ...tenantWhere, status: { in: ['SUSPENDED', 'BLOCKED'] } },
      }),
      prisma.supplier.count({
        where: {
          ...tenantWhere,
          complianceStatus: { in: ['NON_COMPLIANT', 'EXPIRED_DOCUMENTS'] },
        },
      }),
    ]);

    const items: SupplierListItemDTO[] = rows.map((r) => this.mapToListItemDTO(r));

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      summary: {
        total: tenantTotal,
        active: activeCount,
        pendingApproval: pendingApprovalCount,
        suspendedOrBlocked: suspendedOrBlockedCount,
        nonCompliant: nonCompliantCount,
      },
    };
  }

  /**
   * Retrieve immutable lifecycle status history
   */
  async getStatusHistory(
    supplierId: string,
    companyId?: string
  ): Promise<SupplierStatusHistoryDTO[]> {
    const sid = parseBigIntId(supplierId, 'supplierId');
    const scopedCompanyId = companyId ? parseBigIntId(companyId, 'companyId') : undefined;
    const history = await prisma.supplierStatusHistory.findMany({
      where: {
        supplierId: sid,
        ...(scopedCompanyId ? { supplier: { companyId: scopedCompanyId } } : {}),
      },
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

  private async loadDetailStats(
    supplierId: bigint,
    supplierStatus: string
  ): Promise<{ activePriceAgreementsCount: number; pendingApprovalsCount: number }> {
    const [activePriceAgreementsCount, pendingBankCount, pendingPriceCount, pendingDocsCount] =
      await Promise.all([
        prisma.supplierProductPrice.count({
          where: {
            supplierProduct: { supplierId },
            status: 'APPROVED',
            isActive: true,
          },
        }),
        prisma.supplierBankAccount.count({
          where: { supplierId, verificationStatus: 'PENDING' },
        }),
        prisma.supplierProductPrice.count({
          where: {
            supplierProduct: { supplierId },
            status: { in: ['DRAFT', 'PENDING_APPROVAL'] },
          },
        }),
        prisma.supplierDocument.count({
          where: { supplierId, verificationStatus: 'PENDING' },
        }),
      ]);

    return {
      activePriceAgreementsCount,
      pendingApprovalsCount:
        (supplierStatus === 'PENDING_APPROVAL' ? 1 : 0) +
        pendingBankCount +
        pendingPriceCount +
        pendingDocsCount,
    };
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

  private mapToDetailDTO(
    s: any,
    stats?: { activePriceAgreementsCount: number; pendingApprovalsCount: number }
  ): SupplierDetailDTO {
    const base = this.mapToListItemDTO(s);

    return {
      ...base,
      companyId: s.companyId.toString(),
      currencyId: s.currencyId
        ? s.currencyId.toString()
        : s.company?.defaultCurrencyId
          ? s.company.defaultCurrencyId.toString()
          : null,
      currencyCode: s.currency?.code ?? s.company?.defaultCurrency?.code ?? null,
      paymentTerms: s.paymentTerms ?? null,
      website: s.website ?? null,
      email: s.email ?? null,
      phone: s.phone ?? null,
      rating: s.rating ?? null,
      creditRating: s.creditRating ?? null,
      notes: s.notes ?? null,
      contactsCount: s._count?.contacts ?? 0,
      addressesCount: s._count?.addresses ?? 0,
      bankAccountsCount: s._count?.bankAccounts ?? 0,
      productsCount: s._count?.supplierProducts ?? 0,
      documentsCount: s._count?.documents ?? 0,
      activePriceAgreementsCount: stats?.activePriceAgreementsCount ?? 0,
      pendingApprovalsCount: stats?.pendingApprovalsCount ?? 0,
    };
  }
}

