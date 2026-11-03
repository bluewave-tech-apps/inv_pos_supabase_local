import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ProductMasterForm } from '@/modules/products/components/ProductMasterForm'

export const Route = createFileRoute('/products/new')({
  component: NewProductPage,
})

function NewProductPage() {
  return (
    <div className="p-6">
      <ProductMasterForm isEdit={false} />
    </div>
  )
}

