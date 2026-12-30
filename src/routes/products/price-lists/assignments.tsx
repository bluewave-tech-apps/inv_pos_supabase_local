/**
 * Scope Assignments Route
 * Route: /products/price-lists/assignments
 * Feature: 012-price-list-engine
 */

import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { AssignmentsManager } from '@/modules/pricing/components/AssignmentsManager'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import {
  getPricingBootstrapServerFn,
  listPriceListsServerFn,
} from '@/modules/pricing/api/price-lists.api'
import {
  listAssignmentsServerFn,
  createAssignmentServerFn,
  deactivateAssignmentServerFn,
  checkAssignmentConflictServerFn,
} from '@/modules/pricing/api/assignments.api'
import type {
  PriceListAssignmentDTO,
  PriceListDTO,
  ScopeType,
} from '@/modules/pricing/types/pricing.types'

export const Route = createFileRoute('/products/price-lists/assignments')({
  component: PriceListAssignmentsRouteComponent,
})

function PriceListAssignmentsRouteComponent() {
  return (
    <ScreenGuard screenKey="products.price_lists.assignments">
      <PriceListAssignmentsContent />
    </ScreenGuard>
  )
}

function PriceListAssignmentsContent() {
  const [companyId, setCompanyId] = useState('')
  const [assignments, setAssignments] = useState<PriceListAssignmentDTO[]>([])
  const [priceLists, setPriceLists] = useState<PriceListDTO[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const loadData = async (resolvedCompanyId?: string) => {
    setIsLoading(true)
    try {
      let cid = resolvedCompanyId || companyId
      if (!cid) {
        const boot = await getPricingBootstrapServerFn()
        cid = boot.companyId
        setCompanyId(cid)
      }
      const [aList, plList] = await Promise.all([
        listAssignmentsServerFn({ data: { companyId: cid } }),
        listPriceListsServerFn({ data: { companyId: cid, status: 'ACTIVE', pageSize: 100 } }),
      ])
      setAssignments(aList)
      setPriceLists(plList.items)
    } catch (err) {
      console.error('Failed to load assignments data:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCreateAssignment = async (data: {
    priceListId: string
    scopeType: ScopeType
    targetId?: string | null
    priority: number
    validFrom: string
    validTo?: string | null
  }) => {
    await createAssignmentServerFn({
      data: {
        companyId,
        ...data,
      },
    })
    await loadData()
  }

  const handleDeactivateAssignment = async (id: string) => {
    await deactivateAssignmentServerFn({ data: { id } })
    await loadData()
  }

  const handleCheckConflict = async (data: {
    scopeType: ScopeType
    targetId?: string | null
    priority: number
    validFrom: string
    validTo?: string | null
  }) => {
    return await checkAssignmentConflictServerFn({
      data: {
        companyId,
        ...data,
      },
    })
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <AssignmentsManager
        assignments={assignments}
        priceLists={priceLists}
        isLoading={isLoading}
        companyId={companyId}
        onCreateAssignment={handleCreateAssignment}
        onDeactivateAssignment={handleDeactivateAssignment}
        onCheckConflict={handleCheckConflict}
      />
    </div>
  )
}
