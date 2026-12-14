/**
 * Supplier Bank Accounts Table with Masked / Unmasking Controls & Verification
 * Feature: 009-supplier-management (US3: T036)
 * @module modules/suppliers/components/profile/SupplierBankAccountsTable
 */

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  AlertCircle,
  Eye,
  EyeOff,
  CheckCircle2,
  X,
  XCircle,
  Trash2,
  Star,
  Lock,
} from 'lucide-react';
import {
  unmaskSupplierBankAccountServerFn,
  verifySupplierBankAccountServerFn,
  deleteSupplierBankAccountServerFn,
} from '../../api/supplier-banking.api';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import type { SupplierBankAccountDTO } from '../../types/supplier.types';

interface SupplierBankAccountsTableProps {
  supplierId: string;
  bankAccounts: SupplierBankAccountDTO[];
}

export const SupplierBankAccountsTable: React.FC<SupplierBankAccountsTableProps> = ({
  supplierId,
  bankAccounts,
}) => {
  const { t } = useTranslation('suppliers');
  const { hasPermission } = useAuthorization();
  const canUnmask = hasPermission('suppliers.bank.view');
  const canManage = hasPermission('suppliers.bank.manage');

  const queryClient = useQueryClient();
  const [unmaskedAccounts, setUnmaskedAccounts] = useState<
    Record<string, { accountNumber: string; iban: string | null }>
  >({});
  const [loadingUnmaskId, setLoadingUnmaskId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SupplierBankAccountDTO | null>(null);

  // Unmask mutation
  const unmaskMutation = useMutation({
    mutationFn: async (bankAccountId: string) => {
      setActionError(null);
      setLoadingUnmaskId(bankAccountId);
      return await unmaskSupplierBankAccountServerFn({ data: bankAccountId });
    },
    onSuccess: (data, bankAccountId) => {
      setUnmaskedAccounts((prev) => ({
        ...prev,
        [bankAccountId]: {
          accountNumber: data.accountNumber,
          iban: data.iban,
        },
      }));
      setLoadingUnmaskId(null);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('financials.unmaskFailedError');
      setActionError(msg);
      toast.error(msg);
      setLoadingUnmaskId(null);
    },
  });

  const toggleUnmask = (bankAccountId: string) => {
    if (unmaskedAccounts[bankAccountId]) {
      setUnmaskedAccounts((prev) => {
        const next = { ...prev };
        delete next[bankAccountId];
        return next;
      });
    } else {
      unmaskMutation.mutate(bankAccountId);
    }
  };

  // Verification mutation
  const verifyMutation = useMutation({
    mutationFn: async ({
      bankAccountId,
      decision,
    }: {
      bankAccountId: string;
      decision: 'VERIFIED' | 'REJECTED';
    }) => {
      setActionError(null);
      return await verifySupplierBankAccountServerFn({
        data: {
          bankAccountId,
          decision,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-bank-accounts', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('financials.verifiedToast'));
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('financials.verifyFailedError');
      setActionError(msg);
      toast.error(msg);
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (bankAccountId: string) => {
      setActionError(null);
      return await deleteSupplierBankAccountServerFn({ data: bankAccountId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-bank-accounts', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      setDeleteTarget(null);
      toast.success(t('financials.deletedToast'));
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('financials.deleteFailedError');
      setActionError(msg);
      toast.error(msg);
    },
  });

  if (bankAccounts.length === 0) {
    return (
      <div className="text-center py-10 border border-dashed rounded-lg bg-muted/20 text-muted-foreground text-xs">
        {t('financials.emptyAccounts')}
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {actionError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setActionError(null)}
              className="h-5 w-5 text-destructive hover:text-destructive hover:bg-destructive/15 shrink-0"
              aria-label={t('common.dismiss')}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
        <div className="rounded-lg border border-border/80 overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="text-xs">{t('financials.colBank')}</TableHead>
                <TableHead className="text-xs">{t('financials.colAccountNum')}</TableHead>
                <TableHead className="text-xs">{t('financials.colIbanSwift')}</TableHead>
                <TableHead className="text-xs">{t('financials.colStatus')}</TableHead>
                <TableHead className="text-xs text-end">{t('financials.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bankAccounts.map((account) => {
                const isUnmasked = !!unmaskedAccounts[account.id];
                const unmaskedData = unmaskedAccounts[account.id];

                return (
                  <TableRow key={account.id} className="text-xs">
                    {/* Bank Name & Beneficiary */}
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-foreground">{account.bankName}</span>
                        {account.isPrimary && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] bg-primary/10 text-primary font-medium px-1.5 py-0.5 rounded-full">
                            <Star className="h-2.5 w-2.5 fill-primary" />
                            {t('common.primary')}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground block">
                        {t('financials.beneficiary', { name: account.accountHolder })}
                      </span>
                      {account.branchCode && (
                        <span className="text-[10px] text-muted-foreground block">
                          {t('financials.branch', { branch: account.branchCode })}
                        </span>
                      )}
                    </TableCell>

                    {/* Account Number with Unmask Pill */}
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="font-mono text-xs inline-block">
                          {isUnmasked ? unmaskedData.accountNumber : account.accountNumberMasked}
                        </span>
                        {canUnmask && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => toggleUnmask(account.id)}
                            disabled={loadingUnmaskId === account.id}
                            className="h-6 w-6 text-muted-foreground hover:text-foreground"
                            title={
                              isUnmasked
                                ? t('financials.maskTitle')
                                : t('financials.unmaskTitle')
                            }
                            aria-label={
                              isUnmasked
                                ? t('financials.maskTitle')
                                : t('financials.unmaskTitle')
                            }
                          >
                            {isUnmasked ? (
                              <EyeOff className="h-3.5 w-3.5 text-amber-600" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        )}
                      </div>
                    </TableCell>

                    {/* IBAN & SWIFT */}
                    <TableCell>
                      <div dir="ltr" className="font-mono text-xs inline-block">
                        {account.ibanMasked ? (
                          isUnmasked && unmaskedData.iban ? (
                            unmaskedData.iban
                          ) : (
                            account.ibanMasked
                          )
                        ) : (
                          <span className="text-muted-foreground font-sans text-[11px]">
                            {t('common.na')}
                          </span>
                        )}
                      </div>
                      {account.swiftBic && (
                        <span dir="ltr" className="text-[10px] text-muted-foreground font-mono block">
                          {t('financials.swiftPrefix', { code: account.swiftBic })}
                        </span>
                      )}
                    </TableCell>

                    {/* Verification Status */}
                    <TableCell>
                      {account.verificationStatus === 'VERIFIED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                          {t('financials.verified')}
                        </span>
                      ) : account.verificationStatus === 'REJECTED' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                          <XCircle className="h-3 w-3" />
                          {t('financials.rejected')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
                          <Lock className="h-3 w-3" />
                          {t('financials.pendingVerification')}
                        </span>
                      )}
                      {account.verifiedByEmployeeName && (
                        <span className="text-[10px] text-muted-foreground block mt-0.5">
                          {t('common.byAuthor', { name: account.verifiedByEmployeeName })}
                        </span>
                      )}
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-end">
                      <div className="flex items-center justify-end gap-1">
                        {canManage && account.verificationStatus === 'PENDING' && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                verifyMutation.mutate({
                                  bankAccountId: account.id,
                                  decision: 'VERIFIED',
                                })
                              }
                              disabled={verifyMutation.isPending}
                              className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                              title={t('financials.verifyTitle')}
                              aria-label={t('financials.verifyTitle')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                verifyMutation.mutate({
                                  bankAccountId: account.id,
                                  decision: 'REJECTED',
                                })
                              }
                              disabled={verifyMutation.isPending}
                              className="h-7 w-7 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              title={t('financials.rejectTitle')}
                              aria-label={t('financials.rejectTitle')}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(account)}
                            disabled={deleteMutation.isPending}
                            className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title={t('financials.deleteTitle')}
                            aria-label={t('financials.deleteTitle')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('financials.deleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('financials.deleteConfirmDesc', {
                bank: deleteTarget?.bankName || '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deleteTarget) {
                  deleteMutation.mutate(deleteTarget.id);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? t('common.processing') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

