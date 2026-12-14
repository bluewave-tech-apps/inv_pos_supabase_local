import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { OrganizationService } from '../services/organization.service'
import {
  AuthGuardError,
  requireAuthenticatedContext,
} from '@/modules/auth/services/request-guard.server'
import { authorizeOperation } from '@/modules/rbac/services/operation-authorizer.server'
import {
  upsertCompanySchema,
  createCompanyWithActivitiesSchema,
  createBranchSchema,
  updateBranchSchema,
  assignBranchManagerSchema,
  createDepartmentSchema,
  assignCompanyActivitySchema,
} from '../schemas/organization.schema'

export const createCompanyWithActivitiesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createCompanyWithActivitiesSchema.parse(data))
  .handler(async ({ data }) => {
    return OrganizationService.createCompanyWithActivities(data)
  })

export const getCurrentCompanyProfileServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const auth = await requireAuthenticatedContext({
      requiredPermission: 'organization.company.view',
    })
    return OrganizationService.getCompanyProfileForContext(auth.companyId)
  })

export const upsertCompanyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => upsertCompanySchema.parse(data))
  .handler(async ({ data }) => {
    const auth = await requireAuthenticatedContext({
      requiredPermission: data.id ? 'organization.company.update' : 'organization.company.create',
    })
    return OrganizationService.saveCompanyProfile(data, {
      actorEmployeeId: auth.employeeId > 0n ? auth.employeeId : null,
      expectedCompanyId: data.id ? auth.companyId : undefined,
    })
  })

export const getCompanyProfileServerFn = createServerFn({ method: 'GET' })
  .validator((codeOrId: unknown) => String(codeOrId))
  .handler(async ({ data }) => {
    await requireAuthenticatedContext({
      requiredPermission: 'organization.company.view',
    })
    return OrganizationService.getCompanyDTO(data)
  })

export const getActiveCompanyServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const auth = await requireAuthenticatedContext()
    return OrganizationService.getActiveCompany(auth.companyId)
  })

export const createBranchServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createBranchSchema.parse(data))
  .handler(async ({ data }) => {
    const auth = await authorizeOperation({
      requiredPermission: 'organization.branch.create',
      throwOnDenied: true,
    })
    return OrganizationService.createBranch(data, auth.employeeId)
  })

export const getBranchByIdServerFn = createServerFn({ method: 'GET' })
  .validator((id: unknown) => String(id))
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'organization.branch.view',
      throwOnDenied: true,
    })
    return OrganizationService.getBranchById(data)
  })

export const updateBranchServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => updateBranchSchema.parse(data))
  .handler(async ({ data }) => {
    const auth = await authorizeOperation({
      requiredPermission: 'organization.branch.update',
      branchId: data.id ? data.id.toString() : undefined,
      throwOnDenied: true,
    })
    if (data.managerEmployeeId !== undefined) {
      await authorizeOperation({
        requiredPermission: 'organization.branch.assign_manager',
        branchId: data.id ? data.id.toString() : undefined,
        throwOnDenied: true,
      })
    }
    return OrganizationService.updateBranch(data.id, data, auth.employeeId)
  })

export const assignBranchManagerServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => assignBranchManagerSchema.parse(data))
  .handler(async ({ data }) => {
    const auth = await authorizeOperation({
      requiredPermission: 'organization.branch.assign_manager',
      branchId: data.branchId ? data.branchId.toString() : undefined,
      throwOnDenied: true,
    })
    return OrganizationService.assignBranchManager(data, auth.employeeId)
  })

export const listEligibleBranchManagersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string(),
        currentBranchId: z.string().optional(),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    await authorizeOperation({
      requiredPermission: 'organization.branch.view',
      throwOnDenied: true,
    })
    return OrganizationService.listEligibleBranchManagers({
      companyId: data.companyId,
      currentBranchId: data.currentBranchId,
    })
  })

export const getBranchTreeServerFn = createServerFn({ method: 'GET' })
  .validator((companyId: unknown) => String(companyId))
  .handler(async ({ data }) => {
    return OrganizationService.getBranchTree(data)
  })

export const createDepartmentServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createDepartmentSchema.parse(data))
  .handler(async ({ data }) => {
    return OrganizationService.createDepartment(data)
  })

export const getDepartmentTreeServerFn = createServerFn({ method: 'GET' })
  .validator((branchId: unknown) => String(branchId))
  .handler(async ({ data }) => {
    return OrganizationService.getDepartmentTree(data)
  })

export const assignCompanyActivityServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => assignCompanyActivitySchema.parse(data))
  .handler(async ({ data }) => {
    return OrganizationService.assignCompanyActivity(data)
  })

export const listBranchTypesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    return OrganizationService.listBranchTypes(data)
  })

export const createBranchTypeServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    return OrganizationService.createBranchType(data)
  })

const numericIdSchema = z.string().regex(/^\d+$/, 'Invalid numeric identifier')

export const listBranchesServerFn = createServerFn({ method: 'GET' })
  .validator((companyId: unknown) => {
    if (companyId === undefined || companyId === null || companyId === '') return undefined
    return numericIdSchema.parse(String(companyId))
  })
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext()
    const isSystemAdmin = ctx.tenantContext.userType === 'system_admin'
    if (!isSystemAdmin && data && BigInt(data) !== ctx.companyId) {
      throw new AuthGuardError('FORBIDDEN: Cross-tenant branch access denied.', 403, 'FORBIDDEN')
    }
    const targetCompanyId = isSystemAdmin ? data : ctx.companyId.toString()
    return OrganizationService.listBranches(targetCompanyId)
  })

export const listDepartmentsServerFn = createServerFn({ method: 'GET' })
  .validator((branchId: unknown) => (branchId ? String(branchId) : undefined))
  .handler(async ({ data }) => {
    return OrganizationService.listDepartments(data)
  })

export const listBusinessActivitiesServerFn = createServerFn({ method: 'GET' })
  .validator((isActive: unknown) => (isActive !== undefined ? Boolean(isActive) : undefined))
  .handler(async ({ data }) => {
    return OrganizationService.listBusinessActivities(data)
  })

export const createBusinessActivityServerFn = createServerFn({ method: 'POST' })
  .validator((data: any) => data)
  .handler(async ({ data }) => {
    return OrganizationService.createBusinessActivity(data)
  })

export const listCompanyActivitiesServerFn = createServerFn({ method: 'GET' })
  .validator((companyId: unknown) => String(companyId))
  .handler(async ({ data }) => {
    return OrganizationService.listCompanyActivities(data)
  })

export const listCompaniesServerFn = createServerFn({ method: 'GET' })
  .handler(async () => {
    const ctx = await requireAuthenticatedContext()
    const isSystemAdmin = ctx.tenantContext.userType === 'system_admin'
    return OrganizationService.listCompanies(isSystemAdmin ? undefined : ctx.companyId)
  })

export const getCompanyRelatedUsersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: numericIdSchema,
        search: z.string().max(120).optional(),
        status: z.string().max(40).optional(),
        branchId: z.union([z.literal('ALL'), numericIdSchema]).optional(),
        departmentId: z.union([z.literal('ALL'), numericIdSchema]).optional(),
        limit: z.coerce.number().int().min(1).max(100).optional().default(10),
        offset: z.coerce.number().int().min(0).optional().default(0),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    const ctx = await requireAuthenticatedContext({
      requiredPermission: ['organization.company.view', 'employees.staff.view', 'system.settings.view'],
    })
    const isSystemAdmin = ctx.tenantContext.userType === 'system_admin'
    if (!isSystemAdmin && BigInt(data.companyId) !== ctx.companyId) {
      throw new AuthGuardError('FORBIDDEN: Cross-tenant employee directory access denied.', 403, 'FORBIDDEN')
    }
    return OrganizationService.getCompanyRelatedUsers(data)
  })

