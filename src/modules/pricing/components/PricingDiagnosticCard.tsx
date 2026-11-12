/**
 * Pricing Diagnostic Trace Card Component
 * Feature: 012-price-list-engine (US7: T067)
 *
 * Visualizes the decision steps of the Pricing Resolution Engine:
 * Scope Specificity -> Effective Version -> Item Resolution -> Volume Tiers -> Final Price.
 */

import React from 'react'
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
  if (!simulation) {
    return (
      <Card className="border-dashed">
        <CardContent className="py-12 text-center text-muted-foreground text-xs">
          Run a simulation from the form above to inspect the step-by-step resolution trace.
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
      <Card className="border-l-4 border-l-primary shadow-sm">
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
                <Clock className="h-3 w-3" /> Resolved in {executionDurationMs}ms
              </span>
            </div>

            <div className="mt-2">
              <div className="text-2xl font-bold font-mono text-primary">
                ${Number(resolutionResult.finalUnitPrice).toFixed(4)}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Price List: <span className="font-semibold text-foreground">{resolutionResult.priceListCode || 'None'}</span>{' '}
                • Source: <span className="font-semibold text-foreground">{resolutionResult.priceSource || 'N/A'}</span>
              </div>
            </div>
          </div>

          {resolutionResult.snapshot && (
            <div className="p-2.5 bg-muted/40 rounded-lg border text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1 text-foreground">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Immutable Snapshot Ready
              </div>
              <div className="text-[11px] text-muted-foreground font-mono">
                Base: ${resolutionResult.snapshot.baseUnitPrice} | Effective Qty:{' '}
                {resolutionResult.snapshot.pricingQuantity}
              </div>
              <div className="text-[10px] text-muted-foreground">
                Scope: {resolutionResult.snapshot.appliedScope?.scopeType} (Rank{' '}
                {resolutionResult.snapshot.appliedScope?.specificityRank})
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
            Decision Engine Step Trace
          </CardTitle>
          <CardDescription className="text-xs">
            Chronological audit of resolution checkpoints and decision gates.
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
                      Step {step.stepNumber}: {step.stepName}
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
            <CardTitle className="text-sm">Candidate Price List Scopes Evaluated</CardTitle>
            <CardDescription className="text-xs">
              Specificity ranking hierarchy (Customer 700 → Company 100) and tie-breaking.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-0">
            <table className="w-full text-xs">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="p-2.5 text-left">Scope Type</th>
                  <th className="p-2.5 text-left">Price List</th>
                  <th className="p-2.5 text-center">Rank</th>
                  <th className="p-2.5 text-center">Priority</th>
                  <th className="p-2.5 text-right">Outcome</th>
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
                        {ca.scopeType}
                      </Badge>
                    </td>
                    <td className="p-2.5">
                      <span className="text-foreground">{ca.priceListCode}</span>
                      <div className="text-[10px] text-muted-foreground">{ca.priceListName}</div>
                    </td>
                    <td className="p-2.5 text-center font-mono">{ca.specificityRank}</td>
                    <td className="p-2.5 text-center font-mono">{ca.priority}</td>
                    <td className="p-2.5 text-right">
                      {ca.selected ? (
                        <Badge className="text-[10px] bg-emerald-600 text-white">Winner</Badge>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {ca.rejectionReason || 'Excluded'}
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
