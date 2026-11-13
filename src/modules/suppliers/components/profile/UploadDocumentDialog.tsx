/**
 * Upload Statutory Compliance Document Dialog
 * Feature: 009-supplier-management (US6: T066)
 * @module modules/suppliers/components/profile/UploadDocumentDialog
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle, FileText, Upload } from 'lucide-react';
import { recordSupplierDocumentUploadServerFn } from '../../api/supplier-documents.api';
import type { DocumentType } from '../../types/supplier.types';
import { DatePicker } from '@/components/ui/date-picker';

interface UploadDocumentDialogProps {
  supplierId: string;
  isOpen: boolean;
  onClose: () => void;
}

const DOCUMENT_TYPES: Array<{ value: DocumentType; label: string }> = [
  { value: 'COMMERCIAL_REGISTRATION', label: 'Commercial Registration (CR)' },
  { value: 'TAX_CARD', label: 'Tax Identification Card' },
  { value: 'TAX_CERTIFICATE', label: 'VAT / Tax Compliance Certificate' },
  { value: 'QUALITY_CERTIFICATE', label: 'Quality / ISO Certificate' },
  { value: 'IMPORT_LICENSE', label: 'Customs Import License' },
  { value: 'CONTRACT', label: 'Master Procurement Agreement' },
  { value: 'BANK_CERTIFICATE', label: 'Official Bank Account Confirmation' },
  { value: 'OTHER', label: 'Other Regulatory Document' },
];

export const UploadDocumentDialog: React.FC<UploadDocumentDialogProps> = ({
  supplierId,
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [documentType, setDocumentType] = useState<DocumentType>('COMMERCIAL_REGISTRATION');
  const [documentNumber, setDocumentNumber] = useState('');
  const [fileName, setFileName] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expirationDate, setExpirationDate] = useState('');
  const [isMandatory, setIsMandatory] = useState(false);
  const [notes, setNotes] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      const generatedFileKey = `suppliers/${supplierId}/${Date.now()}_${fileName || 'document.pdf'}`;
      return await recordSupplierDocumentUploadServerFn({
        data: {
          supplierId,
          documentType,
          documentNumber: documentNumber.trim() || null,
          fileKey: generatedFileKey,
          fileName: fileName.trim() || 'document.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 1048576,
          issueDate: issueDate || null,
          expirationDate: expirationDate || null,
          isMandatory,
          notes: notes.trim() || null,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-documents', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] });
      onClose();
    },
    onError: (err: any) => {
      setErrorMsg(err.message || 'Failed to upload compliance document');
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span>Upload Statutory Compliance Document</span>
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
              Document Classification <span className="text-destructive">*</span>
            </Label>
            <Select
              value={documentType}
              onValueChange={(val: string) => setDocumentType(val as DocumentType)}
            >
              <SelectTrigger className="h-8 text-xs mt-1">
                <SelectValue placeholder="Select Document Type" />
              </SelectTrigger>
              <SelectContent>
                {DOCUMENT_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value} className="text-xs">
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Reference Number & File Name */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="docNumber" className="text-xs">
                Official Document / Certificate #
              </Label>
              <Input
                id="docNumber"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="e.g. CR-101009982"
                className="h-8 text-xs mt-1 font-mono"
              />
            </div>

            <div>
              <Label htmlFor="fileInput" className="text-xs">
                File Attachment (PDF / Image) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="fileInput"
                type="file"
                onChange={handleFileChange}
                className="h-8 text-xs mt-1"
              />
            </div>
          </div>

          {/* Issue & Expiration Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="issueDate" className="text-xs">
                Issue Date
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
                Expiration Date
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

          {/* Mandatory Checkbox */}
          <div className="flex items-center space-x-2 pt-1">
            <input
              type="checkbox"
              id="isMandatory"
              checked={isMandatory}
              onChange={(e) => setIsMandatory(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
            />
            <Label htmlFor="isMandatory" className="text-xs font-medium cursor-pointer">
              Mark as Mandatory Document (Blocks PO creation upon expiration)
            </Label>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={mutation.isPending || (!fileName && !documentNumber)}
            onClick={() => mutation.mutate()}
            className="text-xs gap-1.5"
          >
            <Upload className="h-3.5 w-3.5" />
            {mutation.isPending ? 'Uploading...' : 'Save & Upload'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
