import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { OrganizationService } from '../services/organization.service'
import {
  upsertCompanySchema,
  createCompanyWithActivitiesSchema,
  createBranchSchema,
  createDepartmentSchema,
  assignCompanyActivitySchema,
} from '../schemas/organization.schema'

export const createCompanyWithActivitiesServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createCompanyWithActivitiesSchema.parse(data))
  .handler(async ({ data }) => {
    return OrganizationService.createCompanyWithActivities(data)
  })

export const upsertCompanyServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => upsertCompanySchema.parse(data))
  .handler(async ({ data }) => {
    return OrganizationService.upsertCompany(data)
  })

export const getCompanyProfileServerFn = createServerFn({ method: 'GET' })
  .validator((codeOrId: unknown) => String(codeOrId))
  .handler(async ({ data }) => {
    return OrganizationService.getCompany(data)
  })

export const createBranchServerFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => createBranchSchema.parse(data))
  .handler(async ({ data }) => {
    return OrganizationService.createBranch(data)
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

export const listBranchesServerFn = createServerFn({ method: 'GET' })
  .validator((companyId: unknown) => (companyId ? String(companyId) : undefined))
  .handler(async ({ data }) => {
    return OrganizationService.listBranches(data)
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
    return OrganizationService.listCompanies()
  })

export const getCompanyRelatedUsersServerFn = createServerFn({ method: 'GET' })
  .validator((data: unknown) =>
    z
      .object({
        companyId: z.string(),
        search: z.string().optional(),
        status: z.string().optional(),
        branchId: z.string().optional(),
        departmentId: z.string().optional(),
        limit: z.number().optional().default(10),
        offset: z.number().optional().default(0),
      })
      .parse(data)
  )
  .handler(async ({ data }) => {
    return OrganizationService.getCompanyRelatedUsers(data)
  })

