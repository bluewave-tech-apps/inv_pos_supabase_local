/**
 * Supplier Catalog Table Component
 * Feature: 009-supplier-management (US1: T018)
 * @module modules/suppliers/components/list/SupplierTable
 */

import React from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { SupplierStatusBadge, ComplianceStatusBadge } from './SupplierStatusBadge';
import type { SupplierListItemDTO, SupplierStatus } from '../../types/supplier.types';
import { Eye, ArrowUpDown, ChevronLeft, ChevronRight, Phone, Mail } from 'lucide-react';

interface SupplierTableProps {
  suppliers: SupplierListItemDTO[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  isLoading?: boolean;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  onSortChange: (field: any) => void;
  onPageChange: (page: number) => void;
  onStatusChangeRequest?: (supplier: SupplierListItemDTO, targetStatus: SupplierStatus) => void;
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
  const navigate = useNavigate();
  const { t } = useTranslation('suppliers');

  const handleRowClick = (supplierId: string) => {
    navigate({
      to: '/suppliers/$supplierId',
      params: { supplierId },
    });
  };

  const renderSortIndicator = (field: string) => {
    if (sortBy !== field) {
      return <ArrowUpDown className="ml-1 h-3 w-3 opacity-40 inline" />;
    }
    return (
      <span className="ml-1 text-primary text-xs">
        {sortOrder === 'asc' ? '▲' : '▼'}
      </span>
    );
  };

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
              <TableHead className="text-xs font-semibold">{t('fields.category', 'Category')}</TableHead>
              <TableHead className="text-xs font-semibold">{t('fields.status', 'Status')}</TableHead>
              <TableHead className="text-xs font-semibold">{t('fields.compliance', 'Compliance')}</TableHead>
              <TableHead className="text-xs font-semibold">{t('fields.paymentCredit', 'Payment / Credit')}</TableHead>
              <TableHead className="text-xs font-semibold">{t('fields.primaryContact', 'Primary Contact')}</TableHead>
              <TableHead className="text-right text-xs font-semibold">{t('fields.actions', 'Actions')}</TableHead>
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
                    <div className="font-medium text-foreground">{s.paymentMode}</div>
                    <div className="text-muted-foreground">
                      Limit: {parseFloat(s.creditLimit) > 0 ? parseFloat(s.creditLimit).toLocaleString() : '0.00'}
                      {s.creditPeriodDays > 0 ? ` (${s.creditPeriodDays}d)` : ''}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {s.primaryContactName ? (
                      <div>
                        <div className="font-medium text-foreground">{s.primaryContactName}</div>
                        <div className="text-muted-foreground flex items-center gap-2 text-[11px]">
                          {s.primaryContactPhone && (
                            <span className="flex items-center gap-0.5">
                              <Phone className="h-2.5 w-2.5" />
                              {s.primaryContactPhone}
                            </span>
                          )}
                          {s.primaryContactEmail && (
                            <span className="flex items-center gap-0.5">
                              <Mail className="h-2.5 w-2.5" />
                              {s.primaryContactEmail}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      onClick={() => handleRowClick(s.id)}
                      title="View Profile"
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
          Showing {suppliers.length > 0 ? (page - 1) * limit + 1 : 0} to{' '}
          {Math.min(page * limit, total)} of {total} suppliers
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2"
            disabled={page <= 1 || isLoading}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            Previous
          </Button>
          <span className="font-medium">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2"
            disabled={page >= totalPages || isLoading}
            onClick={() => onPageChange(page + 1)}
          >
            Next
            <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        </div>
      </div>
    </div>
  );
};

