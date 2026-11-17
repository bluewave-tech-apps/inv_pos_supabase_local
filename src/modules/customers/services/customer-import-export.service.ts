/**
 * Customer Bulk CSV Import & Formula-Safe Export Service
 * Feature: 018-customer-management (T059)
 */

import { prisma } from '@/lib/db/prisma';
import {
  CustomerListQuerySchema,
  ImportCustomersInputSchema,
  type CustomerListQuery,
  type ImportCustomersInput,
} from '../schemas/customer.schema';
import type {
  CustomerImportResultDto,
  CustomerImportRowResult,
} from '../types/customer.types';
import { parseCsvRows, sanitizeCsvCell } from '../utils/customer-normalizers';
import { CustomerDuplicateError } from './customer-duplicate.service';
import { customerService } from './customer.service';

export class CustomerImportExportService {
  /**
   * Imports Individual & Business customers from CSV respecting configured
   * duplicate policies, required fields, and auto-code generation.
   */
  async importCustomersCsv(
    companyId: string | bigint,
    rawInput: ImportCustomersInput,
    actorEmployeeId: string | bigint
  ): Promise<CustomerImportResultDto> {
    const input = ImportCustomersInputSchema.parse(rawInput);
    const cid = BigInt(String(companyId));
    const rows = parseCsvRows(input.csvContent);

    if (rows.length < 2) {
      throw new Error('CSV must contain a header row and at least one data row.');
    }

    const headers = rows[0].map((h) => h.trim().toLowerCase());
    const colIdx = (name: string) => headers.indexOf(name.toLowerCase());

    const groups = await prisma.customerGroup.findMany({
      where: { companyId: cid, isActive: true },
      select: { id: true, code: true },
    });
    const groupByCode = new Map(groups.map((g) => [g.code.toUpperCase(), g.id.toString()]));

    const results: CustomerImportRowResult[] = [];
    let createdCount = 0;
    let skippedCount = 0;
    let errorCount = 0;

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      const getVal = (col: string): string | undefined => {
        const idx = colIdx(col);
        return idx >= 0 && idx < cols.length ? cols[idx]?.trim() || undefined : undefined;
      };

      const rawType = (getVal('customer_type') || 'INDIVIDUAL').toUpperCase();
      const customerType = rawType === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL';
      const displayName =
        getVal('display_name') ||
        getVal('legal_name') ||
        [getVal('first_name'), getVal('last_name')].filter(Boolean).join(' ') ||
        '';
      const groupCode = getVal('group_code');
      const customerGroupId = groupCode
        ? groupByCode.get(groupCode.toUpperCase()) ?? null
        : null;

      try {
        const created = await customerService.createCustomer(
          cid,
          {
            customerType,
            displayName,
            customerCode: getVal('customer_code') ?? null,
            customerGroupId,
            phone: getVal('phone') ?? null,
            email: getVal('email') ?? null,
            taxNumber: getVal('tax_number') ?? null,
            source: 'IMPORT',
            notes: getVal('notes') ?? null,
            ...(customerType === 'INDIVIDUAL'
              ? {
                  individualDetails: {
                    firstName: getVal('first_name') || displayName.split(/\s+/)[0] || displayName,
                    lastName:
                      getVal('last_name') ||
                      displayName.split(/\s+/).slice(1).join(' ') ||
                      '-',
                    dateOfBirth: getVal('date_of_birth') ?? null,
                    nationalId: getVal('national_id') ?? null,
                  },
                }
              : {
                  businessDetails: {
                    legalName: getVal('legal_name') || displayName,
                    tradeName: getVal('trade_name') ?? null,
                    commercialRegistrationNumber: getVal('cr_number') ?? null,
                    businessType: getVal('business_type') ?? null,
                    website: getVal('website') ?? null,
                  },
                }),
          },
          actorEmployeeId
        );

        createdCount++;
        results.push({
          rowNumber: i + 1,
          status: 'CREATED',
          customerCode: created.customerCode,
          displayName: created.displayName,
        });
      } catch (err: any) {
        if (input.skipDuplicates && err instanceof CustomerDuplicateError) {
          skippedCount++;
          results.push({
            rowNumber: i + 1,
            status: 'SKIPPED',
            displayName,
            error: err.message,
          });
        } else {
          errorCount++;
          results.push({
            rowNumber: i + 1,
            status: 'ERROR',
            displayName,
            error: err?.message || 'Import validation failed',
          });
        }
      }
    }

    return {
      totalRows: rows.length - 1,
      createdCount,
      skippedCount,
      errorCount,
      rows: results,
    };
  }

  /**
   * Exports filtered customers to formula-injection-safe CSV.
   */
  async exportCustomersCsv(
    companyId: string | bigint,
    rawQuery?: Partial<CustomerListQuery>
  ): Promise<{ csv: string; filename: string; count: number }> {
    const query = CustomerListQuerySchema.parse({
      ...(rawQuery ?? {}),
      page: 1,
      pageSize: 100,
    });
    const pageData = await customerService.listCustomers(companyId, query);

    const header = [
      'customer_code',
      'customer_type',
      'display_name',
      'status',
      'approval_status',
      'phone',
      'email',
      'tax_number',
      'group_name',
      'credit_limit',
      'allow_credit_sales',
      'is_credit_hold',
      'source',
      'created_at',
    ];

    const lines = [header.map((h) => sanitizeCsvCell(h)).join(',')];
    for (const c of pageData.items) {
      lines.push(
        [
          c.customerCode,
          c.customerType,
          c.displayName,
          c.status,
          c.approvalStatus,
          c.phone ?? '',
          c.email ?? '',
          c.taxNumber ?? '',
          c.customerGroupName ?? '',
          c.creditLimit,
          c.allowCreditSales,
          c.isCreditHold,
          c.source,
          c.createdAt,
        ]
          .map((cell) => sanitizeCsvCell(cell))
          .join(',')
      );
    }

    return {
      csv: lines.join('\r\n'),
      filename: `customers-export-${new Date().toISOString().slice(0, 10)}.csv`,
      count: pageData.items.length,
    };
  }
}

export const customerImportExportService = new CustomerImportExportService();
