/**
 * Stock Count Reports & Analytics Route View
 * Feature: 019-stock-count-management (T070)
 */

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getAccuracyReportServer,
  getShrinkageReportServer,
  getEmployeePerformanceReportServer,
  getPosLockImpactReportServer,
  exportReportCsvServer,
} from '@/modules/stock-count/api/count-reports.server';
import { AccuracyReportDashboard } from '@/modules/stock-count/components/reports/AccuracyReportDashboard';
import { PosLockImpactTable } from '@/modules/stock-count/components/reports/PosLockImpactTable';
import { EmployeePerformanceTable } from '@/modules/stock-count/components/reports/EmployeePerformanceTable';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { RotateCw, BarChart3, Target, Lock, Users, Download } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function CountReportsRoute() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('accuracy');

  const companyId = '1';

  // Accuracy query
  const {
    data: accuracyRes,
    isLoading: isAccuracyLoading,
    refetch: refetchAccuracy,
  } = useQuery({
    queryKey: ['stock-count', 'report-accuracy', companyId],
    queryFn: () => getAccuracyReportServer({ companyId }),
  });

  // Shrinkage query
  const {
    data: shrinkageRes,
    refetch: refetchShrinkage,
  } = useQuery({
    queryKey: ['stock-count', 'report-shrinkage', companyId],
    queryFn: () => getShrinkageReportServer({ companyId }),
  });

  // Employee query
  const {
    data: employeeRes,
    refetch: refetchEmployee,
  } = useQuery({
    queryKey: ['stock-count', 'report-employee', companyId],
    queryFn: () => getEmployeePerformanceReportServer({ companyId }),
  });

  // POS Lock query
  const {
    data: lockRes,
    refetch: refetchLock,
  } = useQuery({
    queryKey: ['stock-count', 'report-lock', companyId],
    queryFn: () => getPosLockImpactReportServer({ companyId }),
  });

  const handleExportCsv = async (type: 'ACCURACY' | 'SHRINKAGE') => {
    const res = await exportReportCsvServer(type, { companyId });
    if (res.success && res.csv) {
      const blob = new Blob([res.csv], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename || 'report.csv';
      a.click();
      window.URL.revokeObjectURL(url);
      toast({ title: 'Success', description: 'Report exported to CSV.' });
    } else {
      toast({ title: 'Export Failed', description: res.error, variant: 'destructive' });
    }
  };

  const handleRefreshAll = () => {
    refetchAccuracy();
    refetchShrinkage();
    refetchEmployee();
    refetchLock();
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-primary" />
            Stock Count Reports & Analytics
          </h1>
          <p className="text-sm text-muted-foreground">
            Inventory Accuracy Rates (IRA), shrinkage loss rankings, employee throughput, and operational freeze impact.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefreshAll}>
          <RotateCw className="w-4 h-4 mr-1.5" />
          Refresh
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="accuracy" className="flex items-center gap-1.5">
            <Target className="w-4 h-4" />
            Accuracy & Shrinkage
          </TabsTrigger>
          <TabsTrigger value="locks" className="flex items-center gap-1.5">
            <Lock className="w-4 h-4" />
            POS Lock Impact
          </TabsTrigger>
          <TabsTrigger value="performance" className="flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            Counter Performance
          </TabsTrigger>
        </TabsList>

        <TabsContent value="accuracy" className="space-y-4">
          <AccuracyReportDashboard
            accuracyData={accuracyRes?.success ? accuracyRes.data : null}
            shrinkageData={shrinkageRes?.success ? shrinkageRes.data : null}
            onExportCsv={() => handleExportCsv('ACCURACY')}
            isLoading={isAccuracyLoading}
          />
        </TabsContent>

        <TabsContent value="locks" className="space-y-4">
          <PosLockImpactTable data={lockRes?.success ? lockRes.data : null} />
        </TabsContent>

        <TabsContent value="performance" className="space-y-4">
          <EmployeePerformanceTable data={employeeRes?.success ? employeeRes.data : null} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
