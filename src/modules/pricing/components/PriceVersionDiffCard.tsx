/**
 * Price Version Diff Card Component
 * Feature: 012-price-list-engine (US7: T068)
 *
 * Side-by-side comparative inspection between two Price List Versions.
 */

import React, { useState } from 'react'
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { GitCompare, ArrowRight } from 'lucide-react'
import { compareVersionsServerFn } from '../api/pricing-resolution.api'
import type { VersionComparisonResult } from '../services/pricing-preview.service'

interface PriceVersionDiffCardProps {
  availableVersions: Array<{ id: string; versionNumber: number; status: string }>
}

export const PriceVersionDiffCard: React.FC<PriceVersionDiffCardProps> = ({
  availableVersions,
}) => {
  const [versionAId, setVersionAId] = useState(availableVersions[0]?.id || '')
  const [versionBId, setVersionBId] = useState(
    availableVersions[1]?.id || availableVersions[0]?.id || ''
  )
  const [comparison, setComparison] = useState<VersionComparisonResult | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCompare = async () => {
    if (!versionAId || !versionBId) return
    setIsLoading(true)
    setError(null)
    try {
      const res = await compareVersionsServerFn({
        data: {
          versionAId,
          versionBId,
        },
      })
      setComparison(res)
    } catch (err: any) {
      setError(err?.message || 'Failed to compare versions.')
    } finally {
      setIsLoading(false)
    }
  }

  const modifiedCount = comparison?.itemsDiff.filter((i) => i.changeType === 'MODIFIED').length || 0
  const addedCount = comparison?.itemsDiff.filter((i) => i.changeType === 'ADDED').length || 0
  const removedCount = comparison?.itemsDiff.filter((i) => i.changeType === 'REMOVED').length || 0

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3 border-b">
        <div className="flex items-center gap-2">
          <GitCompare className="h-5 w-5 text-primary" />
          <CardTitle className="text-base">Side-by-Side Version Diff</CardTitle>
        </div>
        <CardDescription className="text-xs">
          Audit price adjustments, introductions, and deletions between two price list versions.
        </CardDescription>

        <div className="flex flex-wrap items-center gap-3 pt-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Version A:</span>
            <select
              value={versionAId}
              onChange={(e) => setVersionAId(e.target.value)}
              className="h-8 rounded-md border bg-background px-2 text-xs"
            >
              {availableVersions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber} ({v.status})
                </option>
              ))}
            </select>
          </div>

          <ArrowRight className="h-4 w-4 text-muted-foreground hidden sm:block" />

          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Version B:</span>
            <select
              value={versionBId}
              onChange={(e) => setVersionBId(e.target.value)}
              className="h-8 rounded-md border bg-background px-2 text-xs"
            >
              {availableVersions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber} ({v.status})
                </option>
              ))}
            </select>
          </div>

          <Button
            size="sm"
            onClick={handleCompare}
            disabled={isLoading || !versionAId || !versionBId}
            className="h-8 text-xs"
          >
            {isLoading ? 'Comparing...' : 'Compare Versions'}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        {error && (
          <div className="p-2.5 rounded bg-destructive/10 text-destructive text-xs mb-3">
            {error}
          </div>
        )}

        {comparison ? (
          <div className="space-y-4">
            {/* Stats summary */}
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-2 rounded border bg-amber-500/10">
                <span className="text-muted-foreground block text-[10px]">Modified Prices</span>
                <span className="text-base font-bold text-amber-600">{modifiedCount}</span>
              </div>
              <div className="p-2 rounded border bg-emerald-500/10">
                <span className="text-muted-foreground block text-[10px]">New Additions</span>
                <span className="text-base font-bold text-emerald-600">{addedCount}</span>
              </div>
              <div className="p-2 rounded border bg-destructive/10">
                <span className="text-muted-foreground block text-[10px]">Removed Items</span>
                <span className="text-base font-bold text-destructive">{removedCount}</span>
              </div>
            </div>

            {/* Diff Table */}
            <div className="border rounded-md overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">Item / Variant</th>
                    <th className="p-2.5 text-right">v{comparison.versionANumber}</th>
                    <th className="p-2.5 text-right">v{comparison.versionBNumber}</th>
                    <th className="p-2.5 text-right">Variance</th>
                    <th className="p-2.5 text-right">% Change</th>
                    <th className="p-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {comparison.itemsDiff.map((item, idx) => {
                    const diffNum = item.priceDiff ? Number(item.priceDiff) : 0
                    return (
                      <tr key={idx} className="hover:bg-muted/30">
                        <td className="p-2.5">
                          <div className="font-medium text-foreground">{item.productName}</div>
                          {item.variantName && (
                            <div className="text-[10px] text-muted-foreground">
                              Variant: {item.variantName}
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 text-right text-muted-foreground font-mono">
                          {item.oldUnitPrice ? `$${Number(item.oldUnitPrice).toFixed(2)}` : '—'}
                        </td>
                        <td className="p-2.5 text-right font-medium font-mono">
                          {item.newUnitPrice ? `$${Number(item.newUnitPrice).toFixed(2)}` : '—'}
                        </td>
                        <td
                          className={`p-2.5 text-right font-mono font-semibold ${
                            diffNum > 0
                              ? 'text-amber-600'
                              : diffNum < 0
                              ? 'text-emerald-600'
                              : 'text-muted-foreground'
                          }`}
                        >
                          {diffNum > 0 ? '+' : ''}
                          {item.priceDiff ? `$${diffNum.toFixed(2)}` : '—'}
                        </td>
                        <td className="p-2.5 text-right font-mono text-muted-foreground">
                          {item.percentChange ? `${item.percentChange}%` : '—'}
                        </td>
                        <td className="p-2.5 text-center">
                          <Badge
                            variant={
                              item.changeType === 'MODIFIED'
                                ? 'default'
                                : item.changeType === 'ADDED'
                                ? 'secondary'
                                : item.changeType === 'REMOVED'
                                ? 'destructive'
                                : 'outline'
                            }
                            className="text-[10px] px-1 py-0"
                          >
                            {item.changeType}
                          </Badge>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Select two versions above and click &quot;Compare Versions&quot; to review pricing variance.
          </div>
        )}
      </CardContent>
    </Card>
  )
}
