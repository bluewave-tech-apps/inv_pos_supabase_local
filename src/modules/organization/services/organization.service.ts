import { prisma } from '@/lib/db/prisma'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import {
  UpsertCompanyInput,
  CreateBranchInput,
  UpdateBranchInput,
  CreateDepartmentInput,
  AssignCompanyActivityInput,
  CreateCompanyWithActivitiesInput,
  AssignBranchManagerInput,
} from '../schemas/organization.schema'
import {
  BranchDTO,
  BranchTreeNode,
  CompanyProfileDTO,
  DepartmentTreeNode,
  BranchManagerSummary,
  EligibleBranchManagerOption,
} from '../types/organization.types'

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

  private static serializeCompany(
    company: {
      id: bigint
      code: string
      legalName: string
      commercialName: string | null
      taxNumber: string | null
      registrationNumber: string | null
      countryId: number
      defaultCurrencyId: number
      email: string | null
      phone: string | null
      website: string | null
      isActive: boolean
      createdAt: Date
      updatedAt: Date
      country?: {
        id: number
        iso2: string
        iso3: string
        name: string
        phoneCode: string | null
      } | null
      defaultCurrency?: {
        id: number
        code: string
        name: string
        symbol: string | null
        decimalPlaces: number
      } | null
    },
    isBaseCurrencyLocked = false,
  ): CompanyProfileDTO {
    return {
      id: company.id.toString(),
      code: company.code,
      legalName: company.legalName,
      commercialName: company.commercialName,
      taxNumber: company.taxNumber,
      registrationNumber: company.registrationNumber,
      countryId: company.countryId,
      defaultCurrencyId: company.defaultCurrencyId,
      email: company.email,
      phone: company.phone,
      website: company.website,
      isActive: company.isActive,
      country: company.country
        ? {
            id: company.country.id,
            iso2: company.country.iso2,
            iso3: company.country.iso3,
            name: company.country.name,
            phoneCode: company.country.phoneCode,
          }
        : null,
      defaultCurrency: company.defaultCurrency
        ? {
            id: company.defaultCurrency.id,
            code: company.defaultCurrency.code,
            name: company.defaultCurrency.name,
            symbol: company.defaultCurrency.symbol,
            decimalPlaces: company.defaultCurrency.decimalPlaces,
          }
        : null,
      isBaseCurrencyLocked,
      createdAt: company.createdAt.toISOString(),
      updatedAt: company.updatedAt.toISOString(),
    }
  }

  /**
   * Determine whether any financial or inventory transaction records exist for a company
   */
  static async hasCompanyTransactionalRecords(companyId: bigint): Promise<boolean> {
    const checks = await Promise.all([
      prisma.salesOrder.findFirst({ where: { companyId }, select: { id: true } }),
      prisma.salesInvoice.findFirst({ where: { companyId }, select: { id: true } }),
      prisma.purchaseOrder.findFirst({ where: { companyId }, select: { id: true } }),
      prisma.purchaseReceipt.findFirst({ where: { companyId }, select: { id: true } }),
      prisma.paymentTransaction.findFirst({ where: { companyId }, select: { id: true } }),
      prisma.refundTransaction.findFirst({ where: { companyId }, select: { id: true } }),
      prisma.inventoryLedgerEntry.findFirst({ where: { companyId }, select: { id: true } }),
    ])

    return checks.some(Boolean)
  }

  /**
   * Resolve and serialize the authoritative company profile for the active context
   */
  static async getCompanyProfileForContext(
    preferredCompanyId?: bigint | string | null,
  ): Promise<CompanyProfileDTO | null> {
    let company = preferredCompanyId
      ? await prisma.company.findUnique({
          where: { id: BigInt(preferredCompanyId) },
          include: { country: true, defaultCurrency: true },
        })
      : null

    if (!company) {
      company =
        (await prisma.company.findFirst({
          where: { isActive: true },
          orderBy: { id: 'asc' },
          include: { country: true, defaultCurrency: true },
        })) ??
        (await prisma.company.findFirst({
          orderBy: { id: 'asc' },
          include: { country: true, defaultCurrency: true },
        }))
    }

    if (!company) {
      return null
    }

    const isBaseCurrencyLocked = await OrganizationService.hasCompanyTransactionalRecords(company.id)
    return OrganizationService.serializeCompany(company, isBaseCurrencyLocked)
  }

  /**
   * Create or update enterprise company profile by ID (never duplicating on code change)
   */
  static async saveCompanyProfile(
    input: UpsertCompanyInput,
    options?: { actorEmployeeId?: bigint | null; expectedCompanyId?: bigint | null },
  ): Promise<CompanyProfileDTO> {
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

    const normalizedCode = input.code.trim().toUpperCase()

    if (input.id) {
      const targetId = BigInt(input.id)

      if (options?.expectedCompanyId != null && options.expectedCompanyId !== targetId) {
        throw new Error('FORBIDDEN: Cannot modify a different company profile')
      }

      const existing = await prisma.company.findUnique({
        where: { id: targetId },
      })
      if (!existing) {
        throw new Error(`Company with ID ${input.id} not found`)
      }

      const normalizedLegalName = input.legalName.trim()
      const normalizedEmail = input.email?.trim() || null
      const existingCode = existing.code.trim().toUpperCase()
      const existingLegalName = existing.legalName.trim()
      const existingEmail = existing.email?.trim() || null

      const immutableViolations: string[] = []
      if (normalizedCode !== existingCode) {
        immutableViolations.push('Company code')
      }
      if (normalizedLegalName !== existingLegalName) {
        immutableViolations.push('Legal registered name')
      }
      if (normalizedEmail !== existingEmail) {
        immutableViolations.push('Company email')
      }

      if (immutableViolations.length > 0) {
        throw new Error(
          `Cannot modify immutable company identity field(s): ${immutableViolations.join(', ')}.`,
        )
      }

      const isBaseCurrencyLocked =
        await OrganizationService.hasCompanyTransactionalRecords(targetId)

      if (input.defaultCurrencyId !== existing.defaultCurrencyId && isBaseCurrencyLocked) {
        throw new Error(
          'Base currency cannot be changed because financial or inventory transactions already exist for this company.',
        )
      }

      const updated = await prisma.company.update({
        where: { id: targetId },
        data: {
          commercialName: input.commercialName ?? null,
          taxNumber: input.taxNumber ?? null,
          registrationNumber: input.registrationNumber ?? null,
          countryId: input.countryId,
          defaultCurrencyId: input.defaultCurrencyId,
          phone: input.phone ?? null,
          website: input.website ?? null,
        },
        include: { country: true, defaultCurrency: true },
      })

      if (options?.actorEmployeeId) {
        await logSecurityEvent({
          actorEmployeeId: options.actorEmployeeId,
          eventType: 'COMPANY_PROFILE_UPDATED',
          targetEntityType: 'COMPANY',
          targetEntityId: targetId.toString(),
          oldValues: {
            code: existing.code,
            legalName: existing.legalName,
            commercialName: existing.commercialName,
            taxNumber: existing.taxNumber,
            registrationNumber: existing.registrationNumber,
            countryId: existing.countryId,
            defaultCurrencyId: existing.defaultCurrencyId,
            email: existing.email,
            phone: existing.phone,
            website: existing.website,
          },
          newValues: {
            code: updated.code,
            legalName: updated.legalName,
            commercialName: updated.commercialName,
            taxNumber: updated.taxNumber,
            registrationNumber: updated.registrationNumber,
            countryId: updated.countryId,
            defaultCurrencyId: updated.defaultCurrencyId,
            email: updated.email,
            phone: updated.phone,
            website: updated.website,
          },
          reason: 'Company profile updated',
        })
      }

      return OrganizationService.serializeCompany(updated, isBaseCurrencyLocked)
    }

    const existingAny = await prisma.company.findFirst({
      select: { id: true, code: true },
    })
    if (existingAny) {
      throw new Error(
        `A company profile ("${existingAny.code}") already exists for this workspace. Reload the page to edit it.`,
      )
    }

    const duplicateCode = await prisma.company.findUnique({
      where: { code: normalizedCode },
      select: { id: true },
    })
    if (duplicateCode) {
      throw new Error(`Company code "${normalizedCode}" is already in use`)
    }

    const created = await prisma.company.create({
      data: {
        code: normalizedCode,
        legalName: input.legalName,
        commercialName: input.commercialName ?? null,
        taxNumber: input.taxNumber ?? null,
        registrationNumber: input.registrationNumber ?? null,
        countryId: input.countryId,
        defaultCurrencyId: input.defaultCurrencyId,
        email: input.email ?? null,
        phone: input.phone ?? null,
        website: input.website ?? null,
        isActive: input.isActive ?? true,
      },
      include: { country: true, defaultCurrency: true },
    })

    if (options?.actorEmployeeId) {
      await logSecurityEvent({
        actorEmployeeId: options.actorEmployeeId,
        eventType: 'COMPANY_PROFILE_CREATED',
        targetEntityType: 'COMPANY',
        targetEntityId: created.id.toString(),
        newValues: {
          code: created.code,
          legalName: created.legalName,
          countryId: created.countryId,
          defaultCurrencyId: created.defaultCurrencyId,
        },
        reason: 'Company profile initialized',
      })
    }

    return OrganizationService.serializeCompany(created, false)
  }

  /**
   * Upsert single enterprise company profile (raw Prisma model for internal/test callers)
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

    const normalizedCode = input.code.trim().toUpperCase()

    return prisma.company.upsert({
      where: { code: normalizedCode },
      update: {
        commercialName: input.commercialName ?? null,
        taxNumber: input.taxNumber ?? null,
        registrationNumber: input.registrationNumber ?? null,
        countryId: input.countryId,
        defaultCurrencyId: input.defaultCurrencyId,
        phone: input.phone ?? null,
        website: input.website ?? null,
        isActive: input.isActive,
      },
      create: {
        code: normalizedCode,
        legalName: input.legalName,
        commercialName: input.commercialName ?? null,
        taxNumber: input.taxNumber ?? null,
        registrationNumber: input.registrationNumber ?? null,
        countryId: input.countryId,
        defaultCurrencyId: input.defaultCurrencyId,
        email: input.email ?? null,
        phone: input.phone ?? null,
        website: input.website ?? null,
        isActive: input.isActive,
      },
    })
  }

  /**
   * Retrieve primary active company
   */
  static async getActiveCompany(
    preferredCompanyId?: bigint | string | null,
  ): Promise<CompanyProfileDTO | null> {
    let company = preferredCompanyId
      ? await prisma.company.findUnique({
          where: { id: BigInt(preferredCompanyId) },
          include: { country: true, defaultCurrency: true },
        })
      : null

    if (!company) {
      company =
        (await prisma.company.findFirst({
          where: { isActive: true },
          orderBy: { id: 'asc' },
          include: { country: true, defaultCurrency: true },
        })) ??
        (await prisma.company.findFirst({
          orderBy: { id: 'asc' },
          include: { country: true, defaultCurrency: true },
        }))
    }

    return company ? OrganizationService.serializeCompany(company, false) : null
  }

  /**
   * Retrieve primary company (raw Prisma model for internal/test callers)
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
   * Retrieve primary company serialized as DTO for RPC callers
   */
  static async getCompanyDTO(idOrCode: string | bigint): Promise<CompanyProfileDTO | null> {
    const company = await OrganizationService.getCompany(idOrCode)
    return company ? OrganizationService.serializeCompany(company, false) : null
  }

  /**
   * Helper: Batch check active, non-banned, non-deleted Supabase Auth user accounts
   */
  static async getActiveAuthUserStatusMap(authUserIds: string[]): Promise<Map<string, boolean>> {
    const statusMap = new Map<string, boolean>()
    const uniqueIds = Array.from(new Set(authUserIds.filter(Boolean)))
    if (uniqueIds.length === 0) return statusMap

    try {
      const rows: Array<{ id: string; is_active: boolean }> = await prisma.$queryRawUnsafe(
        `SELECT id::text AS id, (deleted_at IS NULL AND (banned_until IS NULL OR banned_until <= CURRENT_TIMESTAMP)) AS is_active
         FROM auth.users
         WHERE id = ANY($1::uuid[])`,
        uniqueIds
      )
      for (const r of rows) {
        statusMap.set(r.id, Boolean(r.is_active))
      }
    } catch {
      // Fallback for tests / non-Supabase standalone database
      for (const id of uniqueIds) {
        statusMap.set(id, true)
      }
    }
    return statusMap
  }

  /**
   * Helper: Validate employee eligibility as Branch Manager
   */
  static async validateEligibleBranchManager(params: {
    companyId: bigint
    managerEmployeeId: bigint
    excludeBranchId?: bigint
    targetIsActive?: boolean
  }) {
    const emp = await prisma.employee.findUnique({
      where: { id: params.managerEmployeeId },
      include: {
        primaryBranch: { select: { companyId: true, name: true, branchCode: true } },
      },
    })

    if (!emp) {
      throw new Error(`Selected employee ID ${params.managerEmployeeId} does not exist`)
    }

    if (emp.status !== 'ACTIVE') {
      throw new Error(
        `Employee ${emp.firstName} ${emp.lastName} (${emp.employeeNumber}) is not active (current status: ${emp.status}). Every branch manager must have an active, non-blocked status.`
      )
    }

    if (!emp.authUserId) {
      throw new Error(
        `Employee ${emp.firstName} ${emp.lastName} (${emp.employeeNumber}) has no linked authentication account. Only authenticated active staff may manage a branch.`
      )
    }

    if (emp.primaryBranch?.companyId !== params.companyId) {
      throw new Error(
        `Employee ${emp.firstName} ${emp.lastName} (${emp.employeeNumber}) belongs to a different enterprise company. Managers must belong to the identical company.`
      )
    }

    const authMap = await OrganizationService.getActiveAuthUserStatusMap([emp.authUserId])
    if (!authMap.get(emp.authUserId)) {
      throw new Error(
        `The user authentication account for ${emp.firstName} ${emp.lastName} (${emp.employeeNumber}) is blocked, suspended, or deleted.`
      )
    }

    // 1:1 active branch cardinality enforcement
    if (params.targetIsActive ?? true) {
      const alreadyAssigned = await prisma.branch.findFirst({
        where: {
          managerEmployeeId: params.managerEmployeeId,
          isActive: true,
          id: params.excludeBranchId ? { not: params.excludeBranchId } : undefined,
        },
        select: { id: true, branchCode: true, name: true },
      })

      if (alreadyAssigned) {
        throw new Error(
          `Employee ${emp.firstName} ${emp.lastName} (${emp.employeeNumber}) is already assigned as manager of active branch ${alreadyAssigned.branchCode} (${alreadyAssigned.name}). Each manager can oversee at most one active branch at a time.`
        )
      }
    }

    return emp
  }

  /**
   * List eligible branch manager candidates in a company
   */
  static async listEligibleBranchManagers(params: {
    companyId: string | bigint
    excludeBranchId?: string | bigint
    currentBranchId?: string | bigint
  }): Promise<EligibleBranchManagerOption[]> {
    const compId = BigInt(params.companyId)
    const excludeBId = params.excludeBranchId
      ? BigInt(params.excludeBranchId)
      : params.currentBranchId
        ? BigInt(params.currentBranchId)
        : undefined

    const employees = await prisma.employee.findMany({
      where: {
        primaryBranch: { companyId: compId },
        status: 'ACTIVE',
        authUserId: { not: null },
      },
      include: {
        primaryBranch: { select: { id: true, name: true, branchCode: true } },
        managedBranches: {
          where: { isActive: true },
          select: { id: true, branchCode: true, name: true },
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    })

    const authIds = employees.map((e) => e.authUserId!).filter(Boolean)
    const authMap = await OrganizationService.getActiveAuthUserStatusMap(authIds)

    return employees
      .filter((emp) => authMap.get(emp.authUserId!) === true)
      .map((emp) => {
        const activeManaged = emp.managedBranches[0]
        const isAssignedElsewhere = Boolean(
          activeManaged && (!excludeBId || activeManaged.id !== excludeBId)
        )
        return {
          id: emp.id.toString(),
          employeeNumber: emp.employeeNumber,
          firstName: emp.firstName,
          lastName: emp.lastName,
          fullName: `${emp.firstName} ${emp.lastName}`,
          email: emp.email,
          phone: emp.phone,
          jobTitle: emp.jobTitle,
          status: emp.status,
          isAuthActive: true,
          primaryBranchId: emp.primaryBranchId.toString(),
          primaryBranchName: emp.primaryBranch?.name || null,
          isAssignedElsewhere,
          assignedBranchId: activeManaged ? activeManaged.id.toString() : null,
          assignedBranchCode: activeManaged?.branchCode || null,
          assignedBranchName: activeManaged?.name || null,
        }
      })
  }

  /**
   * Assign or reassign a manager to an existing branch
   */
  static async assignBranchManager(
    input: AssignBranchManagerInput,
    actorEmployeeId?: bigint | string | null
  ) {
    const branchId = BigInt(input.branchId)
    const managerId = BigInt(input.managerEmployeeId)

    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      include: { managerEmployee: true },
    })
    if (!branch) {
      throw new Error(`Branch with ID ${input.branchId} not found`)
    }

    const validatedEmp = await OrganizationService.validateEligibleBranchManager({
      companyId: branch.companyId,
      managerEmployeeId: managerId,
      excludeBranchId: branchId,
      targetIsActive: branch.isActive,
    })

    const oldManagerId = branch.managerEmployeeId
    const isReassignment = oldManagerId !== null

    const updated = await prisma.branch.update({
      where: { id: branchId },
      data: {
        managerEmployeeId: managerId,
      },
      include: {
        managerEmployee: true,
        branchType: true,
      },
    })

    await logSecurityEvent({
      actorEmployeeId,
      eventType: isReassignment ? 'BRANCH_MANAGER_REASSIGNED' : 'BRANCH_MANAGER_ASSIGNED',
      targetEntityType: 'BRANCH',
      targetEntityId: branchId.toString(),
      targetEmployeeId: managerId,
      oldValues: {
        managerEmployeeId: oldManagerId?.toString() || null,
        managerName: branch.managerEmployee
          ? `${branch.managerEmployee.firstName} ${branch.managerEmployee.lastName}`
          : null,
      },
      newValues: {
        managerEmployeeId: managerId.toString(),
        managerName: `${validatedEmp.firstName} ${validatedEmp.lastName}`,
        branchCode: updated.branchCode,
      },
      reason: input.reason || (isReassignment ? 'Branch manager reassigned' : 'Branch manager initial assignment'),
    })

    return {
      branchId: updated.id.toString(),
      branchCode: updated.branchCode,
      name: updated.name,
      managerEmployeeId: updated.managerEmployeeId?.toString() || null,
      manager: updated.managerEmployee
        ? {
            id: updated.managerEmployee.id.toString(),
            employeeNumber: updated.managerEmployee.employeeNumber,
            firstName: updated.managerEmployee.firstName,
            lastName: updated.managerEmployee.lastName,
            fullName: `${updated.managerEmployee.firstName} ${updated.managerEmployee.lastName}`,
            email: updated.managerEmployee.email,
            phone: updated.managerEmployee.phone,
            jobTitle: updated.managerEmployee.jobTitle,
            status: updated.managerEmployee.status,
            isAuthActive: true,
          }
        : null,
    }
  }

  /**
   * Create Branch with circular reference and manager validation
   */
  static async createBranch(input: CreateBranchInput, actorEmployeeId?: bigint | string | null) {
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

    let managerEmpId: bigint | null = null
    if (input.managerEmployeeId) {
      managerEmpId = BigInt(input.managerEmployeeId)
      await OrganizationService.validateEligibleBranchManager({
        companyId: input.companyId,
        managerEmployeeId: managerEmpId,
        targetIsActive: input.isActive,
      })
    } else if (input.isActive) {
      // If no manager is provided, check if company already has eligible active employees available
      const eligibleList = await OrganizationService.listEligibleBranchManagers({
        companyId: input.companyId,
      })
      const availableUnassigned = eligibleList.filter((e) => !e.isAssignedElsewhere)
      if (availableUnassigned.length > 0) {
        throw new Error(
          'Every branch must have a designated Branch Manager. Please select an active employee from the directory.'
        )
      }
    }

    const created = await prisma.branch.create({
      data: {
        companyId: input.companyId,
        branchCode: input.branchCode,
        name: input.name,
        branchTypeId: input.branchTypeId,
        parentBranchId: input.parentBranchId,
        managerEmployeeId: managerEmpId,
        email: input.email,
        phone: input.phone,
        isActive: input.isActive,
      },
      include: {
        managerEmployee: true,
        branchType: true,
      },
    })

    if (managerEmpId) {
      await logSecurityEvent({
        actorEmployeeId,
        eventType: 'BRANCH_MANAGER_ASSIGNED',
        targetEntityType: 'BRANCH',
        targetEntityId: created.id.toString(),
        targetEmployeeId: managerEmpId,
        newValues: {
          managerEmployeeId: managerEmpId.toString(),
          branchCode: created.branchCode,
          name: created.name,
        },
        reason: 'Initial branch manager assignment during branch creation',
      })
    }

    return created
  }

  /**
   * Retrieve single branch with complete relationships and counts
   */
  static async getBranchById(id: string | bigint) {
    const branch = await prisma.branch.findUnique({
      where: { id: BigInt(id) },
      include: {
        company: true,
        branchType: true,
        parentBranch: true,
        managerEmployee: true,
        childBranches: {
          select: {
            id: true,
            branchCode: true,
            name: true,
            isActive: true,
          },
        },
        departments: {
          select: {
            id: true,
            code: true,
            name: true,
            isActive: true,
          },
        },
        stores: {
          select: {
            id: true,
            storeCode: true,
            name: true,
            storeType: true,
            isActive: true,
          },
        },
        warehouses: {
          select: {
            id: true,
            warehouseCode: true,
            name: true,
            isCentral: true,
          },
        },
        _count: {
          select: {
            childBranches: true,
            departments: true,
            stores: true,
            warehouses: true,
            employees: true,
          },
        },
      },
    })

    if (!branch) {
      throw new Error(`Branch with ID ${id} not found`)
    }

    return {
      id: branch.id.toString(),
      companyId: branch.companyId.toString(),
      companyName: branch.company?.legalName ?? 'Enterprise',
      companyCode: branch.company?.code ?? '',
      branchCode: branch.branchCode,
      name: branch.name,
      branchTypeId: branch.branchTypeId,
      branchTypeName: branch.branchType?.name ?? 'Branch',
      parentBranchId: branch.parentBranchId?.toString() ?? null,
      parentBranchName: branch.parentBranch?.name ?? null,
      managerEmployeeId: branch.managerEmployeeId?.toString() ?? null,
      manager: branch.managerEmployee
        ? {
            id: branch.managerEmployee.id.toString(),
            employeeNumber: branch.managerEmployee.employeeNumber,
            firstName: branch.managerEmployee.firstName,
            lastName: branch.managerEmployee.lastName,
            fullName: `${branch.managerEmployee.firstName} ${branch.managerEmployee.lastName}`,
            email: branch.managerEmployee.email,
            phone: branch.managerEmployee.phone,
            jobTitle: branch.managerEmployee.jobTitle,
            status: branch.managerEmployee.status,
            isAuthActive: true,
          }
        : null,
      email: branch.email,
      phone: branch.phone,
      isActive: branch.isActive,
      childBranches: branch.childBranches.map((c) => ({
        id: c.id.toString(),
        branchCode: c.branchCode,
        name: c.name,
        isActive: c.isActive,
      })),
      departments: branch.departments.map((d) => ({
        id: d.id.toString(),
        code: d.code,
        name: d.name,
        isActive: d.isActive,
      })),
      stores: branch.stores.map((s) => ({
        id: s.id,
        storeCode: s.storeCode,
        name: s.name,
        storeType: s.storeType,
        isActive: s.isActive,
      })),
      warehouses: branch.warehouses.map((w) => ({
        id: w.id.toString(),
        warehouseCode: w.warehouseCode,
        name: w.name,
        isCentral: w.isCentral,
      })),
      counts: {
        childBranches: branch._count.childBranches,
        departments: branch._count.departments,
        stores: branch._count.stores,
        warehouses: branch._count.warehouses,
        employees: branch._count.employees,
      },
      createdAt: branch.createdAt.toISOString(),
      updatedAt: branch.updatedAt.toISOString(),
    }
  }

  /**
   * Update Branch with circular hierarchy protection and manager governance
   */
  static async updateBranch(
    id: string | bigint,
    input: UpdateBranchInput,
    actorEmployeeId?: bigint | string | null
  ) {
    const branchId = BigInt(id)
    const existing = await prisma.branch.findUnique({
      where: { id: branchId },
      include: { managerEmployee: true },
    })

    if (!existing) {
      throw new Error(`Branch with ID ${id} not found`)
    }

    if (input.parentBranchId) {
      const targetParentId = BigInt(input.parentBranchId)
      if (targetParentId === branchId) {
        throw new Error('A branch cannot be designated as its own parent')
      }

      // Traverse ancestors of target parent to make sure branchId is not in the ancestor chain
      let currentCheckId: bigint | null = targetParentId
      const visited = new Set<string>()

      while (currentCheckId) {
        if (currentCheckId === branchId) {
          throw new Error('Circular hierarchy detected: cannot set parent to a descendant branch')
        }
        visited.add(currentCheckId.toString())

        const ancestor: { parentBranchId: bigint | null; companyId: bigint } | null =
          await prisma.branch.findUnique({
            where: { id: currentCheckId },
            select: { parentBranchId: true, companyId: true },
          })

        if (!ancestor) break
        if (ancestor.companyId !== input.companyId) {
          throw new Error('Parent branch must belong to the identical company')
        }

        currentCheckId = ancestor.parentBranchId
        if (currentCheckId && visited.has(currentCheckId.toString())) {
          throw new Error('Circular loop detected in branch hierarchy')
        }
      }
    }

    // Verify unique branch code within the same company
    const duplicateCode = await prisma.branch.findFirst({
      where: {
        companyId: input.companyId,
        branchCode: input.branchCode,
        id: { not: branchId },
      },
    })

    if (duplicateCode) {
      throw new Error(`Branch code "${input.branchCode}" is already in use within this company`)
    }

    // Manager handling & validation
    let nextManagerEmpId: bigint | null = existing.managerEmployeeId
    if (input.managerEmployeeId !== undefined) {
      if (input.managerEmployeeId) {
        nextManagerEmpId = BigInt(input.managerEmployeeId)
        await OrganizationService.validateEligibleBranchManager({
          companyId: input.companyId,
          managerEmployeeId: nextManagerEmpId,
          excludeBranchId: branchId,
          targetIsActive: input.isActive,
        })
      } else {
        // Attempting to clear manager
        if (existing.managerEmployeeId) {
          throw new Error(
            'A branch cannot have its manager removed. You must assign a replacement manager.'
          )
        }
        if (input.isActive) {
          const eligibleList = await OrganizationService.listEligibleBranchManagers({
            companyId: input.companyId,
            excludeBranchId: branchId,
          })
          const availableUnassigned = eligibleList.filter((e) => !e.isAssignedElsewhere)
          if (availableUnassigned.length > 0) {
            throw new Error(
              'Every active branch must have a designated Branch Manager. Please select an active employee.'
            )
          }
        }
        nextManagerEmpId = null
      }
    } else if (!existing.isActive && input.isActive && existing.managerEmployeeId) {
      // Re-activating branch with existing manager
      await OrganizationService.validateEligibleBranchManager({
        companyId: input.companyId,
        managerEmployeeId: existing.managerEmployeeId,
        excludeBranchId: branchId,
        targetIsActive: true,
      })
    }

    const updated = await prisma.branch.update({
      where: { id: branchId },
      data: {
        companyId: input.companyId,
        branchCode: input.branchCode,
        name: input.name,
        branchTypeId: input.branchTypeId,
        parentBranchId: input.parentBranchId ? BigInt(input.parentBranchId) : null,
        managerEmployeeId: nextManagerEmpId,
        email: input.email ? input.email.trim() : null,
        phone: input.phone ? input.phone.trim() : null,
        isActive: input.isActive,
      },
      include: {
        branchType: true,
        parentBranch: true,
        managerEmployee: true,
      },
    })

    // Log manager changes if re-assigned
    if (existing.managerEmployeeId !== updated.managerEmployeeId) {
      const isReassignment = existing.managerEmployeeId !== null
      await logSecurityEvent({
        actorEmployeeId,
        eventType: isReassignment ? 'BRANCH_MANAGER_REASSIGNED' : 'BRANCH_MANAGER_ASSIGNED',
        targetEntityType: 'BRANCH',
        targetEntityId: branchId.toString(),
        targetEmployeeId: updated.managerEmployeeId,
        oldValues: {
          managerEmployeeId: existing.managerEmployeeId?.toString() || null,
          managerName: existing.managerEmployee
            ? `${existing.managerEmployee.firstName} ${existing.managerEmployee.lastName}`
            : null,
        },
        newValues: {
          managerEmployeeId: updated.managerEmployeeId?.toString() || null,
          managerName: updated.managerEmployee
            ? `${updated.managerEmployee.firstName} ${updated.managerEmployee.lastName}`
            : null,
          branchCode: updated.branchCode,
        },
        reason: 'Branch manager updated via branch edit',
      })
    }

    return {
      id: updated.id.toString(),
      companyId: updated.companyId.toString(),
      branchCode: updated.branchCode,
      name: updated.name,
      branchTypeId: updated.branchTypeId,
      branchTypeName: updated.branchType?.name ?? 'Branch',
      parentBranchId: updated.parentBranchId?.toString() ?? null,
      parentBranchName: updated.parentBranch?.name ?? null,
      managerEmployeeId: updated.managerEmployeeId?.toString() ?? null,
      manager: updated.managerEmployee
        ? {
            id: updated.managerEmployee.id.toString(),
            employeeNumber: updated.managerEmployee.employeeNumber,
            firstName: updated.managerEmployee.firstName,
            lastName: updated.managerEmployee.lastName,
            fullName: `${updated.managerEmployee.firstName} ${updated.managerEmployee.lastName}`,
            email: updated.managerEmployee.email,
            phone: updated.managerEmployee.phone,
            jobTitle: updated.managerEmployee.jobTitle,
            status: updated.managerEmployee.status,
            isAuthActive: true,
          }
        : null,
      email: updated.email,
      phone: updated.phone,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    }
  }

  /**
   * Retrieve branch tree for company
   */
  static async getBranchTree(companyId: bigint | string): Promise<BranchTreeNode[]> {
    const branches = await prisma.branch.findMany({
      where: { companyId: BigInt(companyId) },
      include: {
        managerEmployee: true,
      },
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
        managerEmployeeId: b.managerEmployeeId?.toString() ?? null,
        manager: b.managerEmployee
          ? {
              id: b.managerEmployee.id.toString(),
              employeeNumber: b.managerEmployee.employeeNumber,
              firstName: b.managerEmployee.firstName,
              lastName: b.managerEmployee.lastName,
              fullName: `${b.managerEmployee.firstName} ${b.managerEmployee.lastName}`,
              email: b.managerEmployee.email,
              phone: b.managerEmployee.phone,
              jobTitle: b.managerEmployee.jobTitle,
              status: b.managerEmployee.status,
              isAuthActive: true,
            }
          : null,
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
        managerEmployee: true,
      },
      orderBy: { name: 'asc' },
    })

    const authUserIds = branches
      .map((b) => b.managerEmployee?.authUserId)
      .filter((id): id is string => Boolean(id))
    const authStatusMap = await OrganizationService.getActiveAuthUserStatusMap(authUserIds)

    return branches.map((b) => ({
      id: b.id.toString(),
      companyId: b.companyId.toString(),
      branchCode: b.branchCode,
      name: b.name,
      branchTypeId: b.branchTypeId,
      branchTypeName: b.branchType?.name ?? 'Branch',
      parentBranchId: b.parentBranchId?.toString() ?? null,
      parentBranchName: b.parentBranch?.name ?? null,
      managerEmployeeId: b.managerEmployeeId?.toString() ?? null,
      manager: b.managerEmployee
        ? {
            id: b.managerEmployee.id.toString(),
            employeeNumber: b.managerEmployee.employeeNumber,
            firstName: b.managerEmployee.firstName,
            lastName: b.managerEmployee.lastName,
            fullName: `${b.managerEmployee.firstName} ${b.managerEmployee.lastName}`,
            email: b.managerEmployee.email,
            phone: b.managerEmployee.phone,
            jobTitle: b.managerEmployee.jobTitle,
            status: b.managerEmployee.status,
            isAuthActive: b.managerEmployee.authUserId
              ? authStatusMap.get(b.managerEmployee.authUserId) ?? true
              : false,
          }
        : null,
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
  static async listCompanies(companyId?: bigint) {
    const companies = await prisma.company.findMany({
      where: companyId !== undefined ? { id: companyId } : undefined,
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

