/**
 * Employee Performance Table Component
 * Displays count accuracy, speed, and volume per counter.
 * Feature: 019-stock-count-management (T069)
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
import { Users, BarChart2 } from 'lucide-react';

interface EmployeePerformanceItem {
  employeeId: string;
  employeeNumber: string;
  fullName: string;
  totalEntries: number;
  totalUnitsCounted: string;
}

interface EmployeePerformanceTableProps {
  data?: EmployeePerformanceItem[] | null;
}

export function EmployeePerformanceTable({ data }: EmployeePerformanceTableProps) {
  if (!data || data.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Users className="w-5 h-5 text-primary" />
          Counter Performance & Productivity
        </CardTitle>
        <CardDescription>
          Total scans, items logged, and throughput volume by counting staff.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee #</TableHead>
              <TableHead>Counter Name</TableHead>
              <TableHead className="text-right">Total Entries Logged</TableHead>
              <TableHead className="text-right">Total Units Counted</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((emp) => (
              <TableRow key={emp.employeeId}>
                <TableCell className="font-mono text-xs font-medium">
                  {emp.employeeNumber}
                </TableCell>
                <TableCell className="font-medium text-sm">
                  {emp.fullName}
                </TableCell>
                <TableCell className="text-right font-mono text-sm">
                  {emp.totalEntries}
                </TableCell>
                <TableCell className="text-right font-mono font-semibold text-sm">
                  {emp.totalUnitsCounted}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
