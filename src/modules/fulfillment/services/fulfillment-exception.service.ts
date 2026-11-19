/**
 * Fulfillment Exception Resolution Service
 * Feature: 020-fulfillment-shipment-management
 * Task: T055
 * @module modules/fulfillment/services/fulfillment-exception.service
 */

import { prisma } from '@/lib/db/prisma';
import {
  CreateFulfillmentExceptionSchema,
  ResolveFulfillmentExceptionSchema,
  CreateFulfillmentExceptionRequest,
  ResolveFulfillmentExceptionRequest,
} from '../schemas/delivery-pod-review.schema';

export class FulfillmentExceptionService {
  /**
   * Creates an operational fulfillment exception (e.g. damaged stock, delivery failure, shortage)
   */
  async createException(
    input: CreateFulfillmentExceptionRequest,
    reporterEmployeeId?: string
  ) {
    const validated = CreateFulfillmentExceptionSchema.parse(input);
    const companyIdBig = BigInt(validated.companyId);
    const fulfillmentIdBig = BigInt(validated.fulfillmentId);

    return await prisma.fulfillmentException.create({
      data: {
        companyId: companyIdBig,
        fulfillmentId: fulfillmentIdBig,
        exceptionType: validated.exceptionType,
        severity: validated.severity,
        status: 'OPEN',
        reportedByEmployeeId: reporterEmployeeId ? BigInt(reporterEmployeeId) : null,
        description: validated.description,
      },
      include: {
        fulfillment: true,
      },
    });
  }

  /**
   * Resolves an open fulfillment exception with resolution notes
   */
  async resolveException(
    input: ResolveFulfillmentExceptionRequest,
    resolverEmployeeId: string
  ) {
    const validated = ResolveFulfillmentExceptionSchema.parse(input);
    const exceptionIdBig = BigInt(validated.exceptionId);
    const companyIdBig = BigInt(validated.companyId);
    const resolverEmpIdBig = BigInt(resolverEmployeeId);

    const existing = await prisma.fulfillmentException.findFirst({
      where: { id: exceptionIdBig, companyId: companyIdBig },
    });

    if (!existing) {
      throw new Error(`Exception #${validated.exceptionId} not found.`);
    }

    return await prisma.fulfillmentException.update({
      where: { id: exceptionIdBig },
      data: {
        status: 'RESOLVED',
        resolutionNotes: validated.resolutionNotes,
        resolvedByEmployeeId: resolverEmpIdBig,
      },
    });
  }

  /**
   * Lists fulfillment exceptions with filters
   */
  async listExceptions(params: {
    companyId: string;
    fulfillmentId?: string;
    status?: any;
    exceptionType?: any;
    severity?: any;
    limit?: number;
    offset?: number;
  }) {
    const where: any = {
      companyId: BigInt(params.companyId),
    };

    if (params.fulfillmentId) {
      where.fulfillmentId = BigInt(params.fulfillmentId);
    }

    if (params.status) {
      where.status = params.status;
    }

    if (params.exceptionType) {
      where.exceptionType = params.exceptionType;
    }

    if (params.severity) {
      where.severity = params.severity;
    }

    const [total, items] = await Promise.all([
      prisma.fulfillmentException.count({ where }),
      prisma.fulfillmentException.findMany({
        where,
        include: {
          fulfillment: true,
          reportedByEmployee: true,
          resolvedByEmployee: true,
        },
        orderBy: { id: 'desc' },
        take: params.limit || 50,
        skip: params.offset || 0,
      }),
    ]);

    return { total, items };
  }
}

export const fulfillmentExceptionService = new FulfillmentExceptionService();
