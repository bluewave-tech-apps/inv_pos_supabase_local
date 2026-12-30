/**
 * Document Print Templates Route
 * Feature: 010-transactions-management (US9: T067)
 */

import { createFileRoute } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import {
  listInvoiceTemplatesServerFn,
  upsertInvoiceTemplateServerFn,
} from '@/modules/documents/api/documents.api';
import { TemplateEditorModal } from '@/modules/documents/components/TemplateEditorModal';

export const Route = createFileRoute('/documents/templates')({
  component: DocumentTemplatesPage,
});

function DocumentTemplatesPage() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const res = await listInvoiceTemplatesServerFn({ data: { companyId: '1' } });
      setTemplates(res);
    } catch (err) {
      console.error('Failed to load templates', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <FileText className="h-6 w-6 text-indigo-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Invoice & Receipt Print Templates</h1>
            <p className="text-sm text-muted-foreground">
              Multi-format layouts for Thermal 80mm, Thermal 58mm, A4, and A5 with reprint watermarking
            </p>
          </div>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" /> New Print Template
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Template Name</th>
              <th className="px-4 py-3">Document Type</th>
              <th className="px-4 py-3">Paper Format</th>
              <th className="px-4 py-3">Tax Breakdown</th>
              <th className="px-4 py-3">QR Code</th>
              <th className="px-4 py-3">Default</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Loading templates...
                </td>
              </tr>
            ) : templates.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  No custom print templates configured yet.
                </td>
              </tr>
            ) : (
              templates.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{t.templateName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{t.documentType}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                      {t.layoutFormat}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{t.showTaxBreakdown ? 'Yes' : 'No'}</td>
                  <td className="px-4 py-3 text-slate-600">{t.showQrCode ? 'Yes' : 'No'}</td>
                  <td className="px-4 py-3">
                    {t.isDefault && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        Default
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <TemplateEditorModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={async (payload) => {
          await upsertInvoiceTemplateServerFn({
            data: {
              companyId: '1',
              ...payload,
            },
          });
          await loadTemplates();
        }}
      />
    </div>
  );
}

