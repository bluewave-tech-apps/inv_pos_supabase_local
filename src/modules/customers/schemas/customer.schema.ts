import { z } from 'zod';

export const CustomerTypeSchema = z.enum(['INDIVIDUAL', 'BUSINESS']);
export const CustomerStatusSchema = z.enum(['ACTIVE', 'INACTIVE', 'BLOCKED', 'MERGED']);
export const CustomerApprovalStatusSchema = z.enum([
  'NOT_REQUIRED',
  'PENDING',
  'APPROVED',
  'REJECTED',
]);
export const CustomerSourceSchema = z.enum([
  'MANUAL',
  'POS',
  'ONLINE',
  'PHONE',
  'IMPORT',
  'API',
]);
export const DuplicatePolicySchema = z.enum(['DISABLED', 'WARNING', 'BLOCK']);

export const IndividualDetailsInputSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .optional()
    .nullable()
    .or(z.literal('')),
  nationalId: z.string().trim().max(60).optional().nullable(),
});

export const BusinessDetailsInputSchema = z.object({
  legalName: z.string().trim().min(1, 'Legal name is required').max(200),
  tradeName: z.string().trim().max(200).optional().nullable(),
  commercialRegistrationNumber: z.string().trim().max(100).optional().nullable(),
  businessType: z.string().trim().max(80).optional().nullable(),
  website: z
    .string()
    .trim()
    .url('Invalid website URL')
    .max(255)
    .optional()
    .nullable()
    .or(z.literal('')),
});

export const DuplicateOverrideSchema = z.object({
  confirmed: z.boolean(),
  reason: z.string().trim().min(3, 'Override reason must be at least 3 characters').max(500),
});

export const CreateCustomerInputSchema = z
  .object({
    customerType: CustomerTypeSchema,
    displayName: z.string().trim().min(1, 'Display name is required').max(150),
    customerCode: z.string().trim().max(50).optional().nullable(),
    customerGroupId: z.string().optional().nullable(),
    phone: z.string().trim().max(30).optional().nullable(),
    email: z
      .string()
      .trim()
      .email('Invalid email address')
      .max(150)
      .optional()
      .nullable()
      .or(z.literal('')),
    taxNumber: z.string().trim().max(50).optional().nullable(),
    source: CustomerSourceSchema.default('MANUAL'),
    notes: z.string().max(2000).optional().nullable(),
    tagIds: z.array(z.string()).optional(),
    individualDetails: IndividualDetailsInputSchema.optional().nullable(),
    businessDetails: BusinessDetailsInputSchema.optional().nullable(),
    duplicateOverride: DuplicateOverrideSchema.optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.customerType === 'INDIVIDUAL') {
      if (!val.individualDetails) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Individual customer details (first and last name) are required',
          path: ['individualDetails'],
        });
      }
      if (val.businessDetails) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Business details cannot be provided for an Individual customer',
          path: ['businessDetails'],
        });
      }
    } else if (val.customerType === 'BUSINESS') {
      if (!val.businessDetails) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Business customer details (legal name) are required',
          path: ['businessDetails'],
        });
      }
      if (val.individualDetails) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Individual details cannot be provided for a Business customer',
          path: ['individualDetails'],
        });
      }
    }
  });

export const UpdateCustomerInputSchema = z.object({
  displayName: z.string().trim().min(1).max(150).optional(),
  customerGroupId: z.string().optional().nullable(),
  groupChangeReason: z.string().trim().max(500).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .max(150)
    .optional()
    .nullable()
    .or(z.literal('')),
  taxNumber: z.string().trim().max(50).optional().nullable(),
  source: CustomerSourceSchema.optional(),
  notes: z.string().max(2000).optional().nullable(),
  tagIds: z.array(z.string()).optional(),
  individualDetails: IndividualDetailsInputSchema.partial().optional().nullable(),
  businessDetails: BusinessDetailsInputSchema.partial().optional().nullable(),
  duplicateOverride: DuplicateOverrideSchema.optional().nullable(),
});

export const CustomerListQuerySchema = z.object({
  search: z.string().trim().optional(),
  customerType: CustomerTypeSchema.optional(),
  status: CustomerStatusSchema.optional(),
  approvalStatus: CustomerApprovalStatusSchema.optional(),
  customerGroupId: z.string().optional(),
  tagId: z.string().optional(),
  isCreditHold: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const PosCustomerSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const PosCustomerSummarySchema = z.object({
  id: z.string(),
  customerCode: z.string(),
  displayName: z.string(),
  customerType: CustomerTypeSchema,
  phone: z.string().nullable(),
  email: z.string().nullable(),
  customerGroupId: z.string().nullable(),
  customerGroupName: z.string().nullable(),
  discountPercent: z.string(),
  status: CustomerStatusSchema,
  approvalStatus: CustomerApprovalStatusSchema,
  isWalkin: z.boolean(),
  allowCreditSales: z.boolean(),
  isCreditHold: z.boolean(),
  availableCredit: z.string(),
  availableStoreCredit: z.string(),
});

export const ChangeCustomerStatusInputSchema = z.object({
  action: z.enum(['ACTIVATE', 'DEACTIVATE', 'BLOCK', 'UNBLOCK', 'ARCHIVE']),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const CustomerApprovalDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const MergeCustomersInputSchema = z
  .object({
    sourceCustomerId: z.string().min(1, 'Source customer is required'),
    masterCustomerId: z.string().min(1, 'Master customer is required'),
    reason: z.string().trim().min(5, 'Merge reason must be at least 5 characters').max(500),
  })
  .refine((v) => v.sourceCustomerId !== v.masterCustomerId, {
    message: 'Source and master customers cannot be the same record',
    path: ['masterCustomerId'],
  });

export const CustomerSettingsInputSchema = z.object({
  approvalRequired: z.boolean(),
  phoneRequired: z.boolean(),
  emailRequired: z.boolean(),
  groupRequired: z.boolean(),
  duplicatePhoneCheck: DuplicatePolicySchema,
  duplicateEmailCheck: DuplicatePolicySchema,
  duplicateTaxNumberCheck: DuplicatePolicySchema,
  allowDuplicateOverride: z.boolean(),
  autoCodeEnabled: z.boolean(),
  creditEnabled: z.boolean(),
  creditApprovalRequired: z.boolean(),
  addressRequiredForDelivery: z.boolean(),
  defaultGroupId: z.string().optional().nullable(),
});

export const CustomerGroupInputSchema = z.object({
  code: z.string().trim().min(2, 'Code must be at least 2 characters').max(50),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  description: z.string().max(1000).optional().nullable(),
  defaultPriceListId: z.string().optional().nullable(),
  discountPercent: z
    .string()
    .refine((v) => !Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100, {
      message: 'Discount percent must be between 0 and 100',
    })
    .default('0.00'),
  allowCreditSales: z.boolean().default(false),
  defaultCreditLimit: z
    .string()
    .refine((v) => !Number.isNaN(Number(v)) && Number(v) >= 0, {
      message: 'Default credit limit cannot be negative',
    })
    .default('0.0000'),
  priority: z.coerce.number().int().min(1).default(1),
  isActive: z.boolean().default(true),
});

export const AssignCustomerGroupSchema = z.object({
  customerGroupId: z.string().nullable(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const CustomerTagInputSchema = z.object({
  tagCode: z.string().trim().min(2, 'Tag code must be at least 2 characters').max(50),
  name: z.string().trim().min(1, 'Tag name is required').max(100),
  color: z.string().trim().max(20).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const AssignCustomerTagsSchema = z.object({
  tagIds: z.array(z.string().min(1)).min(1, 'At least one tag is required'),
});

export const CustomerAddressTypeCodeSchema = z.enum([
  'BILLING',
  'SHIPPING',
  'HOME',
  'WORK',
  'BRANCH',
  'OTHER',
]);

export const CustomerAddressInputSchema = z.object({
  addressTypeCode: CustomerAddressTypeCodeSchema,
  label: z.string().trim().max(80).optional().nullable(),
  countryId: z.coerce.number().int().positive(),
  regionId: z.string().optional().nullable(),
  cityName: z.string().trim().max(100).optional().nullable(),
  district: z.string().trim().max(100).optional().nullable(),
  street: z.string().trim().max(200).optional().nullable(),
  buildingNumber: z.string().trim().max(50).optional().nullable(),
  floorNumber: z.string().trim().max(30).optional().nullable(),
  apartmentNumber: z.string().trim().max(30).optional().nullable(),
  postalCode: z.string().trim().max(20).optional().nullable(),
  landmark: z.string().trim().max(150).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  recipientName: z.string().trim().max(120).optional().nullable(),
  recipientPhone: z.string().trim().max(30).optional().nullable(),
  deliveryInstructions: z.string().max(1000).optional().nullable(),
  isDefaultBilling: z.boolean().default(false),
  isDefaultShipping: z.boolean().default(false),
});

export const SetDefaultAddressInputSchema = z.object({
  defaultType: z.enum(['BILLING', 'SHIPPING', 'BOTH']),
});

export const CustomerContactInputSchema = z.object({
  contactName: z.string().trim().min(1, 'Contact name is required').max(150),
  jobTitle: z.string().trim().max(100).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .string()
    .trim()
    .email('Invalid contact email')
    .max(150)
    .optional()
    .nullable()
    .or(z.literal('')),
  isPrimary: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const UpdateCreditProfileInputSchema = z.object({
  allowCreditSales: z.boolean(),
  creditLimit: z
    .string()
    .refine((v) => !Number.isNaN(Number(v)) && Number(v) >= 0, 'Credit limit cannot be negative'),
  currencyId: z.coerce.number().int().positive(),
  paymentTerms: z.string().trim().max(100).optional().nullable(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
  gracePeriodDays: z.coerce.number().int().min(0).max(180).default(5),
  maxOverdueDaysAllowed: z.coerce.number().int().min(0).max(365).default(15),
  effectiveFrom: z.string().datetime().optional().nullable(),
  effectiveTo: z.string().datetime().optional().nullable(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const ApproveCreditLimitSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const CreditHoldInputSchema = z.object({
  reason: z.string().trim().min(3, 'Hold reason must be at least 3 characters').max(500),
});

export const CreditReleaseInputSchema = z.object({
  reason: z.string().trim().min(3, 'Release reason must be at least 3 characters').max(500),
});

export const CustomerNoteInputSchema = z.object({
  title: z.string().trim().max(150).optional().nullable(),
  content: z.string().trim().min(1, 'Note content is required').max(5000),
  isPinned: z.boolean().default(false),
});

export const AttachCustomerDocumentInputSchema = z.object({
  documentType: z.string().trim().min(1, 'Document type is required').max(60),
  documentNumber: z.string().trim().max(100).optional().nullable(),
  fileKey: z.string().trim().min(1, 'File key is required').max(400),
  fileName: z.string().trim().min(1, 'File name is required').max(255),
  mimeType: z.string().trim().min(1).max(120),
  fileSizeBytes: z.coerce.number().int().positive().max(25 * 1024 * 1024),
  expiresAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiration date must be YYYY-MM-DD')
    .optional()
    .nullable()
    .or(z.literal('')),
  notes: z.string().max(1000).optional().nullable(),
});

export const ImportCustomersInputSchema = z.object({
  csvContent: z.string().min(1, 'CSV content is required'),
  skipDuplicates: z.boolean().default(false),
});

export type CreateCustomerInput = z.infer<typeof CreateCustomerInputSchema>;
export type UpdateCustomerInput = z.infer<typeof UpdateCustomerInputSchema>;
export type CustomerListQuery = z.infer<typeof CustomerListQuerySchema>;
export type PosCustomerSearchQuery = z.infer<typeof PosCustomerSearchQuerySchema>;
export type ChangeCustomerStatusInput = z.infer<typeof ChangeCustomerStatusInputSchema>;
export type CustomerApprovalDecision = z.infer<typeof CustomerApprovalDecisionSchema>;
export type MergeCustomersInput = z.infer<typeof MergeCustomersInputSchema>;
export type CustomerSettingsInput = z.infer<typeof CustomerSettingsInputSchema>;
export type CustomerGroupInput = z.infer<typeof CustomerGroupInputSchema>;
export type CustomerTagInput = z.infer<typeof CustomerTagInputSchema>;
export type CustomerAddressInput = z.infer<typeof CustomerAddressInputSchema>;
export type SetDefaultAddressInput = z.infer<typeof SetDefaultAddressInputSchema>;
export type CustomerContactInput = z.infer<typeof CustomerContactInputSchema>;
export type UpdateCreditProfileInput = z.infer<typeof UpdateCreditProfileInputSchema>;
export type CreditHoldInput = z.infer<typeof CreditHoldInputSchema>;
export type CreditReleaseInput = z.infer<typeof CreditReleaseInputSchema>;
export type CustomerNoteInput = z.infer<typeof CustomerNoteInputSchema>;
export type AttachCustomerDocumentInput = z.infer<typeof AttachCustomerDocumentInputSchema>;
export type ImportCustomersInput = z.infer<typeof ImportCustomersInputSchema>;
