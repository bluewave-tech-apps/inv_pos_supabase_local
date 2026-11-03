import { prisma } from '@/lib/db/prisma'
import {
  UpsertCompanyInput,
  CreateBranchInput,
  CreateDepartmentInput,
  AssignCompanyActivityInput,
  CreateCompanyWithActivitiesInput,
} from '../schemas/organization.schema'
import { BranchTreeNode, DepartmentTreeNode } from '../types/organization.types'

export class OrganizationService {
  /**
   * Create enterprise company with business activity associations
   */
  static async createCompanyWithActivities(input: CreateCompanyWithActivitiesInput) {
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

    const existingCompany = await prisma.company.findUnique({
      where: { code: input.code },
    })
    if (existingCompany) {
      throw new Error(`Company code "${input.code}" is already in use`)
    }

    const activities = await prisma.businessActivity.findMany({
      where: {
        id: { in: input.activityIds },
        isActive: true,
      },
    })
    if (activities.length !== input.activityIds.length) {
      throw new Error('One or more selected business activities are invalid or inactive')
    }

    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          code: input.code,
          legalName: input.legalName,
          commercialName: input.commercialName || null,
          taxNumber: input.taxNumber || null,
          registrationNumber: input.registrationNumber || null,
          countryId: input.countryId,
          defaultCurrencyId: input.defaultCurrencyId,
          email: input.email || null,
          phone: input.phone || null,
          website: input.website || null,
          isActive: input.isActive ?? true,
        },
      })

      await tx.companyBusinessActivity.createMany({
        data: input.activityIds.map((actId) => ({
          companyId: company.id,
          businessActivityId: actId,
          isPrimary: actId === input.primaryActivityId,
        })),
      })

      return tx.company.findUniqueOrThrow({
        where: { id: company.id },
        include: {
          country: true,
          defaultCurrency: true,
          companyBusinessActivities: {
            include: { businessActivity: true },
            orderBy: { isPrimary: 'desc' },
          },
          _count: { select: { branches: true } },
        },
      })
    })

    return {
      id: result.id.toString(),
      code: result.code,
      legalName: result.legalName,
      commercialName: result.commercialName,
      taxNumber: result.taxNumber,
      registrationNumber: result.registrationNumber,
      countryId: result.countryId,
      country: result.country,
      defaultCurrencyId: result.defaultCurrencyId,
      defaultCurrency: result.defaultCurrency,
      email: result.email,
      phone: result.phone,
      website: result.website,
      isActive: result.isActive,
      branchesCount: result._count.branches,
      businessActivities: result.companyBusinessActivities.map((ca) => ({
        companyId: ca.companyId.toString(),
        businessActivityId: ca.businessActivityId,
        isPrimary: ca.isPrimary,
        createdAt: ca.createdAt.toISOString(),
        businessActivity: {
          id: ca.businessActivity.id,
          code: ca.businessActivity.code,
          name: ca.businessActivity.name,
          description: ca.businessActivity.description,
          isActive: ca.businessActivity.isActive,
        },
      })),
      createdAt: result.createdAt.toISOString(),
      updatedAt: result.updatedAt.toISOString(),
    }
  }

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

  /**
   * List Branch Types
   */
  static async listBranchTypes(isActive?: boolean) {
    return prisma.branchType.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  /**
   * Create Branch Type
   */
  static async createBranchType(input: { code: string; name: string; isActive?: boolean }) {
    return prisma.branchType.create({
      data: {
        code: input.code,
        name: input.name,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Branches
   */
  static async listBranches(companyId?: string | bigint) {
    const branches = await prisma.branch.findMany({
      where: companyId ? { companyId: BigInt(companyId) } : undefined,
      include: {
        branchType: true,
        parentBranch: true,
      },
      orderBy: { name: 'asc' },
    })
    return branches.map((b) => ({
      id: b.id.toString(),
      companyId: b.companyId.toString(),
      branchCode: b.branchCode,
      name: b.name,
      branchTypeId: b.branchTypeId,
      branchTypeName: b.branchType?.name ?? 'Branch',
      parentBranchId: b.parentBranchId?.toString() ?? null,
      parentBranchName: b.parentBranch?.name ?? null,
      email: b.email,
      phone: b.phone,
      isActive: b.isActive,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    }))
  }

  /**
   * List Departments
   */
  static async listDepartments(branchId?: string | bigint) {
    const depts = await prisma.department.findMany({
      where: branchId ? { branchId: BigInt(branchId) } : undefined,
      include: {
        branch: true,
        parentDepartment: true,
      },
      orderBy: { name: 'asc' },
    })
    return depts.map((d) => ({
      id: d.id.toString(),
      branchId: d.branchId.toString(),
      branchName: d.branch?.name ?? 'Branch',
      parentDepartmentId: d.parentDepartmentId?.toString() ?? null,
      parentDepartmentName: d.parentDepartment?.name ?? null,
      code: d.code,
      name: d.name,
      isActive: d.isActive,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    }))
  }

  /**
   * List Business Activities
   */
  static async listBusinessActivities(isActive?: boolean) {
    return prisma.businessActivity.findMany({
      where: isActive !== undefined ? { isActive } : undefined,
      orderBy: { name: 'asc' },
    })
  }

  /**
   * Create Business Activity
   */
  static async createBusinessActivity(input: {
    code: string
    name: string
    description?: string | null
    isActive?: boolean
  }) {
    return prisma.businessActivity.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description,
        isActive: input.isActive ?? true,
      },
    })
  }

  /**
   * List Company Business Activities
   */
  static async listCompanyActivities(companyId: string | bigint) {
    const activities = await prisma.companyBusinessActivity.findMany({
      where: { companyId: BigInt(companyId) },
      include: { businessActivity: true },
    })
    return activities.map((ca) => ({
      companyId: ca.companyId.toString(),
      businessActivityId: ca.businessActivityId,
      code: ca.businessActivity.code,
      name: ca.businessActivity.name,
      isPrimary: ca.isPrimary,
    }))
  }

  /**
   * List all companies with business activities, country, currency, and branch counts
   */
  static async listCompanies() {
    const companies = await prisma.company.findMany({
      orderBy: { legalName: 'asc' },
      include: {
        country: true,
        defaultCurrency: true,
        companyBusinessActivities: {
          include: { businessActivity: true },
          orderBy: { isPrimary: 'desc' },
        },
        _count: { select: { branches: true } },
      },
    })

    return companies.map((c) => ({
      id: c.id.toString(),
      code: c.code,
      legalName: c.legalName,
      commercialName: c.commercialName,
      taxNumber: c.taxNumber,
      registrationNumber: c.registrationNumber,
      countryId: c.countryId,
      country: c.country,
      defaultCurrencyId: c.defaultCurrencyId,
      defaultCurrency: c.defaultCurrency,
      email: c.email,
      phone: c.phone,
      website: c.website,
      isActive: c.isActive,
      branchesCount: c._count.branches,
      businessActivities: c.companyBusinessActivities.map((ca) => ({
        companyId: ca.companyId.toString(),
        businessActivityId: ca.businessActivityId,
        isPrimary: ca.isPrimary,
        createdAt: ca.createdAt.toISOString(),
        businessActivity: {
          id: ca.businessActivity.id,
          code: ca.businessActivity.code,
          name: ca.businessActivity.name,
          description: ca.businessActivity.description,
          isActive: ca.businessActivity.isActive,
        },
      })),
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }))
  }

  /**
   * List employees/users related to a company via primary branch
   */
  static async getCompanyRelatedUsers(params: {
    companyId: string | bigint
    search?: string
    status?: string
    branchId?: string
    departmentId?: string
    limit?: number
    offset?: number
  }) {
    const compId = BigInt(params.companyId)
    const limit = params.limit ?? 10
    const offset = params.offset ?? 0

    const where: any = {
      primaryBranch: {
        companyId: compId,
      },
    }

    if (params.status && params.status !== 'ALL') {
      where.status = params.status
    }

    if (params.branchId && params.branchId !== 'ALL') {
      where.primaryBranchId = BigInt(params.branchId)
    }

    if (params.departmentId && params.departmentId !== 'ALL') {
      where.departmentId = BigInt(params.departmentId)
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim()
      where.OR = [
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { employeeNumber: { contains: q, mode: 'insensitive' } },
        { jobTitle: { contains: q, mode: 'insensitive' } },
      ]
    }

    const [total, rows] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: { createdAt: 'desc' },
        include: {
          department: { select: { id: true, code: true, name: true } },
          primaryBranch: { select: { id: true, branchCode: true, name: true } },
          roleAssignments: {
            where: { status: 'ACTIVE' },
            include: {
              role: { select: { id: true, key: true, name: true } },
            },
          },
        },
      }),
    ])

    const users = rows.map((emp) => ({
      id: emp.id.toString(),
      authUserId: emp.authUserId,
      employeeNumber: emp.employeeNumber,
      firstName: emp.firstName,
      lastName: emp.lastName,
      fullName: `${emp.firstName} ${emp.lastName}`.trim(),
      email: emp.email,
      phone: emp.phone,
      jobTitle: emp.jobTitle,
      departmentId: emp.departmentId ? emp.departmentId.toString() : null,
      departmentName: emp.department?.name ?? null,
      departmentCode: emp.department?.code ?? null,
      primaryBranchId: emp.primaryBranchId.toString(),
      primaryBranchName: emp.primaryBranch?.name ?? 'Branch',
      primaryBranchCode: emp.primaryBranch?.branchCode ?? '',
      status: emp.status,
      isPasswordChanged: emp.isPasswordChanged,
      isAuthLinked: !!emp.authUserId,
      roles: emp.roleAssignments.map((ra) => ({
        id: ra.role.id,
        key: ra.role.key,
        name: ra.role.name,
      })),
      invitedAt: emp.invitedAt ? emp.invitedAt.toISOString() : null,
      joinedAt: emp.joinedAt ? emp.joinedAt.toISOString() : null,
      createdAt: emp.createdAt.toISOString(),
      updatedAt: emp.updatedAt.toISOString(),
    }))

    return {
      users,
      total,
      limit,
      offset,
      page: Math.floor(offset / limit) + 1,
      totalPages: Math.ceil(total / limit) || 1,
    }
  }
}

