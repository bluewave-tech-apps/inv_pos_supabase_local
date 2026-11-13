import React, { useState } from 'react'
import { Play, Plus, Trash2, CheckCircle2, XCircle, Gift } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { simulatePromotionsServerFn } from '../api/calculation.api'
import type { PromotionCalculationResult } from '../services/promotion-calculation.service'

export function PromotionSimulatorView() {
  const [branchId, setBranchId] = useState('1')
  const [channel, setChannel] = useState<'POS' | 'ONLINE_STORE' | 'MOBILE_APP' | 'DIRECT_SALES' | 'B2B_WHOLESALE'>('POS')
  const [customerGroupId, setCustomerGroupId] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [lines, setLines] = useState([
    { lineId: 'sim_1', inventoryItemId: '1', productId: '1', quantity: '2', unitPrice: '100.00' },
  ])
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<PromotionCalculationResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault()
    setRunning(true)
    setError(null)
    try {
      const res = await simulatePromotionsServerFn({
        data: {
          companyId: '1',
          branchId,
          channel,
          customerGroupId: customerGroupId || null,
          couponCodes: couponInput
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
          isSimulation: true,
          lines,
        },
      })
      setResult(res as PromotionCalculationResult)
    } catch (err: any) {
      setError(err?.message || 'Simulation failed')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="text-base">Dry-Run Promotion Simulator (Zero Side-Effects)</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRun} className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Branch ID</label>
                <Input value={branchId} onChange={(e) => setBranchId(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Channel</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as any)}
                  className="w-full h-9 rounded-md border bg-background px-2 text-xs"
                >
                  <option value="POS">POS</option>
                  <option value="ONLINE_STORE">ONLINE_STORE</option>
                  <option value="MOBILE_APP">MOBILE_APP</option>
                  <option value="DIRECT_SALES">DIRECT_SALES</option>
                  <option value="B2B_WHOLESALE">B2B_WHOLESALE</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Customer Group ID</label>
                <Input
                  value={customerGroupId}
                  onChange={(e) => setCustomerGroupId(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Coupons (comma separated)</label>
                <Input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="SAVE10, VIP20"
                  className="font-mono uppercase"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">Simulated Cart Lines</label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      {
                        lineId: `sim_${prev.length + 1}`,
                        inventoryItemId: String(prev.length + 1),
                        productId: String(prev.length + 1),
                        quantity: '1',
                        unitPrice: '50.00',
                      },
                    ])
                  }
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Line
                </Button>
              </div>

              {lines.map((line, idx) => (
                <div key={line.lineId} className="grid grid-cols-12 gap-2 items-center">
                  <Input
                    className="col-span-4 h-8 text-xs"
                    placeholder="Item ID"
                    value={line.inventoryItemId}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, inventoryItemId: e.target.value } : l))
                      )
                    }
                  />
                  <Input
                    className="col-span-3 h-8 text-xs"
                    type="number"
                    placeholder="Qty"
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l))
                      )
                    }
                  />
                  <Input
                    className="col-span-4 h-8 text-xs"
                    type="number"
                    placeholder="Unit Price"
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l))
                      )
                    }
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="col-span-1 h-8 p-0 text-destructive"
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    disabled={lines.length === 1}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <Button type="submit" className="w-full" disabled={running}>
              <Play className="w-4 h-4 mr-1.5" />
              {running ? 'Simulating...' : 'Run Simulation Preview'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="text-base">Simulation Output & Diagnostics</CardTitle>
        </CardHeader>
        <CardContent>
          {!result ? (
            <p className="text-sm text-muted-foreground">
              Configure cart lines and click Run Simulation Preview to inspect applied & rejected promotions without mutating stock or coupons.
            </p>
          ) : (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-md border p-3">
                  <div className="text-xs text-muted-foreground">Original Subtotal</div>
                  <div className="text-lg font-bold font-mono">${Number(result.originalSubtotal).toFixed(2)}</div>
                </div>
                <div className="rounded-md border p-3 text-emerald-700">
                  <div className="text-xs">Total Promo Discount</div>
                  <div className="text-lg font-bold font-mono">-${Number(result.totalDiscount).toFixed(2)}</div>
                </div>
                <div className="rounded-md border p-3 bg-primary/5">
                  <div className="text-xs text-muted-foreground">Final Net Total</div>
                  <div className="text-lg font-bold font-mono">${Number(result.finalNetTotal).toFixed(2)}</div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-xs uppercase text-muted-foreground mb-2">
                  Applied Promotions ({result.appliedPromotions.length})
                </h4>
                {result.appliedPromotions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No promotions applied.</p>
                ) : (
                  <div className="space-y-1.5">
                    {result.appliedPromotions.map((p) => (
                      <div key={p.promotionId} className="flex items-center justify-between rounded border p-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <Badge variant="outline">{p.code}</Badge>
                          <span className="font-medium">{p.name}</span>
                        </div>
                        <span className="font-mono font-semibold text-emerald-600">
                          -${Number(p.discountAmount).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {result.giftLines.length > 0 && (
                <div>
                  <h4 className="font-semibold text-xs uppercase text-muted-foreground mb-2">
                    Gift Items ({result.giftLines.length})
                  </h4>
                  <div className="space-y-1">
                    {result.giftLines.map((g, i) => (
                      <div key={i} className="flex items-center justify-between rounded border p-2 text-xs">
                        <span className="flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5 text-sky-600" />
                          Item #{g.giftInventoryItemId} × {Number(g.giftQuantity)}
                        </span>
                        <Badge variant={g.stockSufficient ? 'default' : 'destructive'}>
                          {g.stockSufficient ? `In stock (${g.stockAvailable})` : g.giftPolicyApplied}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h4 className="font-semibold text-xs uppercase text-muted-foreground mb-2">
                  Rejected Diagnostics ({result.rejectedPromotions.length})
                </h4>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {result.rejectedPromotions.map((r) => (
                    <div key={r.promotionId} className="flex items-start gap-2 rounded border p-2 text-xs text-muted-foreground">
                      <XCircle className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-medium text-foreground">{r.code}</span>: {r.reason}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

