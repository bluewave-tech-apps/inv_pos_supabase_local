import { prisma } from '@/lib/db/prisma'
import {
  UpsertCompanyInput,
  CreateBranchInput,
  CreateDepartmentInput,
  AssignCompanyActivityInput,
} from '../schemas/organization.schema'
import { BranchTreeNode, DepartmentTreeNode } from '../types/organization.types'

export class OrganizationService {
  /**
   * Upsert single enterprise company profile
   */
  static async upsertCompany(input: UpsertCompanyInput) {
    const existingCurrency = await prisma.currency.findUnique({
      where: { id: input.defaultCurrencyId },
    })
    if (!existingCurrency || !existingCurrency.isActive) {
      throw new Error(`Default currency with ID ${input.defaultCurrencyId} is invalid or inactive`)
    }

    const existingCountry = await prisma.country.findUnique({
      where: { id: input.countryId },
    })
    if (!existingCountry || !existingCountry.isActive) {
      throw new Error(`Country with ID ${input.countryId} is invalid or inactive`)
    }

    return prisma.company.upsert({
      where: { code: input.code },
      update: {
        legalName: input.legalName,
        commercialName: input.commercialName,
        taxNumber: input.taxNumber,
        registrationNumber: input.registrationNumber,
        countryId: input.countryId,
        defaultCurrencyId: input.defaultCurrencyId,
        email: input.email,
        phone: input.phone,
        website: input.website,
        isActive: input.isActive,
      },
      create: {
        code: input.code,
        legalName: input.legalName,
        commercialName: input.commercialName,
        taxNumber: input.taxNumber,
        registrationNumber: input.registrationNumber,
        countryId: input.countryId,
        defaultCurrencyId: input.defaultCurrencyId,
        email: input.email,
        phone: input.phone,
        website: input.website,
        isActive: input.isActive,
      },
    })
  }

  /**
   * Retrieve primary company
   */
  static async getCompany(idOrCode: string | bigint) {
    if (typeof idOrCode === 'string' && isNaN(Number(idOrCode))) {
      return prisma.company.findUnique({
        where: { code: idOrCode },
        include: { country: true, defaultCurrency: true },
      })
    }
    return prisma.company.findUnique({
      where: { id: BigInt(idOrCode) },
      include: { country: true, defaultCurrency: true },
    })
  }

  /**
   * Create Branch with circular reference validation
   */
  static async createBranch(input: CreateBranchInput) {
    if (input.parentBranchId) {
      const parent = await prisma.branch.findUnique({
        where: { id: input.parentBranchId },
      })
      if (!parent) {
        throw new Error(`Parent branch ID ${input.parentBranchId} not found`)
      }
      if (parent.companyId !== input.companyId) {
        throw new Error('Parent branch must belong to the identical company')
      }
    }

    return prisma.branch.create({
      data: {
        companyId: input.companyId,
        branchCode: input.branchCode,
        name: input.name,
        branchTypeId: input.branchTypeId,
        parentBranchId: input.parentBranchId,
        email: input.email,
        phone: input.phone,
        isActive: input.isActive,
      },
    })
  }

  /**
   * Retrieve branch tree for company
   */
  static async getBranchTree(companyId: bigint | string): Promise<BranchTreeNode[]> {
    const branches = await prisma.branch.findMany({
      where: { companyId: BigInt(companyId) },
      orderBy: { name: 'asc' },
    })

    const branchMap = new Map<string, BranchTreeNode>()
    const rootNodes: BranchTreeNode[] = []

    for (const b of branches) {
      branchMap.set(b.id.toString(), {
        id: b.id.toString(),
        companyId: b.companyId.toString(),
        branchCode: b.branchCode,
        name: b.name,
        branchTypeId: b.branchTypeId,
        parentBranchId: b.parentBranchId?.toString() ?? null,
        email: b.email,
        phone: b.phone,
        isActive: b.isActive,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
        children: [],
      })
    }

    for (const node of branchMap.values()) {
      if (node.parentBranchId && branchMap.has(node.parentBranchId)) {
        branchMap.get(node.parentBranchId)!.children.push(node)
      } else {
        rootNodes.push(node)
      }
    }

    return rootNodes
  }

  /**
   * Create Department with hierarchy validation
   */
  static async createDepartment(input: CreateDepartmentInput) {
    if (input.parentDepartmentId) {
      const parent = await prisma.department.findUnique({
        where: { id: input.parentDepartmentId },
      })
      if (!parent) {
        throw new Error(`Parent department ID ${input.parentDepartmentId} not found`)
      }
      if (parent.branchId !== input.branchId) {
        throw new Error('Parent department must belong to the identical branch')
      }
    }

    return prisma.department.create({
      data: {
        branchId: input.branchId,
        parentDepartmentId: input.parentDepartmentId,
        code: input.code,
        name: input.name,
        isActive: input.isActive,
      },
    })
  }

  /**
   * Retrieve department tree for a branch
   */
  static async getDepartmentTree(branchId: bigint | string): Promise<DepartmentTreeNode[]> {
    const departments = await prisma.department.findMany({
      where: { branchId: BigInt(branchId) },
      orderBy: { name: 'asc' },
    })

    const deptMap = new Map<string, DepartmentTreeNode>()
    const rootNodes: DepartmentTreeNode[] = []

    for (const d of departments) {
      deptMap.set(d.id.toString(), {
        id: d.id.toString(),
        branchId: d.branchId.toString(),
        parentDepartmentId: d.parentDepartmentId?.toString() ?? null,
        code: d.code,
        name: d.name,
        isActive: d.isActive,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
        children: [],
      })
    }

    for (const node of deptMap.values()) {
      if (node.parentDepartmentId && deptMap.has(node.parentDepartmentId)) {
        deptMap.get(node.parentDepartmentId)!.children.push(node)
      } else {
        rootNodes.push(node)
      }
    }

    return rootNodes
  }

  /**
   * Assign or update company business activity with single primary activity guarantee
   */
  static async assignCompanyActivity(input: AssignCompanyActivityInput) {
    return prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.companyBusinessActivity.updateMany({
          where: { companyId: input.companyId, isPrimary: true },
          data: { isPrimary: false },
        })
      }

      return tx.companyBusinessActivity.upsert({
        where: {
          companyId_businessActivityId: {
            companyId: input.companyId,
            businessActivityId: input.businessActivityId,
          },
        },
        update: { isPrimary: input.isPrimary },
        create: {
          companyId: input.companyId,
          businessActivityId: input.businessActivityId,
          isPrimary: input.isPrimary,
        },
      })
    })
  }
}

