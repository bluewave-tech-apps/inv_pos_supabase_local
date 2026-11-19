/**
 * Concurrency-Safe Document Sequence Service
 * Uses PostgreSQL advisory lock + atomic row-level UPDATE ... RETURNING
 * Guarantees zero duplicate numbers under 50+ simultaneous requests per branch (SC-007)
 * Feature: 010-transactions-management (T010)
 * @module modules/documents/services/document-sequence.service
 */

import { prisma } from '@/lib/db/prisma';
import type { Prisma } from '@/generated/prisma/client';
import type { UpsertDocumentSequenceInput } from '../schemas/document.schema';

const DEFAULT_PREFIXES: Record<string, string> = {
  SALES_INVOICE: 'INV',
  POS_INVOICE: 'POS',
  RECEIPT: 'RCP',
  SALES_ORDER: 'SO',
  SALES_RETURN: 'SRN',
  SALES_EXCHANGE: 'EXC',
  PURCHASE_RETURN: 'PRN',
  PAYMENT: 'PAY',
  CUSTOMER_PAYMENT: 'CPY',
  SUPPLIER_PAYMENT: 'SPY',
  REFUND: 'RFD',
  CREDIT_NOTE: 'CRN',
  STOCK_COUNT_PLAN: 'CNT-PLAN',
  STOCK_COUNT_SESSION: 'CNT-SESS',
  FULFILLMENT: 'FUL',
  PICKING_TASK: 'PCK',
  PACKAGE: 'PKG',
  SHIPMENT: 'SHP',
  QUALITY_INSPECTION: 'QCI',
};

export interface NextSequenceOptions {
  companyId: string | bigint;
  branchId?: string | bigint | null;
  terminalId?: string | null;
  documentType: string;
  prefix?: string;
  suffix?: string | null;
  paddingLength?: number;
  yearlyReset?: boolean;
}

export interface GeneratedSequenceResult {
  documentNumber: string;
  sequenceId: string;
  currentVal: string;
  prefix: string;
  year: number | null;
}

export class DocumentSequenceService {
  /**
   * Generate the next concurrency-safe document number and return just the formatted string
   */
  async nextNumber(
    options: NextSequenceOptions,
    tx?: Prisma.TransactionClient
  ): Promise<string> {
    const res = await this.generateDocumentNumber(options, tx);
    return res.documentNumber;
  }

  /**
   * Atomically increment and format the next document number with row-level lock
   */
  async generateDocumentNumber(
    options: NextSequenceOptions,
    tx?: Prisma.TransactionClient
  ): Promise<GeneratedSequenceResult> {
    const companyIdBigInt = BigInt(options.companyId);
    const branchIdBigInt = options.branchId ? BigInt(options.branchId) : null;
    const terminalId = options.terminalId || null;
    const docType = options.documentType.toUpperCase();
    const basePrefix = DEFAULT_PREFIXES[docType] || docType.slice(0, 3).toUpperCase();
    const scopeTag = terminalId
      ? `-${terminalId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`
      : branchIdBigInt
        ? `-B${branchIdBigInt.toString()}`
        : '';
    const defaultPrefix = (options.prefix || `${basePrefix}${scopeTag}`).slice(0, 20);
    const paddingLength = options.paddingLength ?? 6;
    const yearlyReset = options.yearlyReset ?? true;
    const currentYear = new Date().getFullYear();

    const executeAtomicIncrement = async (
      client: Prisma.TransactionClient
    ): Promise<GeneratedSequenceResult> => {
      const lockKey = `seq_${companyIdBigInt.toString()}_${branchIdBigInt?.toString() ?? 'NULL'}_${terminalId ?? 'NULL'}_${docType}`;

      // Acquire transaction-scoped advisory lock so concurrent initial inserts never collide
      await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      // Check for existing sequence row with FOR UPDATE lock
      const existingRows: Array<{
        id: bigint;
        prefix: string;
        suffix: string | null;
        current_val: bigint;
        padding_length: number;
        yearly_reset: boolean;
        last_reset_year: number | null;
      }> = await client.$queryRaw`
        SELECT id, prefix, suffix, current_val, padding_length, yearly_reset, last_reset_year
        FROM public.document_sequences
        WHERE company_id = ${companyIdBigInt}
          AND branch_id IS NOT DISTINCT FROM ${branchIdBigInt}
          AND terminal_id IS NOT DISTINCT FROM ${terminalId}
          AND document_type = ${docType}
        FOR UPDATE
      `;

      let row: {
        id: bigint;
        prefix: string;
        suffix: string | null;
        current_val: bigint;
        padding_length: number;
        yearly_reset: boolean;
        last_reset_year: number | null;
      };

      if (!existingRows || existingRows.length === 0) {
        const insertedRows: typeof existingRows = await client.$queryRaw`
          INSERT INTO public.document_sequences (
            company_id, branch_id, terminal_id, document_type,
            prefix, suffix, current_val, padding_length, yearly_reset, last_reset_year,
            created_at, updated_at
          )
          VALUES (
            ${companyIdBigInt}, ${branchIdBigInt}, ${terminalId}, ${docType},
            ${defaultPrefix}, ${options.suffix ?? null}, 1, ${paddingLength}, ${yearlyReset}, ${currentYear},
            now(), now()
          )
          RETURNING id, prefix, suffix, current_val, padding_length, yearly_reset, last_reset_year
        `;
        row = insertedRows[0];
      } else {
        const current = existingRows[0];
        const shouldReset =
          current.yearly_reset &&
          current.last_reset_year !== null &&
          current.last_reset_year !== currentYear;
        const nextVal = shouldReset ? 1n : BigInt(current.current_val) + 1n;

        const updatedRows: typeof existingRows = await client.$queryRaw`
          UPDATE public.document_sequences
          SET current_val = ${nextVal},
              last_reset_year = ${currentYear},
              updated_at = now()
          WHERE id = ${current.id}
          RETURNING id, prefix, suffix, current_val, padding_length, yearly_reset, last_reset_year
        `;
        row = updatedRows[0];
      }

      const padded = row.current_val.toString().padStart(row.padding_length, '0');
      const cleanPrefix = row.prefix.endsWith('-') ? row.prefix.slice(0, -1) : row.prefix;
      const yearSegment = row.yearly_reset ? `-${currentYear}` : '';
      const suffixSegment = row.suffix ? (row.suffix.startsWith('-') ? row.suffix : `-${row.suffix}`) : '';
      const documentNumber = `${cleanPrefix}${yearSegment}-${padded}${suffixSegment}`;

      return {
        documentNumber,
        sequenceId: row.id.toString(),
        currentVal: row.current_val.toString(),
        prefix: row.prefix,
        year: row.yearly_reset ? currentYear : null,
      };
    };

    if (tx) {
      return await executeAtomicIncrement(tx);
    }
    return await prisma.$transaction(async (innerTx) => {
      return await executeAtomicIncrement(innerTx);
    });
  }

  /**
   * List configured document sequences for a company
   */
  async listSequences(companyId: string | bigint) {
    const rows = await prisma.documentSequence.findMany({
      where: { companyId: BigInt(companyId) },
      include: {
        branch: { select: { id: true, name: true, branchCode: true } },
        terminal: { select: { id: true, name: true, terminalCode: true } },
      },
      orderBy: [{ documentType: 'asc' }, { id: 'asc' }],
    });

    return rows.map((r) => ({
      id: r.id.toString(),
      companyId: r.companyId.toString(),
      branchId: r.branchId ? r.branchId.toString() : null,
      branchName: r.branch?.name ?? 'All Branches',
      terminalId: r.terminalId,
      terminalCode: r.terminal?.terminalCode ?? null,
      documentType: r.documentType,
      prefix: r.prefix,
      suffix: r.suffix,
      currentVal: r.currentVal.toString(),
      paddingLength: r.paddingLength,
      yearlyReset: r.yearlyReset,
      lastResetYear: r.lastResetYear,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  /**
   * Create or update a document sequence configuration
   */
  async upsertSequence(input: UpsertDocumentSequenceInput & { companyId: string }) {
    const companyIdBigInt = BigInt(input.companyId);
    const branchIdBigInt = input.branchId ? BigInt(input.branchId) : null;
    const terminalId = input.terminalId || null;
    const docType = input.documentType.toUpperCase();

    if (input.id) {
      const updated = await prisma.documentSequence.update({
        where: { id: BigInt(input.id) },
        data: {
          prefix: input.prefix,
          suffix: input.suffix ?? null,
          paddingLength: input.paddingLength,
          yearlyReset: input.yearlyReset,
        },
      });
      return {
        id: updated.id.toString(),
        documentType: updated.documentType,
        prefix: updated.prefix,
        currentVal: updated.currentVal.toString(),
      };
    }

    const existing = await prisma.documentSequence.findFirst({
      where: {
        companyId: companyIdBigInt,
        branchId: branchIdBigInt,
        terminalId,
        documentType: docType,
      },
    });

    if (existing) {
      const updated = await prisma.documentSequence.update({
        where: { id: existing.id },
        data: {
          prefix: input.prefix,
          suffix: input.suffix ?? null,
          paddingLength: input.paddingLength,
          yearlyReset: input.yearlyReset,
        },
      });
      return {
        id: updated.id.toString(),
        documentType: updated.documentType,
        prefix: updated.prefix,
        currentVal: updated.currentVal.toString(),
      };
    }

    const created = await prisma.documentSequence.create({
      data: {
        companyId: companyIdBigInt,
        branchId: branchIdBigInt,
        terminalId,
        documentType: docType,
        prefix: input.prefix,
        suffix: input.suffix ?? null,
        paddingLength: input.paddingLength,
        yearlyReset: input.yearlyReset,
        lastResetYear: new Date().getFullYear(),
      },
    });

    return {
      id: created.id.toString(),
      documentType: created.documentType,
      prefix: created.prefix,
      currentVal: created.currentVal.toString(),
    };
  }
}

export const documentSequenceService = new DocumentSequenceService();

