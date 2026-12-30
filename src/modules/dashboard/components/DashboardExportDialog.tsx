import { Download, Loader2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardExport } from '../hooks/useDashboardApi'
import {
  type DashboardExportDataset,
  EXPORT_DATASET_REGISTRY,
} from '../schemas/dashboard-export.schema'
import { useDashboardFilterStore } from '../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../types/dashboard.types'

export function DashboardExportDialog({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
  const { isRtl } = useLanguage()
  const {
    exportDialogOpen,
    setExportDialogOpen,
    branchId,
    warehouseId,
    dateFrom,
    dateTo,
    search,
    status,
  } = useDashboardFilterStore()
  const exportMutation = useDashboardExport()

  const authorizedDatasets = useMemo(() => {
    return (
      Object.entries(EXPORT_DATASET_REGISTRY) as Array<
        [DashboardExportDataset, (typeof EXPORT_DATASET_REGISTRY)[DashboardExportDataset]]
      >
    ).filter(([, spec]) => spec.requiredPermissions.every((p) => authMeta.permissions[p]))
  }, [authMeta])

  const [dataset, setDataset] = useState<DashboardExportDataset | ''>('')
  const [format, setFormat] = useState<'csv' | 'xlsx'>('csv')

  useEffect(() => {
    if (!dataset && authorizedDatasets.length > 0) {
      setDataset(authorizedDatasets[0][0])
    }
  }, [authorizedDatasets, dataset])

  const selectedSpec = dataset ? EXPORT_DATASET_REGISTRY[dataset] : null
  const allowedColumns = useMemo(() => {
    if (!selectedSpec) return []
    return selectedSpec.columns.filter(
      (col) => !col.requiredPermission || authMeta.permissions[col.requiredPermission],
    )
  }, [selectedSpec, authMeta])

  const handleDownload = async () => {
    if (!dataset) return
    try {
      await exportMutation.mutateAsync({
        dataset,
        format,
        filters: {
          ...(branchId ? { branch_id: branchId } : {}),
          ...(warehouseId ? { warehouse_id: warehouseId } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
          ...(search ? { search } : {}),
          ...(status ? { status } : {}),
        },
        columns: allowedColumns.map((c) => c.key),
      })
      toast.success(
        isRtl ? 'تم تصدير البيانات بنجاح' : `Exported ${dataset} (${format.toUpperCase()})`,
      )
      setExportDialogOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (isRtl ? 'فشل تصدير البيانات' : 'Export failed'))
    }
  }

  return (
    <Dialog open={exportDialogOpen} onOpenChange={setExportDialogOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isRtl ? 'تصدير بيانات لوحة العمليات' : 'Audited Dashboard Export'}
          </DialogTitle>
          <DialogDescription>
            {isRtl
              ? 'يتم تصفية الصفوف والأعمدة تلقائياً حسب صلاحياتك ونطاقك مع تسجيل عملية التصدير في سجل التدقيق.'
              : 'Rows and sensitive columns are enforced server-side by your role permissions and logged to Security Audit.'}
          </DialogDescription>
        </DialogHeader>

        {authorizedDatasets.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {isRtl
              ? 'لا توجد مجموعات بيانات مصرح بتصديرها.'
              : 'You do not have view permission for any exportable dataset.'}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="dashboard-export-dataset" className="text-xs font-medium text-muted-foreground">
                {isRtl ? 'مجموعة البيانات' : 'Dataset'}
              </label>
              <Select
                value={dataset}
                onValueChange={(v) => setDataset(v as DashboardExportDataset)}
              >
                <SelectTrigger id="dashboard-export-dataset" className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {authorizedDatasets.map(([key, spec]) => (
                    <SelectItem key={key} value={key}>
                      {spec.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dashboard-export-format" className="text-xs font-medium text-muted-foreground">
                {isRtl ? 'الصيغة' : 'Format'}
              </label>
              <Select value={format} onValueChange={(v) => setFormat(v as 'csv' | 'xlsx')}>
                <SelectTrigger id="dashboard-export-format" className="text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="csv">
                    {isRtl ? 'CSV (متوافق مع UTF-8)' : 'CSV (UTF-8 BOM, Formula Safe)'}
                  </SelectItem>
                  <SelectItem value="xlsx">
                    {isRtl ? 'ملف Excel (.xlsx)' : 'Excel Workbook (.xlsx)'}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                {isRtl ? 'الأعمدة المصرح بها' : 'Authorized Columns'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {allowedColumns.map((col) => (
                  <AirtableBadge key={col.key} variant="slate">
                    {col.header}
                  </AirtableBadge>
                ))}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setExportDialogOpen(false)}
          >
            {isRtl ? 'إلغاء' : 'Cancel'}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!dataset || exportMutation.isPending}
            onClick={handleDownload}
            className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary-hover"
          >
            {exportMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {isRtl ? 'تنزيل' : 'Generate & Download'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
