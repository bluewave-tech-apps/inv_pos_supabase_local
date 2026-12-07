/**
 * Store Audit History Tab UI Component
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  History,
  User,
  Clock,
  ShieldCheck,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  FileCode,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getStoreAuditHistoryServerFn } from '../api/stores.server'

export interface StoreAuditHistoryTabProps {
  storeId: string
}

export const StoreAuditHistoryTab: React.FC<StoreAuditHistoryTabProps> = ({ storeId }) => {
  const { t, i18n } = useTranslation('stores')
  const isAr = i18n.language?.startsWith('ar')
  const [logs, setLogs] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [expandedLogIds, setExpandedLogIds] = useState<Set<string>>(new Set())

  const loadAuditHistory = async () => {
    setIsLoading(true)
    try {
      const data = await getStoreAuditHistoryServerFn({ data: storeId })
      setLogs(Array.isArray(data) ? data : [])
    } catch {
      setLogs([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadAuditHistory()
  }, [storeId])

  const toggleExpand = (logId: string) => {
    setExpandedLogIds((prev) => {
      const next = new Set(prev)
      if (next.has(logId)) {
        next.delete(logId)
      } else {
        next.add(logId)
      }
      return next
    })
  }

  const getEventBadge = (eventType: string) => {
    if (eventType.includes('CREATED') || eventType.includes('ASSIGNED')) {
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
    }
    if (eventType.includes('DEACTIVATED') || eventType.includes('REJECTED')) {
      return 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
    }
    if (eventType.includes('DEFAULT')) {
      return 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
    }
    return 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
  }

  if (isLoading) {
    return (
      <div className="p-12 text-center text-xs text-zinc-500">
        <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-zinc-400" />
        {t('auditUi.loading')}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <History className="h-4 w-4 text-purple-600" />
            {t('audit.title')}
          </h3>
          <p className="text-xs text-zinc-500">
            {t('auditUi.subtitle')}
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          onClick={loadAuditHistory}
          disabled={isLoading}
          className="h-8 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 me-1 ${isLoading ? 'animate-spin' : ''}`} />
          {t('audit.refresh')}
        </Button>
      </div>

      {logs.length === 0 ? (
        <div className="p-12 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-xl bg-zinc-50/50 dark:bg-zinc-900/50">
          <History className="h-8 w-8 text-zinc-400 mx-auto mb-2" />
          <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {t('auditUi.emptyTitle')}
          </h4>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
            {t('auditUi.emptySubtitle')}
          </p>
        </div>
      ) : (
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-900 shadow-sm divide-y divide-zinc-200 dark:divide-zinc-800">
          {logs.map((log) => {
            const isExpanded = expandedLogIds.has(log.id.toString())
            const hasPayload = log.oldValues || log.newValues

            return (
              <div
                key={log.id}
                className="p-4 hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30 transition-colors"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div className="flex items-start md:items-center gap-3">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getEventBadge(
                        log.eventType
                      )}`}
                    >
                      {log.eventType}
                    </span>

                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {log.reason || t('auditUi.defaultReason')}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-[11px] text-zinc-500">
                    <div className="flex items-center gap-1">
                      <User className="h-3.5 w-3.5 text-zinc-400" />
                      <span>
                        {log.actorEmployee
                          ? `${log.actorEmployee.firstName} ${log.actorEmployee.lastName}`
                          : t('auditUi.systemActor')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-zinc-400" />
                      <span>{new Date(log.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-US')}</span>
                    </div>

                    {hasPayload && (
                      <button
                        onClick={() => toggleExpand(log.id.toString())}
                        className="flex items-center gap-0.5 text-purple-600 hover:text-purple-700 font-semibold"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            {t('audit.hideDiff')}
                          </>
                        ) : (
                          <>
                            <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                            {t('audit.viewDiff')}
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded JSON diff */}
                {isExpanded && hasPayload && (
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs">
                    {log.oldValues && (
                      <div className="bg-zinc-50 dark:bg-zinc-800/60 rounded-lg p-3">
                        <span className="font-semibold text-[11px] text-zinc-500 uppercase tracking-wider block mb-1">
                          {t('auditUi.previousState')}
                        </span>
                        <pre className="text-[10px] font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto">
                          {JSON.stringify(log.oldValues, null, 2)}
                        </pre>
                      </div>
                    )}

                    {log.newValues && (
                      <div className="bg-purple-50/50 dark:bg-purple-950/20 rounded-lg p-3 border border-purple-100 dark:border-purple-900/40">
                        <span className="font-semibold text-[11px] text-purple-700 dark:text-purple-300 uppercase tracking-wider block mb-1">
                          {t('auditUi.updatedState')}
                        </span>
                        <pre className="text-[10px] font-mono text-purple-900 dark:text-purple-200 overflow-x-auto">
                          {JSON.stringify(log.newValues, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

