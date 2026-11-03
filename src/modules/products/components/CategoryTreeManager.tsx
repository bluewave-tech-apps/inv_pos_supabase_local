import React, { useState, useEffect } from 'react'
import {
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  Plus,
  Edit2,
  Trash2,
  Package,
  Layers,
  Search,
  X,
  ChevronsDownUp,
  ChevronsUpDown,
  Building2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  useCategoryTree,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
} from '../hooks/useProductCategories'
import { listCompaniesServerFn } from '@/modules/organization/api/organization.server'
import type { ProductCategoryDto } from '../types/products.types'

interface CategoryFormData {
  id?: string
  code: string
  name: string
  nameAr?: string
  description?: string
  parentCategoryId?: string | null
  sortOrder: number
  isActive: boolean
}

const initialForm: CategoryFormData = {
  code: '',
  name: '',
  nameAr: '',
  description: '',
  parentCategoryId: null,
  sortOrder: 0,
  isActive: true,
}

export function CategoryTreeManager() {
  const [companies, setCompanies] = useState<Array<{ id: string | number; legalName: string; code: string }>>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('')

  useEffect(() => {
    let isMounted = true
    listCompaniesServerFn()
      .then((comps) => {
        if (!isMounted) return
        setCompanies(comps)
        if (comps.length > 0 && !selectedCompanyId) {
          const preferred = comps.find((c) => c.code === 'COMPANY-ENTERPRISE') || comps[0]
          setSelectedCompanyId(String(preferred.id))
        }
      })
      .catch((err) => {
        console.error('Failed to load companies for categories:', err)
      })
    return () => {
      isMounted = false
    }
  }, [])

  const { data: categoryTree = [], isLoading } = useCategoryTree(true, selectedCompanyId || undefined)
  const createMutation = useCreateCategory(selectedCompanyId || undefined)
  const updateMutation = useUpdateCategory(selectedCompanyId || undefined)
  const deleteMutation = useDeleteCategory(selectedCompanyId || undefined)

  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({})
  const [searchTerm, setSearchTerm] = useState('')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [formData, setFormData] = useState<CategoryFormData>(initialForm)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const toggleExpand = (id: string) => {
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleExpandAll = () => {
    const allExp: Record<string, boolean> = {}
    const markAll = (nodes: ProductCategoryDto[]) => {
      for (const n of nodes) {
        allExp[n.id] = true
        if (n.children) markAll(n.children)
      }
    }
    markAll(categoryTree)
    setExpandedNodes(allExp)
  }

  const handleCollapseAll = () => {
    setExpandedNodes({})
  }

  const handleOpenCreate = (parentId: string | null = null) => {
    setFormData({
      ...initialForm,
      parentCategoryId: parentId,
    })
    setErrorMessage(null)
    setIsDialogOpen(true)
  }

  const handleOpenEdit = (node: ProductCategoryDto) => {
    setFormData({
      id: node.id,
      code: node.code,
      name: node.name,
      nameAr: node.nameAr || '',
      description: node.description || '',
      parentCategoryId: node.parentCategoryId || null,
      sortOrder: node.sortOrder,
      isActive: node.isActive,
    })
    setErrorMessage(null)
    setIsDialogOpen(true)
  }

  const handleDelete = async (node: ProductCategoryDto) => {
    if (confirm(`Are you sure you want to delete category "${node.name}"?`)) {
      try {
        await deleteMutation.mutateAsync(node.id)
      } catch (err: any) {
        alert(err.message || 'Failed to delete category')
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    try {
      if (formData.id) {
        await updateMutation.mutateAsync({
          id: formData.id,
          code: formData.code,
          name: formData.name,
          nameAr: formData.nameAr || undefined,
          description: formData.description || undefined,
          parentCategoryId: formData.parentCategoryId,
          sortOrder: formData.sortOrder,
          isActive: formData.isActive,
        })
      } else {
        await createMutation.mutateAsync({
          code: formData.code,
          name: formData.name,
          nameAr: formData.nameAr || undefined,
          description: formData.description || undefined,
          parentCategoryId: formData.parentCategoryId,
          sortOrder: formData.sortOrder,
          isActive: formData.isActive,
        })
      }
      setIsDialogOpen(false)
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred while saving category')
    }
  }

  // Flatten categories list for parent selection dropdown
  const flattenCategories = (nodes: ProductCategoryDto[]): { id: string; name: string }[] => {
    let result: { id: string; name: string }[] = []
    nodes.forEach((n) => {
      result.push({ id: n.id, name: n.name })
      if (n.children && n.children.length > 0) {
        result = result.concat(flattenCategories(n.children))
      }
    })
    return result
  }

  const availableParents = flattenCategories(categoryTree).filter(
    (c) => !formData.id || c.id !== formData.id
  )

  // Recursive search matching: checks self or any descendant
  const hasMatchingDescendant = (node: ProductCategoryDto, term: string): boolean => {
    if (!term.trim()) return true
    const lower = term.toLowerCase().trim()
    const selfMatches =
      node.name.toLowerCase().includes(lower) ||
      node.code.toLowerCase().includes(lower) ||
      Boolean(node.nameAr && node.nameAr.toLowerCase().includes(lower))
    if (selfMatches) return true
    if (node.children && node.children.length > 0) {
      return node.children.some((child) => hasMatchingDescendant(child, term))
    }
    return false
  }

  const totalDivisions = categoryTree.length
  const totalSubcategories = categoryTree.reduce((acc, cat) => acc + (cat.children?.length || 0), 0)
  const totalCategories = totalDivisions + totalSubcategories

  const renderNode = (node: ProductCategoryDto, depth = 0): React.ReactNode => {
    const isSearchActive = Boolean(searchTerm.trim())
    if (isSearchActive && !hasMatchingDescendant(node, searchTerm)) {
      return null
    }

    const isExpanded = isSearchActive ? true : (expandedNodes[node.id] ?? depth < 1)
    const hasChildren = Boolean(node.children && node.children.length > 0)
    const selfMatches =
      !isSearchActive ||
      node.name.toLowerCase().includes(searchTerm.toLowerCase().trim()) ||
      node.code.toLowerCase().includes(searchTerm.toLowerCase().trim()) ||
      (node.nameAr && node.nameAr.includes(searchTerm.trim()))

    return (
      <div key={node.id} className="space-y-1">
        <div
          className={`group flex items-center justify-between p-2 rounded-lg border transition-all ${
            selfMatches
              ? 'border-border/60 hover:border-primary/40 bg-card hover:bg-accent/40'
              : 'border-border/30 bg-muted/20 opacity-70'
          }`}
          style={{ marginLeft: `${depth * 20}px` }}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleExpand(node.id)}
                className="p-1 rounded hover:bg-accent text-muted-foreground cursor-pointer"
                title={isExpanded ? 'Collapse' : 'Expand'}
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

            {hasChildren ? (
              isExpanded ? (
                <FolderOpen className="h-4 w-4 text-amber-500 shrink-0" />
              ) : (
                <Folder className="h-4 w-4 text-amber-500 shrink-0" />
              )
            ) : (
              <Layers className="h-4 w-4 text-blue-500 shrink-0" />
            )}

            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-foreground truncate">
                  {node.name}
                </span>
                {node.nameAr && (
                  <span className="text-xs text-muted-foreground font-arabic truncate">
                    ({node.nameAr})
                  </span>
                )}
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {node.code}
              </span>
            </div>

            {!node.isActive && (
              <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
                Inactive
              </span>
            )}

            {node.productCount !== undefined && node.productCount > 0 && (
              <span className="text-xs text-muted-foreground flex items-center gap-1 ml-2">
                <Package className="h-3 w-3" />
                {node.productCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleOpenCreate(node.id)}
              title="Add Subcategory"
              className="h-8 w-8 p-0"
            >
              <Plus className="h-4 w-4 text-muted-foreground hover:text-foreground" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleOpenEdit(node)}
              title="Edit Category"
              className="h-8 w-8 p-0"
            >
              <Edit2 className="h-4 w-4 text-muted-foreground hover:text-foreground" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDelete(node)}
              title="Delete Category"
              className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="border-l border-border/40 ml-4 pl-1">
            {node.children!.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Top Controls & Category Taxonomy Metrics */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 flex-1 min-w-[280px]">
          {/* Company Switcher */}
          {companies.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161d2c] px-2.5 py-1.5 text-xs shadow-xs shrink-0">
              <Building2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="text-slate-500 dark:text-slate-400 font-medium">Company:</span>
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer max-w-[220px] truncate"
              >
                {companies.map((c) => (
                  <option key={c.id} value={String(c.id)} className="dark:bg-[#161d2c]">
                    {c.legalName} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search categories (e.g. Oils, زيت, Electronics, شاشات)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-8"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
                title="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExpandAll}
            className="gap-1.5 text-xs h-9"
            title="Expand all categories"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
            Expand All
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleCollapseAll}
            className="gap-1.5 text-xs h-9"
            title="Collapse all categories"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
            Collapse All
          </Button>

          <Button onClick={() => handleOpenCreate(null)} className="gap-2 text-xs h-9">
            <Plus className="h-4 w-4" />
            New Category
          </Button>
        </div>
      </div>

      {/* KPI Taxonomy Badge */}
      <div className="flex items-center justify-between text-xs text-muted-foreground bg-muted/40 px-3.5 py-2 rounded-lg border border-border">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-primary" />
          <span>
            <strong className="text-foreground">{totalCategories}</strong> Categories Configured
          </span>
          <span className="text-muted-foreground/40">•</span>
          <span>
            <strong className="text-foreground">{totalDivisions}</strong> Primary Divisions
          </span>
          <span className="text-muted-foreground/40">•</span>
          <span>
            <strong className="text-foreground">{totalSubcategories}</strong> Leaf Subcategories
          </span>
        </div>

        {searchTerm && (
          <span className="text-xs text-primary font-medium">
            Filtering by: "{searchTerm}"
          </span>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 min-h-[300px]">
        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">Loading category taxonomy...</div>
        ) : categoryTree.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground space-y-2">
            <Layers className="h-8 w-8 mx-auto opacity-40" />
            <p>No categories defined yet for this company.</p>
            <Button variant="outline" size="sm" onClick={() => handleOpenCreate(null)}>
              Create First Category
            </Button>
          </div>
        ) : (
          categoryTree.map((node) => renderNode(node))
        )}
      </div>

      {/* Category Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {formData.id ? 'Edit Category' : 'Create Product Category'}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div className="p-3 text-sm rounded bg-destructive/10 border border-destructive/20 text-destructive font-medium">
                {errorMessage}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">Category Code *</label>
              <Input
                required
                placeholder="e.g. CAT-BEV-HOT"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Name (English) *</label>
                <Input
                  required
                  placeholder="e.g. Hot Drinks"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Name (Arabic)</label>
                <Input
                  placeholder="e.g. المشروبات الساخنة"
                  value={formData.nameAr || ''}
                  onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                  dir="rtl"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">Parent Category</label>
              <select
                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                value={formData.parentCategoryId || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    parentCategoryId: e.target.value || null,
                  })
                }
              >
                <option value="">None (Top-Level Division)</option>
                {availableParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">Description</label>
              <Input
                placeholder="Brief category description..."
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4 items-center">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Sort Order</label>
                <Input
                  type="number"
                  value={formData.sortOrder}
                  onChange={(e) =>
                    setFormData({ ...formData, sortOrder: parseInt(e.target.value, 10) || 0 })
                  }
                />
              </div>

              <div className="flex items-center gap-2 pt-5">
                <input
                  type="checkbox"
                  id="isActiveCat"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  className="rounded border-input text-primary focus:ring-primary"
                />
                <label htmlFor="isActiveCat" className="text-sm font-medium leading-none cursor-pointer">
                  Active
                </label>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {createMutation.isPending || updateMutation.isPending
                  ? 'Saving...'
                  : formData.id
                  ? 'Save Changes'
                  : 'Create Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
