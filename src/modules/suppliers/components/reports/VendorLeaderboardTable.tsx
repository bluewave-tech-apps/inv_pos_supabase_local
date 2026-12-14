/**
 * Supplier Performance Leaderboard Table Component
 * Feature: 009-supplier-management (US10: T082)
 * @module modules/suppliers/components/reports/VendorLeaderboardTable
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '@/lib/i18n/format';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { Award, Trophy, Medal, ExternalLink, Download } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import type { SupplierPerformanceLeaderboardItemDTO } from '../../types/supplier.types';

interface VendorLeaderboardTableProps {
  topSuppliers: SupplierPerformanceLeaderboardItemDTO[];
  onExportCsv?: () => void;
  isExporting?: boolean;
}

export const VendorLeaderboardTable: React.FC<VendorLeaderboardTableProps> = ({
  topSuppliers,
  onExportCsv,
  isExporting,
}) => {
  const { t, i18n } = useTranslation('suppliers');

  const getRankBadge = (rank: number) => {
    if (rank === 1) {
      return (
        <span className="flex items-center justify-center w-6 h-6 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold text-xs">
          <Trophy className="h-3.5 w-3.5" />
        </span>
      );
    }
    if (rank === 2) {
      return (
        <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300 font-bold text-xs">
          <Medal className="h-3.5 w-3.5" />
        </span>
      );
    }
    if (rank === 3) {
      return (
        <span className="flex items-center justify-center w-6 h-6 rounded-full bg-amber-700/20 text-amber-800 dark:bg-amber-900/40 dark:text-amber-400 font-bold text-xs">
          <Medal className="h-3.5 w-3.5" />
        </span>
      );
    }
    return (
      <span className="flex items-center justify-center w-6 h-6 rounded-full bg-muted text-muted-foreground font-mono text-xs font-semibold">
        #{formatLocaleNumber(rank, i18n.language)}
      </span>
    );
  };

  const getGradeStyle = (grade: string) => {
    switch (grade) {
      case 'A':
        return 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200';
      case 'B':
        return 'text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400 border-blue-200';
      case 'C':
        return 'text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-400 border-amber-200';
      default:
        return 'text-rose-700 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-400 border-rose-200';
    }
  };

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
            <Award className="h-4 w-4 text-primary" />
            <span>{t('reports.leaderboardTitle')}</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {t('reports.leaderboard.subtitle')}
          </p>
        </div>

        {onExportCsv && (
          <Button
            variant="outline"
            size="sm"
            onClick={onExportCsv}
            disabled={isExporting}
            className="h-8 gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t('reports.exportLeaderboard')}</span>
          </Button>
        )}
      </CardHeader>

      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-[50px] text-xs">{t('reports.leaderboard.rank')}</TableHead>
              <TableHead className="text-xs">{t('reports.leaderboard.supplier')}</TableHead>
              <TableHead className="text-xs">{t('reports.leaderboard.category')}</TableHead>
              <TableHead className="text-xs">{t('reports.leaderboard.score')}</TableHead>
              <TableHead className="text-xs">{t('reports.leaderboard.grade')}</TableHead>
              <TableHead className="text-xs text-end">{t('reports.leaderboard.profile')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {topSuppliers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                  {t('reports.leaderboard.empty')}
                </TableCell>
              </TableRow>
            ) : (
              topSuppliers.map((item) => (
                <TableRow key={item.supplierId} className="hover:bg-muted/30">
                  <TableCell>{getRankBadge(item.rank)}</TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold text-foreground">
                        {item.supplierName}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {item.supplierCode}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.categoryName || t('reports.spendLedger.uncategorized')}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-black text-foreground">
                        {formatLocaleNumber(item.overallScore, i18n.language, {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}
                      </span>
                      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden hidden sm:block">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, item.overallScore))}%` }}
                        />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getGradeStyle(
                        item.grade
                      )}`}
                    >
                      {item.grade}
                    </span>
                  </TableCell>
                  <TableCell className="text-end">
                    <Button variant="ghost" size="sm" asChild className="h-7 text-xs gap-1">
                      <Link to="/suppliers/$supplierId" params={{ supplierId: item.supplierId }}>
                        <span>{t('reports.leaderboard.view')}</span>
                        <ExternalLink className="h-3 w-3 rtl:rotate-180" />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

