import React, { useState, useEffect } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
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
  getActiveCompanyServerFn,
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
  const { t } = useTranslation()
  const [data, setData] = useState<BusinessActivityRecord[]>([])
  const [companyActivities, setCompanyActivities] = useState<any[]>([])
  const [companyId, setCompanyId] = useState<string | null>(null)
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
      const company = await getActiveCompanyServerFn().catch(() => null)
      const cId = company?.id ? String(company.id) : null
      setCompanyId(cId)

      const [activities, compActs] = await Promise.all([
        listBusinessActivitiesServerFn({}),
        cId ? listCompanyActivitiesServerFn({ data: cId }).catch(() => []) : Promise.resolve([]),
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
      setFormError(err?.message || t('lookups.pages.businessActivities.errCreate'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleMakePrimary = async (activityId: number) => {
    if (!companyId) return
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
      alert(err?.message || t('lookups.pages.businessActivities.errSetPrimary'))
    }
  }

  const isActivityPrimary = (id: number) => {
    return companyActivities.some((ca) => ca.businessActivityId === id && ca.isPrimary)
  }

  const columns: ColumnDef<BusinessActivityRecord>[] = [
    {
      header: t('lookups.pages.businessActivities.colCode'),
      accessorKey: 'code',
      sortable: true,
      className: 'font-mono font-semibold',
    },
    {
      header: t('lookups.pages.businessActivities.colName'),
      accessorKey: 'name',
      sortable: true,
    },
    {
      header: t('lookups.pages.businessActivities.descLabel'),
      accessorKey: 'description',
      cell: (item) => item.description || <span className="text-muted-foreground">—</span>,
    },
    {
      header: t('lookups.pages.businessActivities.colEnterprise'),
      cell: (item) => {
        const isPrimary = isActivityPrimary(item.id)
        return isPrimary ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
            <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
            {t('lookups.pages.businessActivities.primaryActivity')}
          </span>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleMakePrimary(item.id)}
            className="h-6 text-[10px] text-muted-foreground hover:text-primary-text hover:bg-amber-50 dark:hover:bg-amber-950/20"
          >
            {t('lookups.pages.businessActivities.setAsPrimary')}
          </Button>
        )
      },
    },
    {
      header: t('lookups.pages.businessActivities.colStatus'),
      accessorKey: 'isActive',
      sortable: true,
    },
  ]

  return (
    <div className="space-y-6">
      <LookupPageHeader
        title={t('lookups.pages.businessActivities.title')}
        description={t('lookups.pages.businessActivities.description')}
        breadcrumbs={[
          { label: t('lookups.breadcrumbs.lookups'), href: '/lookups' },
          { label: t('lookups.breadcrumbs.organization') },
          { label: t('lookups.pages.businessActivities.title') },
        ]}
        actionLabel={t('lookups.pages.businessActivities.actionLabel')}
        onAction={handleOpenCreate}
      />

      <LookupDataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        searchPlaceholder={t('lookups.pages.businessActivities.searchPlaceholder')}
        searchFields={['code', 'name']}
        onCreateNew={handleOpenCreate}
        createButtonLabel={t('lookups.pages.businessActivities.createButton')}
      />

      <LookupFormDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        title={t('lookups.pages.businessActivities.dialogTitle')}
        description={t('lookups.pages.businessActivities.dialogDesc')}
        onSubmit={handleSubmit}
        isSubmitting={isSubmitting}
        submitLabel={t('lookups.pages.businessActivities.submitLabel')}
      >
        {formError && (
          <div className="p-2.5 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
            {formError}
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.businessActivities.codeLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.businessActivities.placeholderCode')}
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              required
              className="font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.businessActivities.nameLabel')} <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.businessActivities.placeholderName')}
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
              className="text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              {t('lookups.pages.businessActivities.descLabel')}
            </label>
            <Input
              type="text"
              placeholder={t('lookups.pages.businessActivities.placeholderDesc')}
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
              className="rounded border-slate-300 text-amber-500 focus:ring-ring"
            />
            <label htmlFor="act-active" className="text-xs text-muted-foreground">
              {t('lookups.pages.businessActivities.activeLabel')}
            </label>
          </div>
        </div>
      </LookupFormDialog>
    </div>
  )
}
