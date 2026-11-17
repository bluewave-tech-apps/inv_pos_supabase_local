/**
 * Visual Document Lineage Tree Component
 * Feature: 010-transactions-management (US10: T072)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { GitBranch, FileCheck2 } from 'lucide-react';
import type { DocumentLineageNode } from '../types/transactions.types';

interface DocumentLineageTreeProps {
  root: DocumentLineageNode | null;
}

const LineageNodeItem: React.FC<{ node: DocumentLineageNode; depth?: number }> = ({
  node,
  depth = 0,
}) => {
  return (
    <div className="space-y-2" style={{ marginLeft: depth * 24 }}>
      <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111622] p-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <FileCheck2 className="h-4 w-4 text-indigo-600 dark:text-amber-400" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                {node.documentNumber}
              </span>
              <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                {node.documentType}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  node.status === 'REVERSED' || node.status === 'CANCELLED'
                    ? 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400'
                    : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {node.status}
              </span>
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500">
              {new Date(node.timestamp).toLocaleString()}
            </div>
          </div>
        </div>
        {node.amount && (
          <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">
            ${Number(node.amount).toFixed(2)}
          </div>
        )}
      </div>

      {node.children && node.children.length > 0 && (
        <div className="space-y-2 border-l-2 border-indigo-100 dark:border-amber-500/20 pl-3">
          {node.children.map((child, idx) => (
            <LineageNodeItem
              key={`${child.documentType}-${child.documentId}-${idx}`}
              node={child}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const DocumentLineageTree: React.FC<DocumentLineageTreeProps> = ({ root }) => {
  const { t } = useTranslation();

  if (!root) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1420] p-6 text-center text-sm text-slate-400 dark:text-slate-500">
        {t('transactions.selectLineagePrompt')}
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0f1420] p-5">
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <GitBranch className="h-5 w-5 text-indigo-600 dark:text-amber-400" />
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          {t('transactions.lineageTitle')}
        </h3>
      </div>
      <LineageNodeItem node={root} />
    </div>
  );
};

