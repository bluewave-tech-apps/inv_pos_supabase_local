/**
 * Upload Statutory Compliance Document Dialog
 * Feature: 009-supplier-management (US6: T066)
 * @module modules/suppliers/components/profile/UploadDocumentDialog
 */

import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle, FileText, Upload } from 'lucide-react';
import { uploadSupplierDocumentServerFn } from '../../api/supplier-documents.api';
import { MAX_SUPPLIER_DOC_SIZE_BYTES } from '../../schemas/supplier-document.schema';
import type { DocumentType } from '../../types/supplier.types';
import { DatePicker } from '@/components/ui/date-picker';
import { formatLocaleNumber } from '@/lib/i18n/format';

interface UploadDocumentDialogProps {
  supplierId: string;
  isOpen: boolean;
  onClose: () => void;
}

const DOCUMENT_TYPE_VALUES: DocumentType[] = [
  'COMMERCIAL_REGISTRATION',
  'TAX_CARD',
  'TAX_CERTIFICATE',
  'QUALITY_CERTIFICATE',
  'IMPORT_LICENSE',
  'CONTRACT',
  'BANK_CERTIFICATE',
  'OTHER',
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

export const UploadDocumentDialog: React.FC<UploadDocumentDialogProps> = ({
  supplierId,
  isOpen,
  onClose,
}) => {
  const { t, i18n } = useTranslation('suppliers');
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [documentType, setDocumentType] = useState<DocumentType>('COMMERCIAL_REGISTRATION');
  const [documentNumber, setDocumentNumber] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [issueDate, setIssueDate] = useState('');
  const [expirationDate, setExpirationDate] = useState('');
  const [isMandatory, setIsMandatory] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setDocumentType('COMMERCIAL_REGISTRATION');
      setDocumentNumber('');
      setSelectedFile(null);
      setIssueDate('');
      setExpirationDate('');
      setIsMandatory(false);
      setNotes('');
    }
  }, [isOpen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_SUPPLIER_DOC_SIZE_BYTES) {
      const msg = t('documents.uploadDialog.fileTooLargeError');
      setErrorMsg(msg);
      toast.error(msg);
      setSelectedFile(null);
      e.target.value = '';
      return;
    }
    setErrorMsg(null);
    setSelectedFile(file);
  };

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      if (!selectedFile) {
        throw new Error(t('documents.uploadDialog.fileRequiredError'));
      }
      const fileBase64 = await readFileAsBase64(selectedFile);
      return await uploadSupplierDocumentServerFn({
        data: {
          supplierId,
          documentType,
          documentNumber: documentNumber.trim() || null,
          fileName: selectedFile.name,
          mimeType: selectedFile.type || 'application/pdf',
          fileSizeBytes: selectedFile.size,
          fileBase64,
          issueDate: issueDate || null,
          expirationDate: expirationDate || null,
          isMandatory,
          notes: notes.trim() || null,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-documents', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('documents.uploadDialog.successToast'));
      onClose();
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('documents.uploadDialog.failedError');
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span>{t('documents.uploadDialog.title')}</span>
          </DialogTitle>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-4 py-2">
          {/* Document Type */}
          <div>
            <Label className="text-xs">
              {t('documents.uploadDialog.typeLabel')} <span className="text-destructive">*</span>
            </Label>
            <Select
              value={documentType}
              onValueChange={(val: string) => setDocumentType(val as DocumentType)}
            >
              <SelectTrigger className="h-8 text-xs mt-1">
                <SelectValue placeholder={t('documents.uploadDialog.typePlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {DOCUMENT_TYPE_VALUES.map((value) => (
                  <SelectItem key={value} value={value} className="text-xs">
                    {t(`enums.documentType.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Reference Number & File */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="docNumber" className="text-xs">
                {t('documents.uploadDialog.docNumberLabel')}
              </Label>
              <Input
                id="docNumber"
                dir="ltr"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder={t('documents.uploadDialog.docNumberPlaceholder')}
                className="h-8 text-xs mt-1 font-mono"
              />
            </div>

            <div>
              <Label htmlFor="fileInput" className="text-xs">
                {t('documents.uploadDialog.fileLabel')} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="fileInput"
                type="file"
                accept=".pdf,image/*"
                onChange={handleFileChange}
                className="h-8 text-xs mt-1"
              />
              <span className="text-[10px] text-muted-foreground mt-1 block">
                {selectedFile
                  ? `${selectedFile.name} ${t('documents.sizeKb', {
                      size: formatLocaleNumber(
                        Math.max(1, Math.round(selectedFile.size / 1024)),
                        i18n.language
                      ),
                    })}`
                  : t('documents.uploadDialog.fileHint')}
              </span>
            </div>
          </div>

          {/* Issue & Expiration Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="issueDate" className="text-xs">
                {t('documents.uploadDialog.issueDateLabel')}
              </Label>
              <div className="mt-1">
                <DatePicker
                  id="issueDate"
                  value={issueDate}
                  onChange={setIssueDate}
                  allowClear
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="expDate" className="text-xs">
                {t('documents.uploadDialog.expirationDateLabel')}
              </Label>
              <div className="mt-1">
                <DatePicker
                  id="expDate"
                  value={expirationDate}
                  onChange={setExpirationDate}
                  allowClear
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <Label htmlFor="docNotes" className="text-xs">
              {t('documents.uploadDialog.notesLabel')}
            </Label>
            <Textarea
              id="docNotes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('documents.uploadDialog.notesPlaceholder')}
              className="mt-1 text-xs min-h-[60px]"
            />
          </div>

          {/* Mandatory Checkbox */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isMandatory"
              checked={isMandatory}
              onChange={(e) => setIsMandatory(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
            />
            <Label htmlFor="isMandatory" className="text-xs font-medium cursor-pointer">
              {t('documents.uploadDialog.isMandatoryLabel')}
            </Label>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={mutation.isPending}
            onClick={onClose}
            className="text-xs"
          >
            {t('common.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={mutation.isPending || !selectedFile}
            onClick={() => mutation.mutate()}
            className="text-xs gap-1.5"
          >
            <Upload className="h-3.5 w-3.5" />
            {mutation.isPending
              ? t('documents.uploadDialog.uploading')
              : t('documents.uploadDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
