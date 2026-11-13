/**
 * Supplier Overview Tab & Lifecycle State Actions
 * Feature: 009-supplier-management (US1: T022)
 * @module modules/suppliers/components/profile/SupplierOverviewTab
 */

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SupplierStatusBadge, ComplianceStatusBadge } from '../list/SupplierStatusBadge';
import { SupplierStatusDialog } from '../list/SupplierStatusDialog';
import { transitionSupplierStatusServerFn } from '../../api/suppliers.api';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import type { SupplierDetailDTO, SupplierStatus } from '../../types/supplier.types';
import {
  Building2,
  CheckCircle2,
  Clock,
  ShieldAlert,
  AlertTriangle,
  RotateCcw,
  Globe,
  Mail,
  Phone,
  CreditCard,
  FileText,
  Boxes,
  MapPin,
  Landmark,
} from 'lucide-react';

interface SupplierOverviewTabProps {
  supplier: SupplierDetailDTO;
}

export const SupplierOverviewTab: React.FC<SupplierOverviewTabProps> = ({ supplier }) => {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuthorization();
  const [targetStatus, setTargetStatus] = useState<SupplierStatus | null>(null);

  const canEdit = hasPermission('suppliers.supplier.edit') || hasPermission('suppliers.supplier.manage');
  const canApprove = hasPermission('suppliers.supplier.approve') || hasPermission('suppliers.supplier.manage');
  const canSuspend = hasPermission('suppliers.supplier.suspend') || hasPermission('suppliers.supplier.manage');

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
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplier.id] });
      queryClient.invalidateQueries({ queryKey: ['suppliers-list'] });
    },
  });

  const handleOpenTransition = (status: SupplierStatus) => {
    setTargetStatus(status);
  };

  const handleConfirmTransition = async (toStatus: SupplierStatus, reason: string) => {
    await transitionMutation.mutateAsync({ toStatus, reason });
  };

  return (
    <div className="space-y-6">
      {/* Lifecycle Action Bar Card */}
      <Card className="shadow-xs border-primary/20 bg-muted/20">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SupplierStatusBadge status={supplier.status} className="text-sm px-3 py-1" />
            <ComplianceStatusBadge status={supplier.complianceStatus} className="text-xs px-2.5 py-0.5" />
          </div>

          {/* Action Buttons based on lifecycle state machine */}
          <div className="flex items-center gap-2 flex-wrap">
            {supplier.status === 'DRAFT' && canEdit && (
              <Button
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white"
                onClick={() => handleOpenTransition('PENDING_APPROVAL')}
              >
                <Clock className="h-4 w-4 mr-1.5" />
                Submit for Approval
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
                    <CheckCircle2 className="h-4 w-4 mr-1.5" />
                    Approve Supplier
                  </Button>
                )}
                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenTransition('DRAFT')}
                  >
                    <RotateCcw className="h-4 w-4 mr-1.5" />
                    Return to Draft
                  </Button>
                )}
              </>
            )}

            {supplier.status === 'ACTIVE' && canSuspend && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-orange-700 border-orange-300 hover:bg-orange-50"
                  onClick={() => handleOpenTransition('SUSPENDED')}
                >
                  <AlertTriangle className="h-4 w-4 mr-1.5" />
                  Suspend Vendor
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-rose-700 border-rose-300 hover:bg-rose-50"
                  onClick={() => handleOpenTransition('BLOCKED')}
                >
                  <ShieldAlert className="h-4 w-4 mr-1.5" />
                  Block Vendor
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-zinc-600"
                  onClick={() => handleOpenTransition('INACTIVE')}
                >
                  Deactivate
                </Button>
              </>
            )}

            {supplier.status === 'INACTIVE' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleOpenTransition('PENDING_APPROVAL')}
              >
                <RotateCcw className="h-4 w-4 mr-1.5" />
                Request Reactivation
              </Button>
            )}

            {supplier.status === 'SUSPENDED' && (
              <>
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => handleOpenTransition('ACTIVE')}
                >
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  Reinstate Vendor
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-rose-700 border-rose-300 hover:bg-rose-50"
                  onClick={() => handleOpenTransition('BLOCKED')}
                >
                  <ShieldAlert className="h-4 w-4 mr-1.5" />
                  Block Vendor
                </Button>
              </>
            )}

            {supplier.status === 'BLOCKED' && (
              <Button
                size="sm"
                variant="outline"
                className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                onClick={() => handleOpenTransition('ACTIVE')}
              >
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                Executive Unblock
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
              <div className="text-xl font-bold">{supplier.productsCount}</div>
              <div className="text-xs text-muted-foreground">Catalog Products</div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/50">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold">{supplier.addressesCount}</div>
              <div className="text-xs text-muted-foreground">Locations / Hubs</div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold">{supplier.bankAccountsCount}</div>
              <div className="text-xs text-muted-foreground">Bank Accounts</div>
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-purple-50 text-purple-600 dark:bg-purple-950/50">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xl font-bold">{supplier.documentsCount}</div>
              <div className="text-xs text-muted-foreground">Compliance Docs</div>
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
              <CardTitle className="text-sm font-semibold">Legal & Corporate Master</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Supplier Code</span>
              <span className="font-mono font-semibold text-foreground">{supplier.code}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Commercial Name</span>
              <span className="font-medium text-foreground">{supplier.name}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Legal Registered Name</span>
              <span className="font-medium text-foreground">{supplier.legalName || '—'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Entity Type</span>
              <span className="font-medium text-foreground">{supplier.supplierType}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Assigned Category</span>
              <span className="font-medium text-foreground">{supplier.categoryName || 'Unassigned'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Tax / VAT ID</span>
              <span className="font-medium text-foreground">{supplier.taxNumber || '—'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Commercial Register (CR)</span>
              <span className="font-medium text-foreground">{supplier.commercialRegister || '—'}</span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Financial Terms & Communications */}
        <Card className="shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm font-semibold">Financial & Contact Terms</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Payment Mode</span>
              <span className="font-semibold text-foreground">{supplier.paymentMode}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Approved Credit Limit</span>
              <span className="font-semibold text-foreground">
                {parseFloat(supplier.creditLimit) > 0
                  ? parseFloat(supplier.creditLimit).toLocaleString(undefined, { minimumFractionDigits: 2 })
                  : '0.00'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Credit Period</span>
              <span className="font-medium text-foreground">
                {supplier.creditPeriodDays > 0 ? `${supplier.creditPeriodDays} Days` : 'Immediate / Cash'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Payment Terms Description</span>
              <span className="font-medium text-foreground">{supplier.paymentTerms || '—'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Central Email</span>
              <span className="font-medium text-foreground flex items-center gap-1">
                {supplier.email ? (
                  <>
                    <Mail className="h-3 w-3 text-muted-foreground" />
                    {supplier.email}
                  </>
                ) : (
                  '—'
                )}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Central Phone</span>
              <span className="font-medium text-foreground flex items-center gap-1">
                {supplier.phone ? (
                  <>
                    <Phone className="h-3 w-3 text-muted-foreground" />
                    {supplier.phone}
                  </>
                ) : (
                  '—'
                )}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b">
              <span className="text-muted-foreground">Website</span>
              <span className="font-medium text-foreground">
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
                  '—'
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
            <CardTitle className="text-sm font-semibold">Operational & Administrative Notes</CardTitle>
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
  );
};

