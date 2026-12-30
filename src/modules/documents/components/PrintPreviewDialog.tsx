/**
 * Print Preview Dialog Component (with Reprint Watermark Indicator)
 * Feature: 010-transactions-management (US9: T066)
 */

import React from 'react';
import { Printer, CopyCheck } from 'lucide-react';

interface PrintPreviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  renderedDoc: {
    documentNumber: string;
    layoutFormat: string;
    pageWidth: string;
    isReprint: boolean;
    copyCount: number;
    watermarkText: string | null;
    html: string;
  } | null;
  onConfirmPrint?: () => void;
}

export const PrintPreviewDialog: React.FC<PrintPreviewDialogProps> = ({
  isOpen,
  onClose,
  renderedDoc,
  onConfirmPrint,
}) => {
  if (!isOpen || !renderedDoc) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-indigo-600" />
            <h3 className="text-lg font-bold text-slate-900">
              Print Preview — {renderedDoc.documentNumber} ({renderedDoc.layoutFormat})
            </h3>
          </div>
          {renderedDoc.isReprint && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              <CopyCheck className="h-3.5 w-3.5" />
              {renderedDoc.watermarkText || 'COPY / REPRINT'} (Copy #{renderedDoc.copyCount})
            </span>
          )}
        </div>

        <div className="relative max-h-96 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-6">
          {renderedDoc.isReprint && (
            <div className="pointer-events-none mb-3 rounded border border-amber-300 bg-amber-50/90 py-1.5 text-center font-mono text-xs font-extrabold tracking-widest text-amber-800">
              *** COPY / REPRINT — NOT AN ORIGINAL TAX RECEIPT ***
            </div>
          )}
          <iframe
            sandbox=""
            title="Document Print Preview"
            srcDoc={renderedDoc.html}
            className="mx-auto h-[520px] w-full rounded border bg-white shadow-sm"
          />
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-lg border px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            onClick={() => {
              onConfirmPrint?.();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Printer className="h-4 w-4" /> Send to Printer
          </button>
        </div>
      </div>
    </div>
  );
};

