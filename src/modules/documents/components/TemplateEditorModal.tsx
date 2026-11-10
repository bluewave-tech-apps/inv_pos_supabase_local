/**
 * Invoice & Receipt Template Editor Modal
 * Feature: 010-transactions-management (US9: T066)
 */

import React, { useState } from 'react';
import { FileText } from 'lucide-react';

interface TemplateEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: {
    templateName: string;
    documentType: string;
    layoutFormat: 'A4' | 'A5' | 'THERMAL_80MM' | 'THERMAL_58MM';
    headerText?: string;
    footerText?: string;
    returnPolicyText?: string;
    showTaxBreakdown: boolean;
    showQrCode: boolean;
    isDefault: boolean;
  }) => Promise<void>;
}

export const TemplateEditorModal: React.FC<TemplateEditorModalProps> = ({
  isOpen,
  onClose,
  onSave,
}) => {
  const [templateName, setTemplateName] = useState('');
  const [documentType, setDocumentType] = useState('POS_INVOICE');
  const [layoutFormat, setLayoutFormat] = useState<'A4' | 'A5' | 'THERMAL_80MM' | 'THERMAL_58MM'>(
    'THERMAL_80MM'
  );
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [returnPolicyText, setReturnPolicyText] = useState('');
  const [showTaxBreakdown, setShowTaxBreakdown] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);
  const [isDefault, setIsDefault] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSave({
        templateName,
        documentType,
        layoutFormat,
        headerText: headerText || undefined,
        footerText: footerText || undefined,
        returnPolicyText: returnPolicyText || undefined,
        showTaxBreakdown,
        showQrCode,
        isDefault,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-600" />
            <h3 className="text-lg font-bold text-slate-900">Configure Document Print Template</h3>
          </div>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-800">
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Template Name</label>
            <input
              type="text"
              required
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="e.g. Standard 80mm Thermal POS Receipt"
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Document Type</label>
              <select
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              >
                <option value="POS_INVOICE">POS Receipt</option>
                <option value="SALES_INVOICE">Commercial Sales Invoice</option>
                <option value="SALES_RETURN">Sales Return Credit Note</option>
                <option value="PURCHASE_RETURN">Vendor Purchase Return</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Paper Format</label>
              <select
                value={layoutFormat}
                onChange={(e) => setLayoutFormat(e.target.value as any)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              >
                <option value="THERMAL_80MM">Thermal 80mm</option>
                <option value="THERMAL_58MM">Thermal 58mm</option>
                <option value="A4">Standard A4</option>
                <option value="A5">Half-Page A5</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Header Text</label>
            <input
              type="text"
              value={headerText}
              onChange={(e) => setHeaderText(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Return Policy Text</label>
            <input
              type="text"
              value={returnPolicyText}
              onChange={(e) => setReturnPolicyText(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Footer Text</label>
            <input
              type="text"
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-700">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showTaxBreakdown}
                onChange={(e) => setShowTaxBreakdown(e.target.checked)}
              />
              Show Tax Breakdown
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={showQrCode}
                onChange={(e) => setShowQrCode(e.target.checked)}
              />
              Show Verification QR
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
              />
              Default for Type
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save Template'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

