/**
 * Supplier Evaluation & Scorecard Master Profile Tab
 * Feature: 009-supplier-management (US8: T076)
 * @module modules/suppliers/components/profile/SupplierEvaluationTab
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Plus,
  XCircle,
} from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import {
  approveEvaluationServerFn,
  calculateAutomatedScorecardServerFn,
  listSupplierEvaluationsServerFn,
  saveAutomatedScorecardServerFn,
} from '../../api/supplier-evaluations.api'
import type {
  AutomatedScorecardResultDTO,
  SupplierDetailDTO,
  SupplierEvaluationDTO,
} from '../../types/supplier.types'
import { ManualEvaluationDialog } from './ManualEvaluationDialog'
import { ScorecardSummaryCard } from './ScorecardSummaryCard'

interface SupplierEvaluationTabProps {
  supplier: SupplierDetailDTO
}

export const SupplierEvaluationTab: React.FC<SupplierEvaluationTabProps> = ({ supplier }) => {
  const { t, i18n } = useTranslation('suppliers')
  const { hasPermission } = useAuthorization()
  const canManage = hasPermission('suppliers.evaluation.manage')
  const queryClient = useQueryClient()
  const [isManualDialogOpen, setIsManualDialogOpen] = useState(false)
  const [expandedEvalId, setExpandedEvalId] = useState<string | null>(null)

  const [periodStart, setPeriodStart] = useState('')
  const [periodEnd, setPeriodEnd] = useState('')

  useEffect(() => {
    const today = new Date()
    const ninetyDaysAgo = new Date(today)
    ninetyDaysAgo.setDate(today.getDate() - 90)
    setPeriodStart(ninetyDaysAgo.toISOString().split('T')[0])
    setPeriodEnd(today.toISOString().split('T')[0])
  }, [])

  // Query: Automated Scorecard
  const {
    data: scorecard,
    isLoading: isScorecardLoading,
    refetch: refetchScorecard,
  } = useQuery({
    queryKey: ['supplier-scorecard', supplier.id, periodStart, periodEnd],
    queryFn: async () => {
      return (await calculateAutomatedScorecardServerFn({
        data: {
          supplierId: supplier.id,
          periodStart,
          periodEnd,
        },
      })) as AutomatedScorecardResultDTO
    },
    enabled: Boolean(periodStart && periodEnd),
  })

  // Query: Historical Evaluations
  const { data: evaluations = [], isLoading: isEvalsLoading } = useQuery({
    queryKey: ['supplier-evaluations', supplier.id],
    queryFn: async () => {
      return (await listSupplierEvaluationsServerFn({
        data: supplier.id,
      })) as SupplierEvaluationDTO[]
    },
  })

  // Mutation: Save automated scorecard as evaluation
  const saveAutomatedMutation = useMutation({
    mutationFn: async () => {
      return await saveAutomatedScorecardServerFn({
        data: {
          supplierId: supplier.id,
          periodStart,
          periodEnd,
        },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-evaluations', supplier.id] })
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplier.id] })
      toast.success(t('evaluation.savedToast'))
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('evaluation.saveFailedError'),
      )
    },
  })

  // Mutation: Approve or reject evaluation
  const decisionMutation = useMutation({
    mutationFn: async ({
      evaluationId,
      decision,
    }: {
      evaluationId: string
      decision: 'APPROVED' | 'REJECTED'
    }) => {
      return await approveEvaluationServerFn({
        data: {
          evaluationId,
          decision,
        },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-evaluations', supplier.id] })
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplier.id] })
      toast.success(t('evaluation.decisionToast'))
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error && err.message ? err.message : t('evaluation.decisionFailedError'),
      )
    },
  })

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            {t('evaluation.approved')}
          </span>
        )
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
            <XCircle className="h-3 w-3" />
            {t('evaluation.rejected')}
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">
            <AlertCircle className="h-3 w-3" />
            {t('evaluation.draftReview')}
          </span>
        )
    }
  }

  const getGradeClass = (grade: string) => {
    switch (grade) {
      case 'A':
        return 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200'
      case 'B':
        return 'text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400 border-blue-200'
      case 'C':
        return 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200'
      default:
        return 'text-rose-600 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-400 border-rose-200'
    }
  }

  const formatScore = (val: number) =>
    formatLocaleNumber(val, i18n.language, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })

  return (
    <div className="space-y-6">
      {/* 1. Automated Scorecard Summary Card */}
      <ScorecardSummaryCard
        scorecard={scorecard || null}
        isLoading={isScorecardLoading || saveAutomatedMutation.isPending}
        onRefresh={() => refetchScorecard()}
        onSaveAsEvaluation={
          canManage && scorecard && !scorecard.isInsufficientHistory
            ? () => saveAutomatedMutation.mutate()
            : undefined
        }
      />

      {/* 2. Historical Periodic Evaluations */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" />
              <span>{t('evaluation.historyTitle')}</span>
            </CardTitle>
            <p className="text-xs text-muted-foreground">{t('evaluation.historySubtitle')}</p>
          </div>
          {canManage && (
            <Button size="sm" onClick={() => setIsManualDialogOpen(true)} className="h-8 gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              <span className="text-xs">{t('evaluation.newManualEval')}</span>
            </Button>
          )}
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[40px]"></TableHead>
                <TableHead className="text-xs">{t('evaluation.colPeriod')}</TableHead>
                <TableHead className="text-xs">{t('evaluation.colType')}</TableHead>
                <TableHead className="text-xs">{t('evaluation.colScoreGrade')}</TableHead>
                <TableHead className="text-xs">{t('evaluation.colEvaluator')}</TableHead>
                <TableHead className="text-xs">{t('evaluation.colStatus')}</TableHead>
                <TableHead className="text-xs text-end">{t('evaluation.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isEvalsLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                    {t('evaluation.loading')}
                  </TableCell>
                </TableRow>
              ) : evaluations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-sm text-muted-foreground">
                    {t('evaluation.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                evaluations.map((ev) => {
                  const isExpanded = expandedEvalId === ev.id
                  return (
                    <React.Fragment key={ev.id}>
                      <TableRow className="hover:bg-muted/30">
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => setExpandedEvalId(isExpanded ? null : ev.id)}
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                            )}
                          </Button>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {formatLocaleDate(ev.periodStart, i18n.language)} —{' '}
                          {formatLocaleDate(ev.periodEnd, i18n.language)}
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-medium px-2 py-0.5 rounded bg-muted">
                            {t(`enums.evaluationType.${ev.evaluationType}`, {
                              defaultValue: ev.evaluationType,
                            })}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span dir="ltr" className="font-mono font-bold text-xs inline-block">
                              {t('evaluation.manualDialog.projectedScoreValue', {
                                score: formatScore(ev.overallScore),
                              })}
                            </span>
                            <span
                              dir="ltr"
                              className={`text-[11px] font-bold px-1.5 py-0.5 rounded border inline-block ${getGradeClass(
                                ev.grade,
                              )}`}
                            >
                              {ev.grade}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {ev.evaluatorEmployeeName || t('evaluation.automatedEngine')}
                        </TableCell>
                        <TableCell>{getStatusBadge(ev.status)}</TableCell>
                        <TableCell className="text-end">
                          {canManage && ev.status === 'DRAFT' && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                onClick={() =>
                                  decisionMutation.mutate({
                                    evaluationId: ev.id,
                                    decision: 'APPROVED',
                                  })
                                }
                                disabled={decisionMutation.isPending}
                              >
                                {t('evaluation.approve')}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                onClick={() =>
                                  decisionMutation.mutate({
                                    evaluationId: ev.id,
                                    decision: 'REJECTED',
                                  })
                                }
                                disabled={decisionMutation.isPending}
                              >
                                {t('evaluation.reject')}
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>

                      {/* Expanded Criteria Breakdown */}
                      {isExpanded && (
                        <TableRow className="bg-muted/10 hover:bg-muted/10">
                          <TableCell colSpan={7} className="p-4">
                            <div className="space-y-3">
                              {ev.notes && (
                                <p className="text-xs text-muted-foreground italic bg-background p-2.5 rounded border border-border/60">
                                  &ldquo;{ev.notes}&rdquo;
                                </p>
                              )}
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {ev.items.map((item) => (
                                  <div
                                    key={item.id}
                                    className="p-2.5 rounded border bg-card text-xs space-y-1"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="font-semibold text-foreground">
                                        {item.criterionName}
                                      </span>
                                      <div
                                        dir="ltr"
                                        className="flex items-center gap-1.5 font-mono"
                                      >
                                        <span className="text-muted-foreground">
                                          ({formatLocaleNumber(item.weightPercent, i18n.language)}%)
                                        </span>
                                        <span className="font-bold text-primary">
                                          {t('evaluation.manualDialog.projectedScoreValue', {
                                            score: formatScore(item.actualScore),
                                          })}
                                        </span>
                                      </div>
                                    </div>
                                    {item.commentary && (
                                      <p className="text-[11px] text-muted-foreground">
                                        {item.commentary}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Manual Evaluation Dialog */}
      <ManualEvaluationDialog
        supplierId={supplier.id}
        isOpen={isManualDialogOpen}
        onClose={() => setIsManualDialogOpen(false)}
      />
    </div>
  )
}
