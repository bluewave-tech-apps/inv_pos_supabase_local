import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Layers, ArrowLeft, Package } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CategoryTreeManager } from '@/modules/products/components/CategoryTreeManager'

export const Route = createFileRoute('/products/categories')({
  component: CategoriesPage,
})

function CategoriesPage() {
  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap border-b pb-4">
        <div className="flex items-center gap-3">
          <Link to="/products">
            <Button variant="ghost" size="sm" className="h-9 w-9 p-0">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              Hierarchical Product Categories
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Organize catalog items into multi-level classification taxonomy with loop prevention
            </p>
          </div>
        </div>

        <Link to="/products">
          <Button variant="outline" size="sm" className="gap-2">
            <Package className="h-4 w-4" />
            Back to Catalog
          </Button>
        </Link>
      </div>

      <CategoryTreeManager />
    </div>
  )
}

