/**
 * Shared Dashboard Error Hierarchy
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/utils/dashboard-errors
 */

import type { DashboardErrorCode } from '../types/dashboard.types'

export class DashboardHttpError extends Error {
  public readonly status: number
  public readonly code: DashboardErrorCode
  public readonly details?: Record<string, unknown>

  constructor(
    status: number,
    code: DashboardErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = this.constructor.name
    this.status = status
    this.code = code
    this.details = details
  }
}

export class DashboardAuthError extends DashboardHttpError {
  constructor(message = 'Authentication required') {
    super(401, 'UNAUTHORIZED', message)
  }
}

export class DashboardForbiddenError extends DashboardHttpError {
  constructor(message = 'You do not have permission to access this resource') {
    super(403, 'FORBIDDEN', message)
  }
}

export class DashboardScopeViolationError extends DashboardHttpError {
  constructor(
    message = 'Requested branch or warehouse is outside your authorized scope',
    details?: Record<string, unknown>,
  ) {
    super(403, 'SCOPE_VIOLATION', message, details)
  }
}

export class DashboardValidationError extends DashboardHttpError {
  constructor(
    message = 'Invalid request parameters',
    details?: Record<string, unknown>,
  ) {
    super(400, 'VALIDATION_ERROR', message, details)
  }
}

export class DashboardNotFoundError extends DashboardHttpError {
  constructor(message = 'Requested resource was not found') {
    super(404, 'NOT_FOUND', message)
  }
}

export class DashboardUnsupportedFormatError extends DashboardHttpError {
  constructor(
    message = 'Requested export format is not supported',
    details?: Record<string, unknown>,
  ) {
    super(422, 'UNSUPPORTED_FORMAT', message, details)
  }
}

export class DashboardConflictError extends DashboardHttpError {
  constructor(message = 'Resource conflict encountered') {
    super(409, 'CONFLICT', message)
  }
}
