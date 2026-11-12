/**
 * Scope Assignments Contract
 * Feature: 012-price-list-engine
 * @module specs/012-price-list-engine/contracts/assignments.contract
 */

import { z } from 'zod';

export const ScopeTypeEnum = z.enum([
  'CUSTOMER',
  'CUSTOMER_GROUP',
  'POS_TERMINAL',
  'STORE',
  'BRANCH',
  'SALES_CHANNEL',
  'COMPANY',
]);

export const CreateAssignmentRequestSchema = z.object({
  priceListId: z.string(),
  scopeType: ScopeTypeEnum,
  targetId: z.string().optional().nullable(),
  priority: z.number().int().default(1),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime().optional().nullable(),
  isActive: z.boolean().default(true),
}).refine(
  (data) => (data.scopeType === 'COMPANY' ? !data.targetId : !!data.targetId),
  {
    message: 'Target ID must be null for COMPANY scope and required for non-company scopes',
    path: ['targetId'],
  }
);

export const UpdateAssignmentRequestSchema = z.object({
  priority: z.number().int().optional(),
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const CheckAssignmentConflictRequestSchema = z.object({
  scopeType: ScopeTypeEnum,
  targetId: z.string().optional().nullable(),
  priority: z.number().int(),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime().optional().nullable(),
});

export const CheckAssignmentConflictResultSchema = z.object({
  hasConflict: z.boolean(),
  conflictingAssignments: z.array(
    z.object({
      id: z.string(),
      priceListId: z.string(),
      priceListCode: z.string(),
      priceListName: z.string(),
      scopeType: ScopeTypeEnum,
      targetId: z.string().optional().nullable(),
      priority: z.number().int(),
      validFrom: z.string().datetime(),
      validTo: z.string().datetime().optional().nullable(),
    })
  ),
  message: z.string(),
});

