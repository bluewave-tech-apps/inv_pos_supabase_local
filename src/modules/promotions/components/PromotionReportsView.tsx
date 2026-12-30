import React from 'react'
import { Download, Printer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type { PromotionReportType } from '../services/promotion-reports.service'

const REPORT_TYPE_VALUES: PromotionReportType[] = [
  'PROMOTION_PERFORMANCE',
  'DISCOUNT_BY_BRANCH',
  'DISCOUNT_BY_CHANNEL',
  'COUPON_REDEMPTION',
  'PRODUCT_PROMOTION_PERFORMANCE',
  'GIFT_MOVEMENT',
  'EMPLOYEE_DISCOUNT',
  'PROMOTION_ROI',
  'EXPIRING_PROMOTIONS',
  'UNUSED_COUPONS',
]

interface PromotionReportsViewProps {
  reportType: PromotionReportType
  onReportTypeChange: (rt: PromotionReportType) => void
  report: { columns: string[]; rows: Array<Record<string, any>> } | null
  loading?: boolean
}

export function PromotionReportsView({
  reportType,
  onReportTypeChange,
  report,
  loading,
}: PromotionReportsViewProps) {
  const { t } = useTranslation('promotions')

  const handleCsvDownload = () => {
    window.open(
      `/api/promotion-reports/?reportType=${encodeURIComponent(reportType)}&format=csv`,
      '_blank'
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium">{t('reports.reportLabel')}</label>
          <select
            value={reportType}
            onChange={(e) => onReportTypeChange(e.target.value as PromotionReportType)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
          >
            {REPORT_TYPE_VALUES.map((rt) => (
              <option key={rt} value={rt}>
                {t(`reports.types.${rt}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <PermissionGate permission="promotions.reports.export">
            <Button variant="outline" size="sm" onClick={handleCsvDownload}>
              <Download className="w-4 h-4 me-1.5" /> {t('reports.exportCsv')}
            </Button>
          </PermissionGate>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4 me-1.5" /> {t('reports.print')}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            {t(`reports.types.${reportType}`)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-6">{t('reports.loading')}</p>
          ) : !report || report.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6">{t('reports.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-muted/40">
                    {report.columns.map((col) => (
                      <th key={col} className="text-start p-2 font-semibold">
                        {t(`reports.columns.${col}`, { defaultValue: col })}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="border-b hover:bg-muted/20">
                      {report.columns.map((col) => (
                        <td key={col} className="p-2 font-mono">
                          {String(row[col] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

