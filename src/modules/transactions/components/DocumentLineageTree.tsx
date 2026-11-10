/**
 * Visual Document Lineage Tree Component
 * Feature: 010-transactions-management (US10: T072)
 */

import React from 'react';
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
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <FileCheck2 className="h-4 w-4 text-indigo-600" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900">
                {node.documentNumber}
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                {node.documentType}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  node.status === 'REVERSED'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {node.status}
              </span>
            </div>
            <div className="text-xs text-slate-400">
              {new Date(node.timestamp).toLocaleString()}
            </div>
          </div>
        </div>
        {node.amount && (
          <div className="font-mono text-sm font-bold text-slate-900">
            ${Number(node.amount).toFixed(2)}
          </div>
        )}
      </div>

      {node.children && node.children.length > 0 && (
        <div className="space-y-2 border-l-2 border-indigo-100 pl-3">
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
  if (!root) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
        Select a transaction document to inspect its full lifecycle lineage tree.
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-5">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <GitBranch className="h-5 w-5 text-indigo-600" />
        <h3 className="text-base font-bold text-slate-900">
          Chronological Document Lineage Tree
        </h3>
      </div>
      <LineageNodeItem node={root} />
    </div>
  );
};

