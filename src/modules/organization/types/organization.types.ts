export interface CompanyProfile {
  id: string
  code: string
  legalName: string
  commercialName?: string | null
  taxNumber?: string | null
  registrationNumber?: string | null
  countryId: number
  defaultCurrencyId: number
  email?: string | null
  phone?: string | null
  website?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface BranchManagerSummary {
  id: string
  employeeNumber: string
  firstName: string
  lastName: string
  fullName: string
  email: string
  phone?: string | null
  jobTitle?: string | null
  status: string
  isAuthActive: boolean
}

export interface EligibleBranchManagerOption {
  id: string
  employeeNumber: string
  firstName: string
  lastName: string
  fullName: string
  email: string
  phone?: string | null
  jobTitle?: string | null
  status: string
  isAuthActive: boolean
  primaryBranchId: string
  primaryBranchName?: string | null
  isAssignedElsewhere: boolean
  assignedBranchId?: string | null
  assignedBranchCode?: string | null
  assignedBranchName?: string | null
}

export interface BranchDTO {
  id: string
  companyId: string
  branchCode: string
  name: string
  branchTypeId: number
  parentBranchId?: string | null
  managerEmployeeId?: string | null
  manager?: BranchManagerSummary | null
  email?: string | null
  phone?: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface DepartmentDTO {
  id: string
  branchId: string
  parentDepartmentId?: string | null
  code: string
  name: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface BranchTreeNode extends BranchDTO {
  children: BranchTreeNode[]
}

export interface DepartmentTreeNode extends DepartmentDTO {
  children: DepartmentTreeNode[]
}

