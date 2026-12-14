/**
 * Supplier Financials & Banking Master Profile Tab
 * Feature: 009-supplier-management (US3: T037)
 * @module modules/suppliers/components/profile/SupplierFinancialsTab
 */

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, ShieldCheck } from 'lucide-react';
import {
  getSupplierCreditExposureServerFn,
  listSupplierBankAccountsServerFn,
} from '../../api/supplier-banking.api';
import { CreditExposureGauge } from './CreditExposureGauge';
import { FinancialTermsCard } from './FinancialTermsCard';
import { SupplierBankAccountsTable } from './SupplierBankAccountsTable';
import { BankAccountDialog } from './BankAccountDialog';
import type { SupplierDetailDTO } from '../../types/supplier.types';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';

interface SupplierFinancialsTabProps {
  supplier: SupplierDetailDTO;
}

export const SupplierFinancialsTab: React.FC<SupplierFinancialsTabProps> = ({ supplier }) => {
  const { t } = useTranslation('suppliers');
  const companyCurrency = useCompanyCurrency();
  const { hasPermission } = useAuthorization();
  const canViewBanks =
    hasPermission('suppliers.bank.view') || hasPermission('suppliers.bank.manage');
  const canManageBanks = hasPermission('suppliers.bank.manage');
  const [isBankDialogOpen, setIsBankDialogOpen] = useState(false);

  // Fetch real-time credit exposure
  const { data: exposure } = useQuery({
    queryKey: ['supplier-credit-exposure', supplier.id],
    queryFn: async () => {
      return await getSupplierCreditExposureServerFn({ data: supplier.id });
    },
  });

  // Fetch bank accounts
  const { data: bankAccounts = [], isLoading: isLoadingBanks } = useQuery({
    queryKey: ['supplier-bank-accounts', supplier.id],
    queryFn: async () => {
      return await listSupplierBankAccountsServerFn({ data: supplier.id });
    },
    enabled: canViewBanks,
  });

  return (
    <div className="space-y-6">
      {/* 1. Credit Exposure Gauge (if CREDIT or BOTH mode) */}
      {exposure && (
        <CreditExposureGauge
          exposure={exposure}
          currencyCode={supplier.currencyCode || companyCurrency.code || 'EGP'}
        />
      )}

      {/* 2. Financial & Commercial Terms */}
      <FinancialTermsCard supplier={supplier} />

      {/* 3. Encrypted Bank Accounts Section */}
      {canViewBanks && (
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>{t('financials.bankingSectionTitle')}</span>
              </CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {t('financials.bankingSectionDesc')}
              </p>
            </div>
            {canManageBanks && (
              <Button
                size="sm"
                onClick={() => setIsBankDialogOpen(true)}
                className="h-8 text-xs gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('financials.addBankAccount')}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {isLoadingBanks ? (
              <div className="text-center py-8 text-xs text-muted-foreground">
                {t('financials.loadingAccounts')}
              </div>
            ) : (
              <SupplierBankAccountsTable
                supplierId={supplier.id}
                bankAccounts={bankAccounts}
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* Add Bank Account Dialog */}
      <BankAccountDialog
        supplierId={supplier.id}
        isOpen={isBankDialogOpen}
        onClose={() => setIsBankDialogOpen(false)}
      />
    </div>
  );
};

