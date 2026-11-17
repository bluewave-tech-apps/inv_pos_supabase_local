/**
 * API & Event Contracts: Customer Credit Management & Domain Events
 * Feature: 018-customer-management
 * Endpoints:
 *   GET    /api/customers/:id/credit-profile
 *   PATCH  /api/customers/:id/credit-profile
 *   POST   /api/customers/:id/credit-profile/approve
 *   POST   /api/customers/:id/credit-profile/hold
 *   POST   /api/customers/:id/credit-profile/release
 */

import { z } from 'zod';

export const UpdateCreditProfileInputSchema = z.object({
  allowCreditSales: z.boolean(),
  creditLimit: z.string().refine((v) => Number(v) >= 0, 'Credit limit cannot be negative'),
  currencyId: z.number().int().positive(),
  paymentTerms: z.string().trim().max(100).optional().nullable(),
  paymentTermsDays: z.number().int().min(0).max(365).default(30),
  gracePeriodDays: z.number().int().min(0).max(180).default(5),
  maxOverdueDaysAllowed: z.number().int().min(0).max(365).default(15),
  effectiveFrom: z.string().datetime().optional().nullable(),
  effectiveTo: z.string().datetime().optional().nullable(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const CreditHoldInputSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const CreditReleaseInputSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const CreditExposureViewSchema = z.object({
  customerId: z.string(),
  allowCreditSales: z.boolean(),
  creditLimit: z.string(),
  currencyCode: z.string(),
  paymentTerms: z.string().nullable(),
  paymentTermsDays: z.number().int(),
  outstandingBalance: z.string(), // authoritative from Finance / SalesInvoice
  committedOrdersTotal: z.string(),
  totalExposure: z.string(),
  availableCredit: z.string(),
  overdueBalance: z.string(),
  overdueInvoicesCount: z.number().int(),
  maxOverdueDays: z.number().int(),
  isCreditHold: z.boolean(),
  creditHoldReason: z.string().nullable(),
  approvalStatus: z.enum(['NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED']),
  pendingCreditLimit: z.string().nullable(),
});

export const CustomerDomainEventTypes = [
  'customer.created',
  'customer.updated',
  'customer.approved',
  'customer.rejected',
  'customer.blocked',
  'customer.unblocked',
  'customer.group_changed',
  'customer.address_added',
  'customer.credit_limit_changed',
  'customer.credit_hold',
  'customer.credit_released',
  'customer.duplicate_detected',
  'customer.merged',
] as const;

export type CustomerDomainEventType = (typeof CustomerDomainEventTypes)[number];
