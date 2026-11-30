import { ShieldAlert, Inbox } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { useLanguage } from '@/lib/i18n/useLanguage'

export function DashboardDeniedCard({
  permission,
  titleEn = 'Access Restricted',
  titleAr = 'صلاحية غير متوفرة',
}: {
  permission?: string
  titleEn?: string
  titleAr?: string
}) {
  const { isRtl } = useLanguage()
  return (
    <Card className="border-amber-500/30 bg-amber-500/5">
      <CardContent className="flex flex-col items-center justify-center gap-2 py-10 text-center">
        <ShieldAlert className="h-8 w-8 text-amber-400" />
        <h3 className="text-sm font-semibold text-foreground">
          {isRtl ? titleAr : titleEn}
        </h3>
        <p className="max-w-md text-xs text-muted-foreground">
          {isRtl
            ? 'لا تملك الصلاحية المطلوبة لعرض هذا القسم.'
            : 'Your active role does not grant permission to view this dashboard section.'}
          {permission ? ` (${permission})` : ''}
        </p>
      </CardContent>
    </Card>
  )
}

export function DashboardEmptyState({
  labelEn = 'No operational records match the current filters.',
  labelAr = 'لا توجد سجلات مطابقة لمعايير التصفية الحالية.',
}: {
  labelEn?: string
  labelAr?: string
}) {
  const { isRtl } = useLanguage()
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#222d42] py-10 text-center text-muted-foreground">
      <Inbox className="h-7 w-7 opacity-60" />
      <p className="text-xs">{isRtl ? labelAr : labelEn}</p>
    </div>
  )
}
