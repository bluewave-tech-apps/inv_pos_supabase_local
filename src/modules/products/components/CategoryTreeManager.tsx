import React, { useState } from 'react'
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
  const { data: categoryTree = [], isLoading } = useCategoryTree(true)
  const createMutation = useCreateCategory()
  const updateMutation = useUpdateCategory()
  const deleteMutation = useDeleteCategory()

  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({})
  const [searchTerm, setSearchTerm] = useState('')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [formData, setFormData] = useState<CategoryFormData>(initialForm)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const toggleExpand = (id: string) => {
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }))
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

  const renderNode = (node: ProductCategoryDto, depth = 0) => {
    const isExpanded = expandedNodes[node.id] ?? depth < 1
    const hasChildren = Boolean(node.children && node.children.length > 0)
    const matchesSearch =
      !searchTerm ||
      node.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      node.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (node.nameAr && node.nameAr.includes(searchTerm))

    return (
      <div key={node.id} className="select-none">
        <div
          className={`flex items-center justify-between py-2 px-3 my-1 rounded-lg border transition-all ${
            matchesSearch ? 'bg-card hover:bg-accent/40' : 'opacity-40'
          }`}
          style={{ paddingLeft: `${Math.max(12, depth * 24 + 12)}px` }}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleExpand(node.id)}
                className="p-1 rounded hover:bg-muted text-muted-foreground"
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
                <FolderOpen className="h-4 w-4 text-primary shrink-0" />
              ) : (
                <Folder className="h-4 w-4 text-primary shrink-0" />
              )
            ) : (
              <Layers className="h-4 w-4 text-muted-foreground shrink-0" />
            )}

            <div className="truncate">
              <span className="font-medium text-foreground text-sm mr-2">{node.name}</span>
              {node.nameAr && (
                <span className="text-xs text-muted-foreground mr-2 font-arabic">
                  ({node.nameAr})
                </span>
              )}
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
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
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search categories..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button onClick={() => handleOpenCreate(null)} className="gap-2">
          <Plus className="h-4 w-4" />
          New Category
        </Button>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 min-h-[300px]">
        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">Loading category taxonomy...</div>
        ) : categoryTree.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground space-y-2">
            <Layers className="h-8 w-8 mx-auto opacity-40" />
            <p>No categories defined yet.</p>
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
                  placeholder="e.g. Hot Beverages"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Name (Arabic)</label>
                <Input
                  dir="rtl"
                  placeholder="مشروبات ساخنة"
                  value={formData.nameAr}
                  onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">Parent Category</label>
              <select
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={formData.parentCategoryId || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    parentCategoryId: e.target.value ? e.target.value : null,
                  })
                }
              >
                <option value="">None (Top-Level Category)</option>
                {availableParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Sort Order</label>
                <Input
                  type="number"
                  value={formData.sortOrder}
                  onChange={(e) => setFormData({ ...formData, sortOrder: Number(e.target.value) })}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Active Status</label>
                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="isActiveCheck"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    className="h-4 w-4 rounded border-gray-300 text-primary"
                  />
                  <label htmlFor="isActiveCheck" className="text-sm font-medium">
                    Active in catalog
                  </label>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {formData.id ? 'Save Changes' : 'Create Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

