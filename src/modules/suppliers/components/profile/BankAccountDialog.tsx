/**
 * Supplier Bank Account Add Dialog
 * Feature: 009-supplier-management (US3: T036)
 * @module modules/suppliers/components/profile/BankAccountDialog
 */

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Lock } from 'lucide-react'
import type React from 'react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createSupplierBankAccountServerFn } from '../../api/supplier-banking.api'

interface BankAccountDialogProps {
  supplierId: string
  isOpen: boolean
  onClose: () => void
}

const INITIAL_BANK_FORM = {
  bankName: '',
  accountHolder: '',
  accountNumber: '',
  iban: '',
  swiftBic: '',
  branchCode: '',
  isPrimary: false,
}

export const BankAccountDialog: React.FC<BankAccountDialogProps> = ({
  supplierId,
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation('suppliers')
  const queryClient = useQueryClient()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [formData, setFormData] = useState(INITIAL_BANK_FORM)

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null)
      setFormData(INITIAL_BANK_FORM)
    }
  }, [isOpen])

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null)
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
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-bank-accounts', supplierId] })
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] })
      toast.success(t('financials.bankDialog.savedToast'))
      onClose()
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : t('financials.bankDialog.saveFailedError')
      setErrorMsg(msg)
      toast.error(msg)
    },
  })

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <Lock className="h-4 w-4 text-emerald-600" />
            <span>{t('financials.bankDialog.title')}</span>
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
            <span>{t('financials.bankDialog.securityNotice')}</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="bankName" className="text-xs">
                {t('financials.bankDialog.bankNameLabel')}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bankName"
                value={formData.bankName}
                onChange={(e) => setFormData((p) => ({ ...p, bankName: e.target.value }))}
                placeholder={t('financials.bankDialog.bankNamePlaceholder')}
                className="h-8 text-xs mt-1"
                required
              />
            </div>

            <div>
              <Label htmlFor="accountHolder" className="text-xs">
                {t('financials.bankDialog.holderLabel')} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="accountHolder"
                value={formData.accountHolder}
                onChange={(e) => setFormData((p) => ({ ...p, accountHolder: e.target.value }))}
                placeholder={t('financials.bankDialog.holderPlaceholder')}
                className="h-8 text-xs mt-1"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="accountNumber" className="text-xs">
                {t('financials.bankDialog.accountNumLabel')}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="accountNumber"
                dir="ltr"
                value={formData.accountNumber}
                onChange={(e) => setFormData((p) => ({ ...p, accountNumber: e.target.value }))}
                placeholder={t('financials.bankDialog.accountNumPlaceholder')}
                className="h-8 text-xs font-mono mt-1"
                required
              />
            </div>

            <div>
              <Label htmlFor="iban" className="text-xs">
                {t('financials.bankDialog.ibanLabel')}
              </Label>
              <Input
                id="iban"
                dir="ltr"
                value={formData.iban}
                onChange={(e) => setFormData((p) => ({ ...p, iban: e.target.value }))}
                placeholder={t('financials.bankDialog.ibanPlaceholder')}
                className="h-8 text-xs font-mono mt-1 uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="swiftBic" className="text-xs">
                {t('financials.bankDialog.swiftLabel')}
              </Label>
              <Input
                id="swiftBic"
                dir="ltr"
                value={formData.swiftBic}
                onChange={(e) => setFormData((p) => ({ ...p, swiftBic: e.target.value }))}
                placeholder={t('financials.bankDialog.swiftPlaceholder')}
                className="h-8 text-xs font-mono mt-1 uppercase"
              />
            </div>

            <div>
              <Label htmlFor="branchCode" className="text-xs">
                {t('financials.bankDialog.branchLabel')}
              </Label>
              <Input
                id="branchCode"
                dir="ltr"
                value={formData.branchCode}
                onChange={(e) => setFormData((p) => ({ ...p, branchCode: e.target.value }))}
                placeholder={t('financials.bankDialog.branchPlaceholder')}
                className="h-8 text-xs mt-1"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isPrimary"
              checked={formData.isPrimary}
              onChange={(e) => setFormData((p) => ({ ...p, isPrimary: e.target.checked }))}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
            />
            <Label htmlFor="isPrimary" className="text-xs font-medium cursor-pointer">
              {t('financials.bankDialog.isPrimaryCheckbox')}
            </Label>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={mutation.isPending}
            className="text-xs"
          >
            {t('common.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={
              mutation.isPending ||
              !formData.bankName.trim() ||
              !formData.accountHolder.trim() ||
              !formData.accountNumber.trim()
            }
            onClick={() => mutation.mutate()}
            className="text-xs"
          >
            {mutation.isPending ? t('common.saving') : t('financials.bankDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
