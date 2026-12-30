export class TaxDomainError extends Error {
  readonly code: string
  readonly statusCode: number

  constructor(message: string, code: string, statusCode: number) {
    super(message)
    this.name = new.target.name
    this.code = code
    this.statusCode = statusCode
  }
}

export class TaxValidationError extends TaxDomainError {
  constructor(message: string) {
    super(message, 'TAX_VALIDATION_ERROR', 400)
  }
}

export class NoEffectiveTaxRateError extends TaxDomainError {
  constructor(taxCodeOrId: string, transactionDate: string) {
    super(
      `No active effective tax rate found for tax ${taxCodeOrId} on ${transactionDate}`,
      'NO_EFFECTIVE_TAX_RATE',
      422,
    )
  }
}

export class TaxRuleConflictError extends TaxDomainError {
  constructor(message: string) {
    super(message, 'TAX_RULE_CONFLICT', 409)
  }
}

export class TaxInUseError extends TaxDomainError {
  constructor(message: string) {
    super(message, 'TAX_IN_USE', 409)
  }
}

export class CrossCompanyTaxError extends TaxDomainError {
  constructor(message = 'Cross-company tax entity reference is forbidden') {
    super(message, 'CROSS_COMPANY_TAX_FORBIDDEN', 403)
  }
}

export class LockedTaxSnapshotError extends TaxDomainError {
  constructor(message = 'Tax snapshot is locked and cannot be mutated') {
    super(message, 'LOCKED_TAX_SNAPSHOT', 409)
  }
}

export class TaxUnauthorizedError extends TaxDomainError {
  constructor(message = 'Forbidden: missing required tax permission') {
    super(message, 'TAX_UNAUTHORIZED', 403)
  }
}

export class TaxNotFoundError extends TaxDomainError {
  constructor(message = 'Tax resource not found') {
    super(message, 'TAX_NOT_FOUND', 404)
  }
}
