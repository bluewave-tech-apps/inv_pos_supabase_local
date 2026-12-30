/**
 * Supplier Catalog Table Component
 * Feature: 009-supplier-management (US1: T018)
 * @module modules/suppliers/components/list/SupplierTable
 */

import { useNavigate } from '@tanstack/react-router'
import { ArrowUpDown, ChevronLeft, ChevronRight, Eye, Mail, Phone } from 'lucide-react'
import type React from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLocaleNumber } from '@/lib/i18n/format'
import type { SupplierListItemDTO, SupplierStatus } from '../../types/supplier.types'
import { ComplianceStatusBadge, SupplierStatusBadge } from './SupplierStatusBadge'

interface SupplierTableProps {
  suppliers: SupplierListItemDTO[]
  total: number
  page: number
  limit: number
  totalPages: number
  isLoading?: boolean
  sortBy: string
  sortOrder: 'asc' | 'desc'
  onSortChange: (field: any) => void
  onPageChange: (page: number) => void
  onStatusChangeRequest?: (supplier: SupplierListItemDTO, targetStatus: SupplierStatus) => void
}

export const SupplierTable: React.FC<SupplierTableProps> = ({
  suppliers,
  total,
  page,
  limit,
  totalPages,
  isLoading = false,
  sortBy,
  sortOrder,
  onSortChange,
  onPageChange,
}) => {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('suppliers')

  const handleRowClick = (supplierId: string) => {
    navigate({
      to: '/suppliers/$supplierId',
      params: { supplierId },
    })
  }

  const renderSortIndicator = (field: string) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="ms-1 h-3 w-3 opacity-40 inline" />
    }
    return <span className="ms-1 text-primary text-xs">{sortOrder === 'asc' ? '▲' : '▼'}</span>
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-card shadow-xs overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead
                className="cursor-pointer select-none text-xs font-semibold"
                onClick={() => onSortChange('code')}
              >
                {t('fields.code', 'Code')} {renderSortIndicator('code')}
              </TableHead>
              <TableHead
                className="cursor-pointer select-none text-xs font-semibold"
                onClick={() => onSortChange('name')}
              >
                {t('fields.name', 'Supplier Name')} {renderSortIndicator('name')}
              </TableHead>
              <TableHead className="text-xs font-semibold">
                {t('fields.category', 'Category')}
              </TableHead>
              <TableHead className="text-xs font-semibold">
                {t('fields.status', 'Status')}
              </TableHead>
              <TableHead className="text-xs font-semibold">
                {t('fields.compliance', 'Compliance')}
              </TableHead>
              <TableHead className="text-xs font-semibold">
                {t('fields.paymentCredit', 'Payment / Credit')}
              </TableHead>
              <TableHead className="text-xs font-semibold">
                {t('fields.primaryContact', 'Primary Contact')}
              </TableHead>
              <TableHead className="text-end text-xs font-semibold">
                {t('fields.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-muted-foreground text-sm">
                  {t('fields.loading', 'Loading supplier directory...')}
                </TableCell>
              </TableRow>
            ) : suppliers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-muted-foreground text-sm">
                  {t('fields.noSuppliers', 'No suppliers found matching the criteria.')}
                </TableCell>
              </TableRow>
            ) : (
              suppliers.map((s) => (
                <TableRow
                  key={s.id}
                  className="cursor-pointer transition-colors hover:bg-muted/60"
                  onClick={() => handleRowClick(s.id)}
                >
                  <TableCell className="font-mono text-xs font-medium text-foreground">
                    {s.code}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-sm text-foreground">{s.name}</div>
                    {s.legalName && (
                      <div className="text-xs text-muted-foreground truncate max-w-xs">
                        {s.legalName}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {s.categoryName || '—'}
                  </TableCell>
                  <TableCell>
                    <SupplierStatusBadge status={s.status} />
                  </TableCell>
                  <TableCell>
                    <ComplianceStatusBadge status={s.complianceStatus} />
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-medium text-foreground">
                      {t(`enums.paymentMode.${s.paymentMode}`, { defaultValue: s.paymentMode })}
                    </div>
                    <div className="text-muted-foreground">
                      {t('table.creditLimitValue', {
                        limit:
                          parseFloat(s.creditLimit) > 0
                            ? formatLocaleNumber(parseFloat(s.creditLimit), i18n.language, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : formatLocaleNumber(0, i18n.language, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              }),
                      })}
                      {s.creditPeriodDays > 0
                        ? ` ${t('table.creditPeriodDays', {
                            days: formatLocaleNumber(s.creditPeriodDays, i18n.language),
                          })}`
                        : ''}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {s.primaryContactName ? (
                      <div>
                        <div className="font-medium text-foreground">{s.primaryContactName}</div>
                        <div className="text-muted-foreground flex items-center gap-2 text-[11px]">
                          {s.primaryContactPhone && (
                            <span className="flex items-center gap-0.5" dir="ltr">
                              <Phone className="h-2.5 w-2.5" />
                              {s.primaryContactPhone}
                            </span>
                          )}
                          {s.primaryContactEmail && (
                            <span className="flex items-center gap-0.5" dir="ltr">
                              <Mail className="h-2.5 w-2.5" />
                              {s.primaryContactEmail}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">{t('common.none')}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-end" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      onClick={() => handleRowClick(s.id)}
                      title={t('table.viewProfile')}
                    >
                      <Eye className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination Footer */}
      <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
        <div>
          {t('table.showingRange', {
            from: formatLocaleNumber(
              suppliers.length > 0 ? (page - 1) * limit + 1 : 0,
              i18n.language,
            ),
            to: formatLocaleNumber(Math.min(page * limit, total), i18n.language),
            total: formatLocaleNumber(total, i18n.language),
          })}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2"
            disabled={page <= 1 || isLoading}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft className="h-4 w-4 me-1 rtl:rotate-180" />
            {t('table.previous')}
          </Button>
          <span className="font-medium">
            {t('table.pageOf', {
              page: formatLocaleNumber(page, i18n.language),
              totalPages: formatLocaleNumber(totalPages, i18n.language),
            })}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2"
            disabled={page >= totalPages || isLoading}
            onClick={() => onPageChange(page + 1)}
          >
            {t('table.next')}
            <ChevronRight className="h-4 w-4 ms-1 rtl:rotate-180" />
          </Button>
        </div>
      </div>
    </div>
  )
}
