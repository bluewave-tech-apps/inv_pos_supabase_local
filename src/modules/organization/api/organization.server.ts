import { createServerFn } from '@tanstack/react-start'
import { OrganizationService } from '../services/organization.service'
import {
  upsertCompanySchema,
  createBranchSchema,
  createDepartmentSchema,
  assignCompanyActivitySchema,
} from '../schemas/organization.schema'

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

