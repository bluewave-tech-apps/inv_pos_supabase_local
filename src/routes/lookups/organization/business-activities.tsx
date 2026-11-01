import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LookupPageHeader } from '@/components/lookups/LookupPageHeader'
import { LookupDataTable, type ColumnDef } from '@/components/lookups/LookupDataTable'
import { LookupFormDialog } from '@/components/lookups/LookupFormDialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Briefcase, Star, CheckCircle } from 'lucide-react'
import {
  listBusinessActivitiesServerFn,
  createBusinessActivityServerFn,
  listCompanyActivitiesServerFn,
  assignCompanyActivityServerFn,
  getCompanyProfileServerFn,
} from '@/modules/organization/api/organization.server'

export const Route = createFileRoute('/lookups/organization/business-activities')({
  component: BusinessActivitiesPage,
})

interface BusinessActivityRecord {
  id: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
}

function BusinessActivitiesPage() {
  const [data, setData] = useState<BusinessActivityRecord[]>([])
  const [companyActivities, setCompanyActivities] = useState<any[]>([])
  const [companyId, setCompanyId] = useState<string>('1')
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    isActive: true,
  })

  const loadData = async () => {
    setIsLoading(true)
    try {
      const company = await getCompanyProfileServerFn({ data: 'CORP-HQ-01' }).catch(() => null)
      const cId = company?.id ? String(company.id) : '1'
      setCompanyId(cId)

      const [activities, compActs] = await Promise.all([
        listBusinessActivitiesServerFn({}),
        listCompanyActivitiesServerFn({ data: cId }).catch(() => []),
      ])

      setData(activities)
      setCompanyActivities(compActs)
    } catch (err: any) {
      console.error(err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleOpenCreate = () => {
    setFormData({ code: '', name: '', description: '', isActive: true })
    setFormError(null)
    setIsDialogOpen(true)
  }

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setFormError(null)
    try {
      await createBusinessActivityServerFn({
        data: {
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          description: formData.description ? formData.description.trim() : null,
          isActive: formData.isActive,
        },
      })
      setIsDialogOpen(false)
      loadData()
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create business activity')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleMakePrimary = async (activityId: number) => {
    try {
      await assignCompanyActivityServerFn({
        data: {
          companyId,
          businessActivityId: activityId,
          isPrimary: true,
        },
      })
      loadData()
    } catch (err: any) {
      alert(err?.message || 'Failed to set primary activity')
    }
  }

  const isActivityPrimary = (id: number) => {
    return companyActivities.some((ca) => ca.businessActivityId === id && ca.isPrimary)
  }

  const columns: ColumnDef<BusinessActivityRecord>[] = [
    {
      header: 'Code',
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: 'Activity Name',
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: 'Description',
      accessorKey: 'description',
      cell: (item) => item.description || <span className="text-slate-400">—</span>,
    },
    {
      header: 'Enterprise Designation',
      cell: (item) => {
        const isPrimary = isActivityPrimary(item.id)
        return isPrimary ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
            <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
            PRIMARY ACTIVITY
          </span>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleMakePrimary(item.id)}
            className="h-6 text-[10px] text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/20"
          >
            Set as Primary
          </Button>
        )
      },
    },
    {
      header: 'Status',
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title="Business Activities"
        description="Commercial licenses and ISIC activity classifications. The enterprise designates exactly one primary activity."
        breadcrumbs={[
          { label: 'Lookups', href: '/lookups' },
          { label: 'Organization' },
          { label: 'Business Activities' },
        ]}
        actionLabel="New Business Activity"
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder="Search activities by code or name..."
        searchFields={['code', 'name']}
        onCreateNew={handleOpenCreate}
        createButtonLabel="Add Activity"
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title="Create Business Activity"
        description="Define a statutory or commercial business activity code."
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel="Create Activity"
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Activity Code <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. WHOLESALE_FOOD"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Activity Name <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Wholesale of Food, Beverages and Tobacco"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <Input
              type="text"
              placeholder="Operational description or license terms..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="text-xs"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="act-active"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <label htmlFor="act-active" className="text-xs text-slate-700 dark:text-slate-300">
              Active commercial activity
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}
