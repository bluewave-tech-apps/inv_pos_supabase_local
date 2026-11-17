/**
 * Customer Analytics & Reports Service
 * Feature: 018-customer-management (T059)
 */

import Decimal from 'decimal.js';
import { prisma } from '@/lib/db/prisma';
import type { CustomerReportsSummaryDto } from '../types/customer.types';

export class CustomerReportsService {
  async getSummaryReport(companyId: string | bigint): Promise<CustomerReportsSummaryDto> {
    const cid = BigInt(String(companyId));

    const [
      customers,
      groups,
      creditProfiles,
      openInvoices,
    ] = await Promise.all([
      prisma.customer.findMany({
        where: { companyId: cid },
        select: {
          id: true,
          customerType: true,
          status: true,
          approvalStatus: true,
          source: true,
          customerGroupId: true,
          allowCreditSales: true,
          creditLimit: true,
          createdAt: true,
        },
      }),
      prisma.customerGroup.findMany({
        where: { companyId: cid },
        select: { id: true, name: true },
      }),
      prisma.customerCreditProfile.findMany({
        where: { companyId: cid },
        select: {
          allowCreditSales: true,
          creditLimit: true,
          isCreditHold: true,
        },
      }),
      prisma.salesInvoice.findMany({
        where: {
          companyId: cid,
          status: 'POSTED',
          paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] },
          outstandingAmount: { gt: 0 },
        },
        select: {
          outstandingAmount: true,
          dueDate: true,
        },
      }),
    ]);

    const groupNameMap = new Map(groups.map((g) => [g.id.toString(), g.name]));
    const byGroupCounts = new Map<string, number>();
    const bySourceCounts = new Map<string, number>();
    const signupsByDate = new Map<string, number>();

    let activeCustomers = 0;
    let inactiveCustomers = 0;
    let blockedCustomers = 0;
    let mergedCustomers = 0;
    let pendingApprovals = 0;
    let individualCount = 0;
    let businessCount = 0;

    const thirtyDaysAgo = Date.now() - 30 * 86400 * 1000;

    for (const c of customers) {
      if (c.status === 'ACTIVE') activeCustomers++;
      else if (c.status === 'INACTIVE') inactiveCustomers++;
      else if (c.status === 'BLOCKED') blockedCustomers++;
      else if (c.status === 'MERGED') mergedCustomers++;

      if (c.approvalStatus === 'PENDING') pendingApprovals++;
      if (c.customerType === 'INDIVIDUAL') individualCount++;
      else businessCount++;

      const gKey = c.customerGroupId ? c.customerGroupId.toString() : 'UNASSIGNED';
      byGroupCounts.set(gKey, (byGroupCounts.get(gKey) ?? 0) + 1);

      bySourceCounts.set(c.source, (bySourceCounts.get(c.source) ?? 0) + 1);

      if (c.createdAt.getTime() >= thirtyDaysAgo) {
        const dKey = c.createdAt.toISOString().slice(0, 10);
        signupsByDate.set(dKey, (signupsByDate.get(dKey) ?? 0) + 1);
      }
    }

    let totalCreditLimit = new Decimal(0);
    let creditEnabledCount = 0;
    let creditHoldCount = 0;
    for (const cp of creditProfiles) {
      if (cp.allowCreditSales) creditEnabledCount++;
      if (cp.isCreditHold) creditHoldCount++;
      totalCreditLimit = totalCreditLimit.plus(cp.creditLimit.toString());
    }

    let totalOutstanding = new Decimal(0);
    let totalOverdue = new Decimal(0);
    const nowMs = Date.now();
    for (const inv of openInvoices) {
      totalOutstanding = totalOutstanding.plus(inv.outstandingAmount.toString());
      if (inv.dueDate && inv.dueDate.getTime() < nowMs) {
        totalOverdue = totalOverdue.plus(inv.outstandingAmount.toString());
      }
    }

    return {
      totalCustomers: customers.length,
      activeCustomers,
      inactiveCustomers,
      blockedCustomers,
      mergedCustomers,
      pendingApprovals,
      individualCount,
      businessCount,
      creditEnabledCount,
      creditHoldCount,
      byGroup: Array.from(byGroupCounts.entries()).map(([gid, count]) => ({
        groupId: gid === 'UNASSIGNED' ? null : gid,
        groupName: gid === 'UNASSIGNED' ? 'Unassigned' : groupNameMap.get(gid) ?? `Group #${gid}`,
        customerCount: count,
      })),
      bySource: Array.from(bySourceCounts.entries()).map(([source, count]) => ({
        source,
        customerCount: count,
      })),
      recentSignups: Array.from(signupsByDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count })),
      creditOverview: {
        totalCreditLimit: totalCreditLimit.toFixed(4),
        totalOutstanding: totalOutstanding.toFixed(4),
        totalOverdue: totalOverdue.toFixed(4),
      },
    };
  }
}

export const customerReportsService = new CustomerReportsService();
