/**
 * Supplier Bank Account Add Dialog
 * Feature: 009-supplier-management (US3: T036)
 * @module modules/suppliers/components/profile/BankAccountDialog
 */

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AlertCircle, Lock } from 'lucide-react';
import { createSupplierBankAccountServerFn } from '../../api/supplier-banking.api';

interface BankAccountDialogProps {
  supplierId: string;
  isOpen: boolean;
  onClose: () => void;
}

export const BankAccountDialog: React.FC<BankAccountDialogProps> = ({
  supplierId,
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    bankName: '',
    accountHolder: '',
    accountNumber: '',
    iban: '',
    swiftBic: '',
    branchCode: '',
    isPrimary: false,
  });

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      return await createSupplierBankAccountServerFn({
        data: {
          supplierId,
          bankName: formData.bankName,
          accountHolder: formData.accountHolder,
          accountNumber: formData.accountNumber,
          iban: formData.iban ? formData.iban.trim() : null,
          swiftBic: formData.swiftBic ? formData.swiftBic.trim() : null,
          branchCode: formData.branchCode ? formData.branchCode.trim() : null,
          isPrimary: formData.isPrimary,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-bank-accounts', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] });
      onClose();
    },
    onError: (err: any) => {
      setErrorMsg(err.message || 'Failed to save bank account');
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-600" />
            <span>Add Encrypted Supplier Bank Account</span>
          </DialogTitle>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-4 py-2">
          <div className="p-2.5 rounded-lg bg-muted/40 border text-[11px] text-muted-foreground flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              Bank account numbers and IBANs are encrypted at rest with AES-256-GCM.
              Standard views will only show masked values.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="bankName" className="text-xs">
                Bank Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bankName"
                value={formData.bankName}
                onChange={(e) => setFormData((p) => ({ ...p, bankName: e.target.value }))}
                placeholder="e.g. Al Rajhi Bank, Chase"
                className="h-8 text-xs mt-1"
                required
              />
            </div>

            <div>
              <Label htmlFor="accountHolder" className="text-xs">
                Account Holder Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="accountHolder"
                value={formData.accountHolder}
                onChange={(e) => setFormData((p) => ({ ...p, accountHolder: e.target.value }))}
                placeholder="Beneficiary Legal Name"
                className="h-8 text-xs mt-1"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="accountNumber" className="text-xs">
                Account Number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="accountNumber"
                value={formData.accountNumber}
                onChange={(e) => setFormData((p) => ({ ...p, accountNumber: e.target.value }))}
                placeholder="Plaintext Account Number"
                className="h-8 text-xs font-mono mt-1"
                required
              />
            </div>

            <div>
              <Label htmlFor="iban" className="text-xs">
                IBAN (International Account)
              </Label>
              <Input
                id="iban"
                value={formData.iban}
                onChange={(e) => setFormData((p) => ({ ...p, iban: e.target.value }))}
                placeholder="SA..."
                className="h-8 text-xs font-mono mt-1 uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="swiftBic" className="text-xs">
                SWIFT / BIC Code
              </Label>
              <Input
                id="swiftBic"
                value={formData.swiftBic}
                onChange={(e) => setFormData((p) => ({ ...p, swiftBic: e.target.value }))}
                placeholder="8 or 11 characters"
                className="h-8 text-xs font-mono mt-1 uppercase"
              />
            </div>

            <div>
              <Label htmlFor="branchCode" className="text-xs">
                Branch Code / Routing
              </Label>
              <Input
                id="branchCode"
                value={formData.branchCode}
                onChange={(e) => setFormData((p) => ({ ...p, branchCode: e.target.value }))}
                placeholder="Routing / Branch"
                className="h-8 text-xs mt-1"
              />
            </div>
          </div>

          <div className="flex items-center space-x-2 pt-1">
            <input
              type="checkbox"
              id="isPrimary"
              checked={formData.isPrimary}
              onChange={(e) => setFormData((p) => ({ ...p, isPrimary: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
            />
            <Label htmlFor="isPrimary" className="text-xs font-medium cursor-pointer">
              Set as primary disbursement account for this supplier
            </Label>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={mutation.isPending || !formData.bankName || !formData.accountNumber}
            onClick={() => mutation.mutate()}
            className="text-xs"
          >
            {mutation.isPending ? 'Encrypting & Saving...' : 'Save Bank Account'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
