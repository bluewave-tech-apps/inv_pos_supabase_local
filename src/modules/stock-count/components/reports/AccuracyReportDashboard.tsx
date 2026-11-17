/**
 * Accuracy & Shrinkage Report Dashboard Component
 * Displays IRA metrics, session breakdowns, and top shrinkage loss rankings.
 * Feature: 019-stock-count-management (T068)
 */

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Target, TrendingDown, CheckCircle2, AlertTriangle, Download, ArrowDownRight } from 'lucide-react';

interface AccuracyReportData {
  overallIra: string;
  totalLinesCounted: number;
  perfectMatchLines: number;
  discrepancyLinesCount: number;
  totalDiscrepancyValue: string;
  totalNetVarianceValue: string;
  sessionBreakdowns: Array<{
    sessionId: string;
    sessionNumber: string;
    name: string;
    warehouseName: string;
    countType: string;
    totalLines: number;
    matchedLines: number;
    accuracyRate: string;
    discrepancyValue: string;
  }>;
}

interface ShrinkageReportData {
  totalShrinkageValue: string;
  itemsCount: number;
  items: Array<{
    inventoryItemId: string;
    itemCode: string;
    productName: string;
    variantName: string;
    shortageQuantity: string;
    totalLossValue: string;
    incidentsCount: number;
  }>;
}

interface AccuracyReportDashboardProps {
  accuracyData?: AccuracyReportData | null;
  shrinkageData?: ShrinkageReportData | null;
  onExportCsv?: () => void;
  isLoading?: boolean;
}

export function AccuracyReportDashboard({
  accuracyData,
  shrinkageData,
  onExportCsv,
  isLoading = false,
}: AccuracyReportDashboardProps) {
  if (!accuracyData) return null;

  const iraNum = parseFloat(accuracyData.overallIra);
  const isHealthy = iraNum >= 95;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Inventory Accuracy (IRA)</CardTitle>
            <Target className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold font-mono ${isHealthy ? 'text-emerald-600' : 'text-amber-600'}`}>
              {accuracyData.overallIra}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {accuracyData.perfectMatchLines} / {accuracyData.totalLinesCounted} exact match lines
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Discrepancy Lines</CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-amber-600">
              {accuracyData.discrepancyLinesCount}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Lines requiring review or recount
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Gross Discrepancy</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-red-600">
              {accuracyData.totalDiscrepancyValue}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Absolute sum of all inventory variances
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Shrinkage Loss</CardTitle>
            <ArrowDownRight className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-red-700">
              {shrinkageData?.totalShrinkageValue ?? '0.0000'}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Net unrecovered stock shortages
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Session Accuracy Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-primary" />
              Count Session Accuracy Breakdown
            </CardTitle>
            <CardDescription>
              Inventory Record Accuracy rates across completed count sessions.
            </CardDescription>
          </div>
          {onExportCsv && (
            <Button variant="outline" size="sm" onClick={onExportCsv}>
              <Download className="w-4 h-4 mr-1.5" />
              Export CSV
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Session #</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead>Count Type</TableHead>
                <TableHead className="text-right">Total Lines</TableHead>
                <TableHead className="text-right">Matches</TableHead>
                <TableHead className="text-right">Accuracy Rate</TableHead>
                <TableHead className="text-right">Discrepancy Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accuracyData.sessionBreakdowns.map((s) => (
                <TableRow key={s.sessionId}>
                  <TableCell className="font-mono font-medium text-xs">{s.sessionNumber}</TableCell>
                  <TableCell className="text-sm">{s.name}</TableCell>
                  <TableCell className="text-xs">{s.warehouseName}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{s.countType}</Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">{s.totalLines}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{s.matchedLines}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">
                    <span
                      className={
                        parseFloat(s.accuracyRate) >= 95
                          ? 'text-emerald-600'
                          : 'text-amber-600'
                      }
                    >
                      {s.accuracyRate}%
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {s.discrepancyValue}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Shrinkage Item Rankings */}
      {shrinkageData && shrinkageData.items.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingDown className="w-5 h-5 text-red-600" />
              Top Shrinkage & Loss Ranking
            </CardTitle>
            <CardDescription>
              Products with highest unrecovered financial loss across physical counting cycles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rank</TableHead>
                  <TableHead>Item Code</TableHead>
                  <TableHead>Product / Variant</TableHead>
                  <TableHead className="text-right">Shortage Qty</TableHead>
                  <TableHead className="text-right">Loss Value</TableHead>
                  <TableHead className="text-right">Incidents</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shrinkageData.items.slice(0, 10).map((item, idx) => (
                  <TableRow key={item.inventoryItemId}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      #{idx + 1}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium">
                      {item.itemCode}
                    </TableCell>
                    <TableCell>
                      <span className="font-medium text-sm block">{item.productName}</span>
                      <span className="text-xs text-muted-foreground">{item.variantName}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-red-600">
                      -{item.shortageQuantity}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-sm text-red-600">
                      {item.totalLossValue}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      <Badge variant="outline">{item.incidentsCount}x</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
