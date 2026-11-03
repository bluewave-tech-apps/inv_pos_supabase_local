/**
 * Store-Warehouse Assignment Approval Inbox Route
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState, useEffect } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Clock, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { AssignmentApprovalList } from '@/modules/organization/components/AssignmentApprovalList'
import {
  getPendingApprovalsServerFn,
  reviewAssignmentServerFn,
} from '@/modules/organization/api/store-warehouses.server'
import type {
  StoreWarehouseAssignmentDTO,
  ReviewAssignmentInput,
} from '@/modules/organization/types/store-warehouse.types'

export const Route = createFileRoute('/lookups/organization/stores/approvals')({
  component: StoreApprovalsPage,
})

function StoreApprovalsPage() {
  const navigate = useNavigate()
  const [pending, setPending] = useState<StoreWarehouseAssignmentDTO[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const loadData = async () => {
    setIsLoading(true)
    try {
      const data = await getPendingApprovalsServerFn()
      setPending(data)
    } catch {
      setPending([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleReview = async (input: ReviewAssignmentInput) => {
    await reviewAssignmentServerFn({ data: input })
    await loadData()
  }

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ to: '/lookups/organization/stores' })}
          className="text-xs text-zinc-500 mb-2 -ml-2"
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
          Back to Stores Directory
        </Button>

        <LookupPageHeader
          title="Warehouse Assignment Approvals"
          description="Operational inbox for reviewing cross-branch and Central Warehouse store assignments."
          breadcrumbs={[
            { label: 'Lookups', href: '/lookups' },
            { label: 'Organization', href: '/lookups' },
            { label: 'Stores', href: '/lookups/organization/stores' },
            { label: 'Approvals' },
          ]}
        />
      </div>

      <AssignmentApprovalList
        pendingAssignments={pending}
        onReview={handleReview}
        isLoading={isLoading}
      />
    </div>
  )
}

