/**
 * Pricing Diagnostic Trace Card Component
 * Feature: 012-price-list-engine (US7: T067)
 *
 * Visualizes the decision steps of the Pricing Resolution Engine:
 * Scope Specificity -> Effective Version -> Item Resolution -> Volume Tiers -> Final Price.
 */

import React from 'react'
import { useTranslation } from 'react-i18next'
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  Clock,
  Sparkles,
  Layers,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react'
import type { PricingSimulationResult } from '../services/pricing-preview.service'

interface PricingDiagnosticCardProps {
  simulation: PricingSimulationResult | null
}

export const PricingDiagnosticCard: React.FC<PricingDiagnosticCardProps> = ({ simulation }) => {
  const { t } = useTranslation('pricing')

  if (!simulation) {
    return (
      <Card className="border-dashed">
        <CardContent className="py-12 text-center text-muted-foreground text-xs">
          {t('diagnostics.emptyInstruction')}
        </CardContent>
      </Card>
    )
  }

  const { resolutionResult, diagnosticSteps, evaluatedCandidateAssignments, executionDurationMs } =
    simulation

  const isResolved = resolutionResult.status === 'RESOLVED'
  const isConflict = resolutionResult.status === 'CONFLICT'

  return (
    <div className="space-y-4">
      {/* Top Result Banner */}
      <Card className="border-s-4 border-s-primary shadow-sm">
        <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge
                variant={isResolved ? 'default' : isConflict ? 'destructive' : 'secondary'}
                className="text-xs"
              >
                {resolutionResult.status}
              </Badge>
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" /> {t('diagnostics.resolvedInMs', { ms: executionDurationMs })}
              </span>
            </div>

            <div className="mt-2">
              <div className="text-2xl font-bold font-mono text-primary">
                ${Number(resolutionResult.finalUnitPrice).toFixed(4)}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {t('diagnostics.priceListLabel')}{' '}
                <span className="font-semibold text-foreground">
                  {resolutionResult.priceListCode || t('common.none')}
                </span>{' '}
                • {t('diagnostics.sourceLabel')}{' '}
                <span className="font-semibold text-foreground">
                  {resolutionResult.priceSource || t('common.notAvailable')}
                </span>
              </div>
            </div>
          </div>

          {resolutionResult.snapshot && (
            <div className="p-2.5 bg-muted/40 rounded-lg border text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1 text-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> {t('diagnostics.snapshotReady')}
              </div>
              <div className="text-[11px] text-muted-foreground font-mono">
                {t('diagnostics.snapshotDetails', {
                  base: resolutionResult.snapshot.baseUnitPrice,
                  qty: resolutionResult.snapshot.pricingQuantity,
                })}
              </div>
              <div className="text-[10px] text-muted-foreground">
                {t('diagnostics.snapshotScope', {
                  scope: resolutionResult.snapshot.appliedScope?.scopeType
                    ? t(`scopes.${resolutionResult.snapshot.appliedScope.scopeType}`, {
                        defaultValue: resolutionResult.snapshot.appliedScope.scopeType,
                      })
                    : '',
                  rank: resolutionResult.snapshot.appliedScope?.specificityRank,
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Decision Steps Trace */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3 border-b">
          <CardTitle className="text-sm flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            {t('diagnostics.traceTitle')}
          </CardTitle>
          <CardDescription className="text-xs">
            {t('diagnostics.traceDesc')}
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-4 space-y-3">
          {diagnosticSteps.map((step, idx) => {
            const isPassed = step.status === 'PASSED'
            const isFailed = step.status === 'FAILED'

            return (
              <div
                key={idx}
                className="flex items-start gap-3 p-2.5 rounded-md border bg-card text-xs"
              >
                <div className="mt-0.5">
                  {isPassed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : isFailed ? (
                    <XCircle className="h-4 w-4 text-destructive" />
                  ) : (
                    <HelpCircle className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>

                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">
                      {t('diagnostics.stepLabel', { number: step.stepNumber, name: step.stepName })}
                    </span>
                    <Badge variant="outline" className="text-[10px] px-1 py-0 h-4">
                      {step.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground mt-0.5">{step.description}</p>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* Candidate Assignments Evaluation */}
      {evaluatedCandidateAssignments.length > 0 && (
        <Card className="shadow-sm">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-sm">{t('diagnostics.candidatesTitle')}</CardTitle>
            <CardDescription className="text-xs">
              {t('diagnostics.candidatesDesc')}
            </CardDescription>
          </CardHeader>

          <CardContent className="p-0">
            <table className="w-full text-xs">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="p-2.5 text-start">{t('diagnostics.colScopeType')}</th>
                  <th className="p-2.5 text-start">{t('diagnostics.colPriceList')}</th>
                  <th className="p-2.5 text-center">{t('diagnostics.colRank')}</th>
                  <th className="p-2.5 text-center">{t('diagnostics.colPriority')}</th>
                  <th className="p-2.5 text-end">{t('diagnostics.colOutcome')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {evaluatedCandidateAssignments.map((ca, idx) => (
                  <tr
                    key={idx}
                    className={ca.selected ? 'bg-primary/5 font-medium' : 'text-muted-foreground'}
                  >
                    <td className="p-2.5">
                      <Badge variant="secondary" className="text-[10px]">
                        {t(`scopes.${ca.scopeType}`, { defaultValue: ca.scopeType })}
                      </Badge>
                    </td>
                    <td className="p-2.5">
                      <span className="text-foreground">{ca.priceListCode}</span>
                      <div className="text-[10px] text-muted-foreground">{ca.priceListName}</div>
                    </td>
                    <td className="p-2.5 text-center font-mono">{ca.specificityRank}</td>
                    <td className="p-2.5 text-center font-mono">{ca.priority}</td>
                    <td className="p-2.5 text-end">
                      {ca.selected ? (
                        <Badge className="text-[10px] bg-emerald-600 text-white">
                          {t('diagnostics.winnerBadge')}
                        </Badge>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {ca.rejectionReason || t('diagnostics.excluded')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
