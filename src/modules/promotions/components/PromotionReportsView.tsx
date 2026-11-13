import React from 'react'
import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import type { PromotionReportType } from '../services/promotion-reports.service'

const REPORT_TYPES: Array<{ value: PromotionReportType; label: string }> = [
  { value: 'PROMOTION_PERFORMANCE', label: '1. Promotion Performance' },
  { value: 'DISCOUNT_BY_BRANCH', label: '2. Discount by Branch' },
  { value: 'DISCOUNT_BY_CHANNEL', label: '3. Discount by Channel' },
  { value: 'COUPON_REDEMPTION', label: '4. Coupon Redemption' },
  { value: 'PRODUCT_PROMOTION_PERFORMANCE', label: '5. Product Promotion Performance' },
  { value: 'GIFT_MOVEMENT', label: '6. Gift Movement' },
  { value: 'EMPLOYEE_DISCOUNT', label: '7. Employee Manual Discount' },
  { value: 'PROMOTION_ROI', label: '8. Promotion ROI' },
  { value: 'EXPIRING_PROMOTIONS', label: '9. Expiring Promotions' },
  { value: 'UNUSED_COUPONS', label: '10. Unused Coupons' },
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
          <label className="text-xs font-medium">Report:</label>
          <select
            value={reportType}
            onChange={(e) => onReportTypeChange(e.target.value as PromotionReportType)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt.value} value={rt.value}>
                {rt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <PermissionGate permission="promotions.reports.export">
            <Button variant="outline" size="sm" onClick={handleCsvDownload}>
              <Download className="w-4 h-4 mr-1.5" /> Export CSV
            </Button>
          </PermissionGate>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4 mr-1.5" /> Print
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            {REPORT_TYPES.find((r) => r.value === reportType)?.label}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-6">Loading report data...</p>
          ) : !report || report.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6">No matching records for this report.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-muted/40">
                    {report.columns.map((col) => (
                      <th key={col} className="text-left p-2 font-semibold">
                        {col}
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

