/**
 * Supplier Overview Tab & Lifecycle State Actions
 * Feature: 009-supplier-management (US1: T022)
 * @module modules/suppliers/components/profile/SupplierOverviewTab
 */

import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Boxes,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Globe,
  Landmark,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'
import type React from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { transitionSupplierStatusServerFn } from '../../api/suppliers.api'
import type { SupplierDetailDTO, SupplierStatus } from '../../types/supplier.types'
import { ComplianceStatusBadge, SupplierStatusBadge } from '../list/SupplierStatusBadge'
import { SupplierStatusDialog } from '../list/SupplierStatusDialog'

interface SupplierOverviewTabProps {
  supplier: SupplierDetailDTO
}

export const SupplierOverviewTab: React.FC<SupplierOverviewTabProps> = ({ supplier }) => {
  const { t, i18n } = useTranslation('suppliers')
  const queryClient = useQueryClient()
  const { hasPermission } = useAuthorization()
  const [targetStatus, setTargetStatus] = useState<SupplierStatus | null>(null)

  const canEdit =
    hasPermission('suppliers.supplier.edit') || hasPermission('suppliers.supplier.manage')
  const canApprove =
    hasPermission('suppliers.supplier.approve') || hasPermission('suppliers.supplier.manage')
  const canSuspend =
    hasPermission('suppliers.supplier.suspend') || hasPermission('suppliers.supplier.manage')

  const transitionMutation = useMutation({
    mutationFn: (payload: { toStatus: SupplierStatus; reason: string }) =>
      transitionSupplierStatusServerFn({
        data: {
          supplierId: supplier.id,
          toStatus: payload.toStatus,
          reason: payload.reason,
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplier.id] })
      queryClient.invalidateQueries({ queryKey: ['suppliers-list'] })
      queryClient.invalidateQueries({ queryKey: ['supplier-audit-trail', supplier.id] })
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error && err.message ? err.message : t('statusDialog.failedError'))
    },
  })

  const handleOpenTransition = (status: SupplierStatus) => {
    setTargetStatus(status)
  }

  const handleConfirmTransition = async (toStatus: SupplierStatus, reason: string) => {
    await transitionMutation.mutateAsync({ toStatus, reason })
  }

  return (
    <div className="space-y-6">
      {/* Lifecycle Action Bar Card */}
      <Card className="shadow-xs border-primary/20 bg-muted/20">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SupplierStatusBadge status={supplier.status} className="text-sm px-3 py-1" />
            <ComplianceStatusBadge
              status={supplier.complianceStatus}
              className="text-xs px-2.5 py-0.5"
            />
          </div>

          {/* Action Buttons based on lifecycle state machine + strict RBAC */}
          <div className="flex items-center gap-2 flex-wrap">
            {supplier.status === 'DRAFT' && canEdit && (
              <Button
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white"
                onClick={() => handleOpenTransition('PENDING_APPROVAL')}
              >
                <Clock className="h-4 w-4 me-1.5" />
                {t('overview.submitForApproval')}
              </Button>
            )}

            {supplier.status === 'PENDING_APPROVAL' && (
              <>
                {canApprove && (
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => handleOpenTransition('ACTIVE')}
                  >
                    <CheckCircle2 className="h-4 w-4 me-1.5" />
                    {t('overview.approveSupplier')}
                  </Button>
                )}
                {canEdit && (
                  <Button variant="outline" size="sm" onClick={() => handleOpenTransition('DRAFT')}>
                    <RotateCcw className="h-4 w-4 me-1.5" />
                    {t('overview.returnToDraft')}
                  </Button>
                )}
              </>
            )}

            {supplier.status === 'ACTIVE' && (
              <>
                {canSuspend && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-orange-700 border-orange-300 hover:bg-orange-50"
                      onClick={() => handleOpenTransition('SUSPENDED')}
                    >
                      <AlertTriangle className="h-4 w-4 me-1.5" />
                      {t('overview.suspendVendor')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-rose-700 border-rose-300 hover:bg-rose-50"
                      onClick={() => handleOpenTransition('BLOCKED')}
                    >
                      <ShieldAlert className="h-4 w-4 me-1.5" />
                      {t('overview.blockVendor')}
                    </Button>
                  </>
                )}
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-zinc-600"
                    onClick={() => handleOpenTransition('INACTIVE')}
                  >
                    {t('overview.deactivate')}
                  </Button>
                )}
              </>
            )}

            {supplier.status === 'INACTIVE' && canEdit && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleOpenTransition('PENDING_APPROVAL')}
              >
                <RotateCcw className="h-4 w-4 me-1.5" />
                {t('overview.requestReactivation')}
              </Button>
            )}

            {supplier.status === 'SUSPENDED' && (
              <>
                {canApprove && (
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => handleOpenTransition('ACTIVE')}
                  >
                    <CheckCircle2 className="h-4 w-4 me-1.5" />
                    {t('overview.reinstateVendor')}
                  </Button>
                )}
                {canSuspend && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-rose-700 border-rose-300 hover:bg-rose-50"
                    onClick={() => handleOpenTransition('BLOCKED')}
                  >
                    <ShieldAlert className="h-4 w-4 me-1.5" />
                    {t('overview.blockVendor')}
                  </Button>
                )}
              </>
            )}

            {supplier.status === 'BLOCKED' && canApprove && (
              <Button
                size="sm"
                variant="outline"
                className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                onClick={() => handleOpenTransition('ACTIVE')}
              >
                <CheckCircle2 className="h-4 w-4 me-1.5" />
                {t('overview.executiveUnblock')}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Directory Metrics Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
              <Boxes className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold font-mono">
                {formatLocaleNumber(supplier.productsCount, i18n.language)}
              </div>
              <div className="text-xs text-muted-foreground">{t('overview.metrics.products')}</div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold font-mono">
                {formatLocaleNumber(supplier.addressesCount, i18n.language)}
              </div>
              <div className="text-xs text-muted-foreground">{t('overview.metrics.addresses')}</div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold font-mono">
                {formatLocaleNumber(supplier.bankAccountsCount, i18n.language)}
              </div>
              <div className="text-xs text-muted-foreground">
                {t('overview.metrics.bankAccounts')}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-600 dark:bg-purple-950/50">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold font-mono">
                {formatLocaleNumber(supplier.documentsCount, i18n.language)}
              </div>
              <div className="text-xs text-muted-foreground">{t('overview.metrics.documents')}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Master Vendor Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Legal & Commercial Identifiers */}
        <Card className="shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm font-semibold">
                {t('overview.legalCardTitle')}
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.supplierCode')}</span>
              <span className="font-mono font-semibold text-foreground">{supplier.code}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.commercialName')}</span>
              <span className="font-medium text-foreground">{supplier.name}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.legalName')}</span>
              <span className="font-medium text-foreground">
                {supplier.legalName || t('common.none')}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.entityType')}</span>
              <span className="font-medium text-foreground">
                {t(`enums.supplierType.${supplier.supplierType}`, {
                  defaultValue: supplier.supplierType,
                })}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.assignedCategory')}</span>
              <span className="font-medium text-foreground">
                {supplier.categoryName || t('overview.unassigned')}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.taxId')}</span>
              <span className="font-medium font-mono text-foreground">
                {supplier.taxNumber || t('common.none')}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.commercialRegister')}</span>
              <span className="font-medium font-mono text-foreground">
                {supplier.commercialRegister || t('common.none')}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Financial Terms & Communications */}
        <Card className="shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm font-semibold">
                {t('overview.financialCardTitle')}
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.paymentMode')}</span>
              <span className="font-semibold text-foreground">
                {t(`enums.paymentMode.${supplier.paymentMode}`, {
                  defaultValue: supplier.paymentMode,
                })}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.approvedCreditLimit')}</span>
              <span className="font-semibold font-mono text-foreground">
                {formatLocaleNumber(parseFloat(supplier.creditLimit) || 0, i18n.language, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.creditPeriod')}</span>
              <span className="font-medium text-foreground">
                {supplier.creditPeriodDays > 0
                  ? t('overview.creditPeriodDays', {
                      days: formatLocaleNumber(supplier.creditPeriodDays, i18n.language),
                    })
                  : t('overview.immediateCash')}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.paymentTermsDesc')}</span>
              <span className="font-medium text-foreground">
                {supplier.paymentTerms || t('common.none')}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.centralEmail')}</span>
              <span className="font-medium text-foreground flex items-center gap-1" dir="ltr">
                {supplier.email ? (
                  <>
                    <Mail className="h-3 w-3 text-muted-foreground" />
                    {supplier.email}
                  </>
                ) : (
                  t('common.none')
                )}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.centralPhone')}</span>
              <span className="font-medium text-foreground flex items-center gap-1" dir="ltr">
                {supplier.phone ? (
                  <>
                    <Phone className="h-3 w-3 text-muted-foreground" />
                    {supplier.phone}
                  </>
                ) : (
                  t('common.none')
                )}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">{t('overview.website')}</span>
              <span className="font-medium text-foreground" dir="ltr">
                {supplier.website ? (
                  <a
                    href={supplier.website}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline flex items-center gap-1"
                  >
                    <Globe className="h-3 w-3" />
                    {supplier.website}
                  </a>
                ) : (
                  t('common.none')
                )}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Notes / Special Instructions */}
      {supplier.notes && (
        <Card className="shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">{t('overview.notesCardTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
              {supplier.notes}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Lifecycle Transition Dialog */}
      {targetStatus && (
        <SupplierStatusDialog
          isOpen={!!targetStatus}
          onClose={() => setTargetStatus(null)}
          onConfirm={handleConfirmTransition}
          supplierId={supplier.id}
          supplierName={supplier.name}
          currentStatus={supplier.status}
          targetStatus={targetStatus}
          isLoading={transitionMutation.isPending}
        />
      )}
    </div>
  )
}
