/**
 * Supplier Financials & Banking Master Profile Tab
 * Feature: 009-supplier-management (US3: T037)
 * @module modules/suppliers/components/profile/SupplierFinancialsTab
 */

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, CreditCard, ShieldCheck } from 'lucide-react';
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

interface SupplierFinancialsTabProps {
  supplier: SupplierDetailDTO;
}

export const SupplierFinancialsTab: React.FC<SupplierFinancialsTabProps> = ({ supplier }) => {
  const companyCurrency = useCompanyCurrency();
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
  });

  return (
    <div className="space-y-6">
      {/* 1. Credit Exposure Gauge (if CREDIT or BOTH mode) */}
      {exposure && (
        <CreditExposureGauge
          exposure={exposure}
          currencyCode={supplier.currencyCode || companyCurrency.code}
        />
      )}

      {/* 2. Financial & Commercial Terms */}
      <FinancialTermsCard supplier={supplier} />

      {/* 3. Encrypted Bank Accounts Section */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Encrypted Banking & Disbursement Coordinates</span>
            </CardTitle>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              AES-256-GCM protected bank accounts for automated disbursements and electronic wire transfers.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => setIsBankDialogOpen(true)}
            className="h-8 text-xs gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Bank Account
          </Button>
        </CardHeader>
        <CardContent>
          {isLoadingBanks ? (
            <div className="text-center py-8 text-xs text-muted-foreground">
              Loading bank accounts...
            </div>
          ) : (
            <SupplierBankAccountsTable
              supplierId={supplier.id}
              bankAccounts={bankAccounts}
            />
          )}
        </CardContent>
      </Card>

      {/* Add Bank Account Dialog */}
      <BankAccountDialog
        supplierId={supplier.id}
        isOpen={isBankDialogOpen}
        onClose={() => setIsBankDialogOpen(false)}
      />
    </div>
  );
};

