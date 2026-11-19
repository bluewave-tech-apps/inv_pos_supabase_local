import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  GitBranch,
  ListTree,
  Table as TableIcon,
  Building2,
  ChevronRight,
  ChevronDown,
  Search,
  X,
  ChevronsUpDown,
  ChevronsDownUp,
  Warehouse,
  Building,
  Store,
  Phone,
  Mail,
  Eye,
  Edit2,
  UserCheck,
  UserX,
  UserCog,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react'
import {
  listBranchesServerFn,
  listBranchTypesServerFn,
  createBranchServerFn,
  getBranchTreeServerFn,
  listCompaniesServerFn,
} from '@/modules/organization/api/organization.server'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { BranchDetailsDialog } from '@/modules/organization/components/BranchDetailsDialog'
import { BranchEditDialog } from '@/modules/organization/components/BranchEditDialog'
import { BranchManagerCombobox } from '@/modules/organization/components/BranchManagerCombobox'
import { AssignBranchManagerDialog } from '@/modules/organization/components/AssignBranchManagerDialog'

export const Route = createFileRoute('/lookups/organization/branches')({
  component: BranchesPage,
})

interface BranchRecord {
  id: string
  companyId: string
  branchCode: string
  name: string
  branchTypeId: number
  branchTypeName: string
  parentBranchId: string | null
  parentBranchName: string | null
  managerEmployeeId?: string | null
  manager?: {
    id: string
    employeeNumber: string
    firstName: string
    lastName: string
    fullName: string
    email: string
    phone?: string | null
    jobTitle?: string | null
    status: string
    isAuthActive?: boolean
  } | null
  managerName?: string
  managerEmployeeNumber?: string
  email: string | null
  phone: string | null
  isActive: boolean
  createdAt?: string
}

function BranchesPage() {
  const { t } = useTranslation()
  const { hasPermission } = useAuthorization()
  const canView = hasPermission('organization.branch.view')
  const canCreate = hasPermission('organization.branch.create')
  const canUpdate = hasPermission('organization.branch.update')
  const canAssignManager = hasPermission('organization.branch.assign_manager')

  const [viewingBranchId, setViewingBranchId] = useState<string | null>(null)
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false)

  const [editingBranch, setEditingBranch] = useState<BranchRecord | null>(null)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)

  const [managingBranch, setManagingBranch] = useState<any | null>(null)
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false)

  const [companies, setCompanies] = useState<any[]>([])
  const [companyId, setCompanyId] = useState<string>('')
  const [data, setData] = useState<BranchRecord[]>([])
  const [branchTypes, setBranchTypes] = useState<any[]>([])
  const [treeData, setTreeData] = useState<any[]>([])
  const [viewMode, setViewMode] = useState<'table' | 'tree'>('table')
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Tree View State
  const [treeSearchTerm, setTreeSearchTerm] = useState('')
  const [expandedTreeNodes, setExpandedTreeNodes] = useState<Record<string, boolean>>({})

  // Parent branch options inside the dialog, filtered by the company selected in the dialog
  const [dialogParentBranches, setDialogParentBranches] = useState<BranchRecord[]>([])

  const [formData, setFormData] = useState({
    companyId: '',
    branchCode: '',
    name: '',
    branchTypeId: 1,
    parentBranchId: '',
    managerEmployeeId: '',
    email: '',
    phone: '',
    isActive: true,
  })

  // Load branches and tree for a specific company
  const loadBranchesForCompany = async (targetCompanyId: string) => {
    if (!targetCompanyId) return
    setIsLoading(true)
    try {
      const [branches, tree] = await Promise.all([
        listBranchesServerFn({ data: targetCompanyId }),
        getBranchTreeServerFn({ data: targetCompanyId }).catch(() => []),
      ])
      const mappedBranches: BranchRecord[] = (branches || []).map((b: any) => ({
        ...b,
        managerName: b.manager?.fullName || '',
        managerEmployeeNumber: b.manager?.employeeNumber || '',
      }))
      setData(mappedBranches)
      setTreeData(tree)

      // Auto-expand Level 0 and Level 1 by default
      const defaultExp: Record<string, boolean> = {}
      for (const root of tree) {
        defaultExp[root.id] = true
        if (root.children) {
          for (const ch of root.children) {
            defaultExp[ch.id] = true
          }
        }
      }
      setExpandedTreeNodes(defaultExp)
    } catch (err: any) {
      console.error('Failed to load branches:', err)
    } finally {
      setIsLoading(false)
    }
  }

  // Initial load: get companies, branch types, and set initial company
  const loadInitialData = async () => {
    setIsLoading(true)
    try {
      const [compList, types] = await Promise.all([
        listCompaniesServerFn(),
        listBranchTypesServerFn({ data: true }),
      ])

      setCompanies(compList)
      setBranchTypes(types)

      const activeCId = compList.length > 0 ? compList[0].id : '1'
      setCompanyId(activeCId)

      if (types.length > 0 && !formData.branchTypeId) {
        setFormData((prev) => ({ ...prev, branchTypeId: types[0].id }))
      }

      await loadBranchesForCompany(activeCId)
    } catch (err: any) {
      console.error('Failed to load initial organization data:', err)
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadInitialData()
  }, [])

  const handleCompanyChange = async (newCId: string) => {
    setCompanyId(newCId)
    await loadBranchesForCompany(newCId)
  }

  const handleOpenView = (branchId: string) => {
    setViewingBranchId(branchId)
    setIsViewDialogOpen(true)
  }

  const handleOpenEdit = (branch: any) => {
    setEditingBranch({
      id: branch.id?.toString(),
      companyId: branch.companyId?.toString() || companyId,
      branchCode: branch.branchCode,
      name: branch.name,
      branchTypeId: Number(branch.branchTypeId) || 1,
      branchTypeName: branch.branchTypeName || '',
      parentBranchId: branch.parentBranchId ? branch.parentBranchId.toString() : null,
      parentBranchName: branch.parentBranchName || null,
      managerEmployeeId: branch.managerEmployeeId ? branch.managerEmployeeId.toString() : null,
      manager: branch.manager || null,
      email: branch.email || null,
      phone: branch.phone || null,
      isActive: branch.isActive ?? true,
    })
    setIsEditDialogOpen(true)
  }

  const handleOpenAssign = (branch: any) => {
    setManagingBranch({
      id: branch.id?.toString(),
      companyId: branch.companyId?.toString() || companyId,
      branchCode: branch.branchCode,
      name: branch.name,
      managerEmployeeId: branch.managerEmployeeId ? branch.managerEmployeeId.toString() : null,
      manager: branch.manager || null,
    })
    setIsAssignDialogOpen(true)
  }

  const handleOpenCreate = () => {
    const targetCId = companyId || (companies.length > 0 ? companies[0].id : '1')
    setFormData({
      companyId: targetCId,
      branchCode: '',
      name: '',
      branchTypeId: branchTypes[0]?.id ?? 1,
      parentBranchId: '',
      managerEmployeeId: '',
      email: '',
      phone: '',
      isActive: true,
    })
    setDialogParentBranches(data)
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleDialogCompanyChange = async (newCId: string) => {
    setFormData((prev) => ({
      ...prev,
      companyId: newCId,
      parentBranchId: '',
      managerEmployeeId: '',
    }))

    if (newCId === companyId) {
      setDialogParentBranches(data)
    } else {
      try {
        const branches = await listBranchesServerFn({ data: newCId })
        setDialogParentBranches(branches || [])
      } catch (err) {
        setDialogParentBranches([])
      }
    }
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      if (!formData.companyId) {
        setFormError('Please select a company.')
        setIsSubmitting(false)
        return
      }

      await createBranchServerFn({
        data: {
          companyId: formData.companyId,
          branchCode: formData.branchCode.trim().toUpperCase(),
          name: formData.name.trim(),
          branchTypeId: Number(formData.branchTypeId),
          parentBranchId: formData.parentBranchId ? formData.parentBranchId : null,
          managerEmployeeId: formData.managerEmployeeId ? formData.managerEmployeeId : null,
          email: formData.email ? formData.email.trim() : null,
          phone: formData.phone ? formData.phone.trim() : null,
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)

      if (formData.companyId !== companyId) {
        setCompanyId(formData.companyId)
        await loadBranchesForCompany(formData.companyId)
      } else {
        await loadBranchesForCompany(companyId)
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create branch')
    } finally {
      setIsSubmitting(false)
    }
  }

  const columns: ColumnDef<BranchRecord>[] = [
    {
      header: t('lookups.pages.branches.colCode'),
      accessorKey: 'branchCode',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: t('lookups.pages.branches.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.branches.colType'),
      accessorKey: 'branchTypeName',
      sortable: true,
      cell: (item) => (
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {item.branchTypeName}
        </span>
      ),
    },
    {
      header: t('lookups.pages.branches.colParent'),
      accessorKey: 'parentBranchName',
      cell: (item) =>
        item.parentBranchName ? (
          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400">
            <GitBranch className="h-3 w-3 text-amber-500" />
            {item.parentBranchName}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-600 italic">{t('lookups.pages.branches.parentNone')}</span>
        ),
    },
    {
      header: t('lookups.pages.branches.colManager', 'Branch Manager'),
      accessorKey: 'managerName',
      sortable: true,
      cell: (item) => {
        if (!item.manager) {
          return (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <AlertTriangle className="h-3 w-3" />
                {t('lookups.pages.branches.unassigned', 'Unassigned')}
              </span>
              {canAssignManager && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-[10px] text-amber-600 dark:text-amber-400 hover:bg-amber-500/15"
                  onClick={() => handleOpenAssign(item)}
                >
                  {t('lookups.pages.branches.assignAction', 'Assign')}
                </Button>
              )}
            </div>
          )
        }

        const isManagerActive = item.manager.status === 'ACTIVE'
        const isAuthActive = item.manager.isAuthActive !== false

        return (
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-medium text-xs text-foreground">
              <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>{item.manager.fullName}</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                ({item.manager.employeeNumber})
              </span>
            </div>
            <div className="flex items-center gap-1">
              {!isManagerActive || !isAuthActive ? (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  <UserX className="h-2.5 w-2.5" />
                  {!isManagerActive ? item.manager.status : 'Auth Inactive'}
                </span>
              ) : (
                <span className="text-[10px] text-muted-foreground">
                  {item.manager.jobTitle || 'Manager'}
                </span>
              )}
            </div>
          </div>
        )
      },
    },
    {
      header: t('lookups.pages.branches.colPhoneEmail'),
      cell: (item) => (
        <div className="text-[11px] space-y-0.5">
          {item.phone && (
            <div className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
              <Phone className="h-3 w-3 text-slate-400" />
              <span>{item.phone}</span>
            </div>
          )}
          {item.email && (
            <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Mail className="h-3 w-3 text-slate-400" />
              <span>{item.email}</span>
            </div>
          )}
          {!item.phone && !item.email && <span className="text-slate-400">—</span>}
        </div>
      ),
    },
    {
      header: t('lookups.pages.branches.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
    {
      header: t('common.actions', 'Actions'),
      cell: (item) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400"
            title={t('lookups.pages.branches.viewDetails', 'View Branch Details')}
            onClick={() => handleOpenView(item.id)}
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {canAssignManager && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-slate-500 hover:text-amber-600 dark:hover:text-amber-400"
              title={t('lookups.pages.branches.assignOrChangeManager', 'Assign or Change Manager')}
              onClick={() => handleOpenAssign(item)}
            >
              <UserCog className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 disabled:opacity-40"
            title={canUpdate ? t('lookups.pages.branches.editBranch', 'Edit Branch') : 'Requires update permission'}
            disabled={!canUpdate}
            onClick={() => handleOpenEdit(item)}
          >
            <Edit2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
      className: 'text-right',
    },
  ]

  // KPI Metrics Calculation
  const totalBranchesCount = data.length
  const distributionHubsCount = data.filter(
    (b) => b.branchTypeName?.includes('Distribution') || b.branchCode.startsWith('HUB-')
  ).length
  const showroomsCount = data.filter((b) => b.branchTypeName?.includes('Showroom')).length
  const retailStoresCount = data.filter((b) => b.branchTypeName?.includes('Retail')).length
  const activeBranchesCount = data.filter((b) => b.isActive).length

  // Governance: Active branches with unassigned or non-active / blocked managers
  const branchesNeedingManager = data.filter(
    (b) => b.isActive && (!b.manager || b.manager.status !== 'ACTIVE' || b.manager.isAuthActive === false)
  )

  // Tree helper: Check if self or descendants match search
  const hasMatchingBranchDescendant = (node: any, term: string): boolean => {
    if (!term.trim()) return true
    const lower = term.toLowerCase().trim()
    const selfMatches =
      node.name.toLowerCase().includes(lower) ||
      node.branchCode.toLowerCase().includes(lower) ||
      Boolean(node.email && node.email.toLowerCase().includes(lower)) ||
      Boolean(node.phone && node.phone.includes(term.trim())) ||
      Boolean(node.manager?.fullName && node.manager.fullName.toLowerCase().includes(lower)) ||
      Boolean(node.manager?.employeeNumber && node.manager.employeeNumber.toLowerCase().includes(lower))
    if (selfMatches) return true
    if (node.children && node.children.length > 0) {
      return node.children.some((child: any) => hasMatchingBranchDescendant(child, term))
    }
    return false
  }

  const toggleTreeExpand = (id: string) => {
    setExpandedTreeNodes((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleExpandAllBranches = () => {
    const allExp: Record<string, boolean> = {}
    const markAll = (nodes: any[]) => {
      for (const n of nodes) {
        allExp[n.id] = true
        if (n.children) markAll(n.children)
      }
    }
    markAll(treeData)
    setExpandedTreeNodes(allExp)
  }

  const handleCollapseAllBranches = () => {
    setExpandedTreeNodes({})
  }

  const renderTreeNodes = (nodes: any[], depth = 0): React.ReactNode => {
    const isSearchActive = Boolean(treeSearchTerm.trim())

    return (
      <div className="space-y-1">
        {nodes.map((node) => {
          if (isSearchActive && !hasMatchingBranchDescendant(node, treeSearchTerm)) {
            return null
          }

          const hasChildren = Boolean(node.children && node.children.length > 0)
          const isExpanded = isSearchActive ? true : (expandedTreeNodes[node.id] ?? depth < 1)
          const lower = treeSearchTerm.toLowerCase().trim()
          const selfMatches =
            !isSearchActive ||
            node.name.toLowerCase().includes(lower) ||
            node.branchCode.toLowerCase().includes(lower) ||
            Boolean(node.email && node.email.toLowerCase().includes(lower)) ||
            Boolean(node.phone && node.phone.includes(treeSearchTerm.trim())) ||
            Boolean(node.manager?.fullName && node.manager.fullName.toLowerCase().includes(lower)) ||
            Boolean(node.manager?.employeeNumber && node.manager.employeeNumber.toLowerCase().includes(lower))

          return (
            <div key={node.id} className="space-y-1">
              <div
                className={`flex items-center justify-between p-2.5 rounded-lg border transition-all ${
                  selfMatches
                    ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-[#161d2c] shadow-xs'
                    : 'border-slate-200/50 dark:border-slate-800/50 bg-slate-50/50 dark:bg-[#10141f] opacity-75'
                }`}
                style={{ marginLeft: `${depth * 20}px` }}
              >
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleTreeExpand(node.id)}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                      title={isExpanded ? 'Collapse children' : 'Expand children'}
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                  ) : (
                    <span className="w-6" />
                  )}

                  <GitBranch className={`h-3.5 w-3.5 shrink-0 ${depth === 0 ? 'text-amber-500' : 'text-slate-400'}`} />
                  
                  <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                    {node.branchCode}
                  </span>

                  <span className={`text-xs truncate ${depth === 0 ? 'font-bold text-slate-900 dark:text-slate-100' : 'font-semibold text-slate-800 dark:text-slate-200'}`}>
                    {node.name}
                  </span>

                  {/* Branch Manager Pill */}
                  {node.manager ? (
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0 ${
                        node.manager.status === 'ACTIVE' && node.manager.isAuthActive !== false
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                      }`}
                      title={`Manager: ${node.manager.fullName} (${node.manager.employeeNumber})`}
                    >
                      <UserCheck className="h-2.5 w-2.5" />
                      <span className="truncate max-w-[130px]">{node.manager.fullName}</span>
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
                      {t('lookups.pages.branches.unassigned', 'Unassigned')}
                    </span>
                  )}

                  {hasChildren && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {node.children.length} {node.children.length === 1 ? 'branch' : 'branches'}
                    </span>
                  )}

                  {node.phone && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden md:inline ml-2">
                      📞 {node.phone}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400"
                    title={t('lookups.pages.branches.viewDetails', 'View Branch Details')}
                    onClick={() => handleOpenView(node.id)}
                  >
                    <Eye className="h-3 w-3" />
                  </Button>
                  {canAssignManager && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 text-slate-500 hover:text-amber-600 dark:hover:text-amber-400"
                      title={t('lookups.pages.branches.assignOrChangeManager', 'Assign or Change Manager')}
                      onClick={() => handleOpenAssign(node)}
                    >
                      <UserCog className="h-3 w-3" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 disabled:opacity-40"
                    title={canUpdate ? t('lookups.pages.branches.editBranch', 'Edit Branch') : 'Requires update permission'}
                    disabled={!canUpdate}
                    onClick={() => handleOpenEdit(node)}
                  >
                    <Edit2 className="h-3 w-3" />
                  </Button>
                  <span className="text-[11px] text-slate-400 font-mono hidden sm:inline ml-1">
                    ID: {node.id}
                  </span>
                </div>
              </div>

              {hasChildren && isExpanded && (
                <div className="border-l-2 border-slate-200 dark:border-slate-800 ml-3 pl-1">
                  {renderTreeNodes(node.children, depth + 1)}
                </div>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  const activeCompanyName = companies.find((c) => c.id === companyId)?.legalName || 'Enterprise'

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.branches.title')}
        description={t('lookups.pages.branches.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.organization') },
          { label: t('lookups.pages.branches.title') },
        ]}
        actionLabel={canCreate ? t('lookups.pages.branches.actionLabel') : undefined}
        onAction={canCreate ? handleOpenCreate : undefined}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Company Switcher Dropdown */}
          <div className="flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2.5 py-1 text-xs shadow-xs">
            <Building2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span className="text-slate-500 dark:text-slate-400 font-medium">{t('lookups.pages.branches.companyFilter')}</span>
            <select
              value={companyId}
              onChange={(e) => handleCompanyChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer max-w-[200px] truncate"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id} className="dark:bg-[#161d2c]">
                  {c.legalName} ({c.code})
                </option>
              ))}
            </select>
          </div>

          {/* View Mode Switcher */}
          <div className="flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-[#161d2c] text-xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#20293a] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              {t('lookups.pages.branches.viewTable')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-white dark:bg-[#20293a] text-amber-600 dark:text-amber-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ListTree className="h-3.5 w-3.5" />
              {t('lookups.pages.branches.viewTree')}
            </button>
          </div>
        </div>
      </LookupPageHeader>

      {/* Governance Attention Warning Banner */}
      {branchesNeedingManager.length > 0 && (
        <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs shadow-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <span className="font-bold">
                {t('lookups.pages.branches.managerGovernanceAlertTitle', 'Branch Manager Governance Attention Required')}:
              </span>{' '}
              <span>
                {branchesNeedingManager.length === 1
                  ? t(
                      'lookups.pages.branches.singleBranchNeedsManager',
                      '1 active branch lacks an active, designated manager.'
                    )
                  : t(
                      'lookups.pages.branches.multipleBranchesNeedManager',
                      '{{count}} active branches lack an active, designated manager.',
                      { count: branchesNeedingManager.length }
                    )}
              </span>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[11px] text-muted-foreground mr-1">
                  {t('lookups.pages.branches.branchesRequiringAction', 'Branches requiring assignment')}:
                </span>
                {branchesNeedingManager.slice(0, 6).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => (canAssignManager ? handleOpenAssign(b) : handleOpenView(b.id))}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-200 border border-amber-500/40 cursor-pointer transition-colors"
                  >
                    <span>{b.branchCode}</span>
                    <span className="font-sans font-normal opacity-80">({b.name})</span>
                  </button>
                ))}
                {branchesNeedingManager.length > 6 && (
                  <span className="text-[10px] text-muted-foreground">
                    +{branchesNeedingManager.length - 6} {t('common.more', 'more')}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KPI Metric Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('lookups.pages.branches.kpiTotal')}</span>
            <Building2 className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{totalBranchesCount}</div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">{activeBranchesCount} {t('lookups.pages.branches.kpiActive')}</div>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('lookups.pages.branches.kpiHubs')}</span>
            <Warehouse className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{distributionHubsCount}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('lookups.pages.branches.kpiHubsDesc')}</div>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('lookups.pages.branches.kpiShowrooms')}</span>
            <Building className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{showroomsCount}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('lookups.pages.branches.kpiShowroomsDesc')}</div>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('lookups.pages.branches.kpiRetail')}</span>
            <Store className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{retailStoresCount}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{t('lookups.pages.branches.kpiRetailDesc')}</div>
        </div>
      </div>

      {viewMode === 'table' ? (
        <LookupDataTable
          columns={columns}
          data={data}
          isLoading={isLoading}
          searchPlaceholder={t('lookups.pages.branches.searchPlaceholder')}
          searchFields={['branchCode', 'name', 'branchTypeName', 'managerName', 'managerEmployeeNumber']}
          onCreateNew={handleOpenCreate}
          createButtonLabel={t('lookups.pages.branches.createButton')}
          initialPageSize={25}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1420] p-4 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ListTree className="h-4 w-4 text-amber-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                {t('lookups.pages.branches.treeTitle')}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExpandAllBranches}
                className="gap-1 text-xs h-8"
              >
                <ChevronsUpDown className="h-3 w-3" />
                {t('lookups.pages.branches.expandAll')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCollapseAllBranches}
                className="gap-1 text-xs h-8"
              >
                <ChevronsDownUp className="h-3 w-3" />
                {t('lookups.pages.branches.collapseAll')}
              </Button>
            </div>
          </div>

          {/* Search inside tree view */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder={t('lookups.pages.branches.treeSearchPlaceholder')}
              value={treeSearchTerm}
              onChange={(e) => setTreeSearchTerm(e.target.value)}
              className="pl-8 pr-8 text-xs h-9 bg-white dark:bg-[#121824]"
            />
            {treeSearchTerm && (
              <button
                type="button"
                onClick={() => setTreeSearchTerm('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {treeData.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              {t('lookups.pages.branches.noBranchesFound', { company: activeCompanyName })}
            </p>
          ) : (
            renderTreeNodes(treeData)
          )}
        </div>
      )}

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.branches.dialogTitle')}
        description={t('lookups.pages.branches.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.branches.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Company Selection Dropdown */}
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.branches.fieldCompany')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.companyId}
              onChange={(e) => handleDialogCompanyChange(e.target.value)}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.legalName} ({c.code})
                </option>
              ))}
            </select>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              {t('lookups.pages.branches.fieldCompanyHelp')}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.branches.fieldCode')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. BR-ALEX-01"
              value={formData.branchCode}
              onChange={(e) => setFormData({ ...formData, branchCode: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.branches.fieldName')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Alexandria Distribution Hub"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.branches.fieldType')} <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.branchTypeId}
              onChange={(e) => setFormData({ ...formData, branchTypeId: Number(e.target.value) })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              {branchTypes.map((bt) => (
                <option key={bt.id} value={bt.id}>
                  {bt.name} ({bt.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.branches.fieldParent')}
            </label>
            <select
              value={formData.parentBranchId}
              onChange={(e) => setFormData({ ...formData, parentBranchId: e.target.value })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              <option value="">{t('lookups.pages.branches.fieldParentNone')}</option>
              {dialogParentBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.branchCode})
                </option>
              ))}
            </select>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              {t('lookups.pages.branches.fieldParentHelp')}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.branches.fieldEmail')}
            </label>
            <Input
              type="email"
              placeholder="branch@acmeglobal.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.branches.fieldPhone')}
            </label>
            <Input
              type="text"
              placeholder="+20 3 555 1234"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="text-xs"
            />
          </div>

          {/* Branch Manager Selection */}
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('lookups.pages.branches.colManager', 'Branch Manager')}
            </label>
            <BranchManagerCombobox
              companyId={formData.companyId}
              value={formData.managerEmployeeId}
              onChange={(empId) => setFormData({ ...formData, managerEmployeeId: empId })}
              placeholder={t('lookups.pages.branches.selectManagerPrompt', 'Choose active employee...')}
            />
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              {t(
                'lookups.pages.branches.managerCreateHelp',
                'Designate an active, authenticated employee to lead this branch.'
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <input
            type="checkbox"
            id="branch-active"
            checked={formData.isActive}
            onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
            className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
          />
          <label htmlFor="branch-active" className="text-xs text-slate-700 dark:text-slate-300">
            {t('lookups.pages.branches.fieldActive')}
          </label>
        </div>
      </LookupFormDialog>

      {/* View Branch Details Dialog */}
      <BranchDetailsDialog
        isOpen={isViewDialogOpen}
        onClose={() => {
          setIsViewDialogOpen(false)
          setViewingBranchId(null)
        }}
        branchId={viewingBranchId}
        onOpenEdit={(b) => handleOpenEdit(b)}
        onOpenAssignManager={(b) => handleOpenAssign(b)}
        canEdit={canUpdate}
        canAssignManager={canAssignManager}
      />

      {/* Edit Branch Dialog */}
      <BranchEditDialog
        isOpen={isEditDialogOpen}
        onClose={() => {
          setIsEditDialogOpen(false)
          setEditingBranch(null)
        }}
        branch={editingBranch}
        companies={companies}
        branchTypes={branchTypes}
        allBranches={data}
        canAssignManager={canAssignManager}
        onSuccess={async () => {
          await loadBranchesForCompany(companyId)
        }}
      />

      {/* Assign Branch Manager Dialog */}
      <AssignBranchManagerDialog
        isOpen={isAssignDialogOpen}
        onClose={() => {
          setIsAssignDialogOpen(false)
          setManagingBranch(null)
        }}
        branch={managingBranch}
        onSuccess={async () => {
          await loadBranchesForCompany(companyId)
        }}
      />
    </div>
  )
}
