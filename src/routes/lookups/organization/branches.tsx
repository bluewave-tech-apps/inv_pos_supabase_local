import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { GitBranch, ListTree, Table as TableIcon, Building2 } from 'lucide-react'
import {
  listBranchesServerFn,
  listBranchTypesServerFn,
  createBranchServerFn,
  getBranchTreeServerFn,
  listCompaniesServerFn,
} from '@/modules/organization/api/organization.server'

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
  email: string | null
  phone: string | null
  isActive: boolean
  createdAt?: string
}

function BranchesPage() {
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

  // Parent branch options inside the dialog, filtered by the company selected in the dialog
  const [dialogParentBranches, setDialogParentBranches] = useState<BranchRecord[]>([])

  const [formData, setFormData] = useState({
    companyId: '',
    branchCode: '',
    name: '',
    branchTypeId: 1,
    parentBranchId: '',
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
      setData(branches)
      setTreeData(tree)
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

  const handleOpenCreate = () => {
    const targetCId = companyId || (companies.length > 0 ? companies[0].id : '1')
    setFormData({
      companyId: targetCId,
      branchCode: '',
      name: '',
      branchTypeId: branchTypes[0]?.id ?? 1,
      parentBranchId: '',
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
          email: formData.email ? formData.email.trim() : null,
          phone: formData.phone ? formData.phone.trim() : null,
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)

      // If user created a branch under a different company, switch to that company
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
      header: 'Branch Code',
      accessorKey: 'branchCode',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: 'Branch Name',
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: 'Classification',
      accessorKey: 'branchTypeName',
      sortable: true,
      cell: (item) => (
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {item.branchTypeName}
        </span>
      ),
    },
    {
      header: 'Parent Branch',
      accessorKey: 'parentBranchName',
      cell: (item) =>
        item.parentBranchName ? (
          <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400">
            <GitBranch className="h-3 w-3 text-amber-500" />
            {item.parentBranchName}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-600 italic">None (Root)</span>
        ),
    },
    {
      header: 'Phone / Email',
      cell: (item) => (
        <div className="text-[11px] space-y-0.5">
          {item.phone && <div>{item.phone}</div>}
          {item.email && <div className="text-slate-500 dark:text-slate-400">{item.email}</div>}
          {!item.phone && !item.email && <span className="text-slate-400">—</span>}
        </div>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  const renderTreeNodes = (nodes: any[], depth = 0) => {
    return (
      <div className="space-y-1">
        {nodes.map((node) => (
          <div key={node.id} className="space-y-1">
            <div
              className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] hover:bg-slate-50 dark:hover:bg-[#161d2c] transition-colors"
              style={{ marginLeft: `${depth * 24}px` }}
            >
              <div className="flex items-center gap-2.5">
                <GitBranch className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span className="font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                  {node.branchCode}
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {node.name}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                ID: {node.id}
              </span>
            </div>
            {node.children && node.children.length > 0 && renderTreeNodes(node.children, depth + 1)}
          </div>
        ))}
      </div>
    )
  }

  const activeCompanyName = companies.find((c) => c.id === companyId)?.legalName || 'Enterprise'

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title="Branches & Sites"
        description="Enterprise operating branches, retail locations, distribution facilities, and parent-child hierarchy."
        breadcrumbs={[
          { label: 'Lookups', href: '/lookups' },
          { label: 'Organization' },
          { label: 'Branches' },
        ]}
        actionLabel="New Branch"
        onAction={handleOpenCreate}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Company Switcher Dropdown */}
          <div className="flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2.5 py-1 text-xs shadow-xs">
            <Building2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span className="text-slate-500 dark:text-slate-400 font-medium">Company:</span>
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
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#20293a] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
                viewMode === 'tree'
                  ? 'bg-white dark:bg-[#20293a] text-amber-600 dark:text-amber-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ListTree className="h-3.5 w-3.5" />
              Hierarchy Tree
            </button>
          </div>
        </div>
      </LookupPageHeader>

      {viewMode === 'table' ? (
        <LookupDataTable
          columns={columns}
          data={data}
          isLoading={isLoading}
          searchPlaceholder={`Search ${activeCompanyName} branches by code or name...`}
          searchFields={['branchCode', 'name', 'branchTypeName']}
          onCreateNew={handleOpenCreate}
          createButtonLabel="Add Branch"
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0f1420] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-1.5">
            <ListTree className="h-4 w-4 text-amber-500" />
            {activeCompanyName} Branch Hierarchy
          </h3>
          {treeData.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No branch hierarchy records found for {activeCompanyName}.
            </p>
          ) : (
            renderTreeNodes(treeData)
          )}
        </div>
      )}

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title="Create Branch"
        description="Establish an operational site or facility under the enterprise company."
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Create Branch"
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
              Enterprise Company <span className="text-rose-500">*</span>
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
              The operational entity that legally owns and administers this branch facility.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Branch Code <span className="text-rose-500">*</span>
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
              Branch Name <span className="text-rose-500">*</span>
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
              Classification Type <span className="text-rose-500">*</span>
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
              Parent Branch (Optional)
            </label>
            <select
              value={formData.parentBranchId}
              onChange={(e) => setFormData({ ...formData, parentBranchId: e.target.value })}
              className="flex h-9 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-3 py-1 text-xs text-slate-900 dark:text-slate-100 shadow-xs"
            >
              <option value="">None (Top-Level HQ)</option>
              {dialogParentBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.branchCode})
                </option>
              ))}
            </select>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              Filtered to branches belonging to the chosen company.
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email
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
              Phone
            </label>
            <Input
              type="text"
              placeholder="+20 3 555 1234"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="text-xs"
            />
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
            Active operational branch
          </label>
        </div>
      </LookupFormDialog>
    </div>
  )
}
