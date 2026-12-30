/**
 * Centralized Tenant Deployment & PostgreSQL Schema Validator
 *
 * Validates BOTH:
 * 1. `bluewave_core.tenant_deployments.provision_status` (provisioning lifecycle)
 * 2. Strict schema name syntax + actual PostgreSQL schema & required core tables
 *
 * @module modules/tenant-context/services/schema-validator.server
 */

import { queryBluewaveCore } from '@/lib/db/tenant-db.server'
import { isValidTenantSchemaName } from '@/lib/db/tenant-request-store.server'
import {
  TENANT_STATUS_REDIRECT_MAP,
  type TenantAccessCode,
  type TenantDeploymentMode,
} from '../types/tenant-context.types'

export interface SchemaValidationInput {
  schemaName: string | null | undefined
  deploymentMode: TenantDeploymentMode
  provisionStatus: string | null | undefined
  lastError?: string | null
}

export interface SchemaValidationResult {
  schemaValidated: boolean
  schemaName: string | null
  decisionCode: TenantAccessCode
  redirectPath: string | null
  userMessage: string
  missingTables: string[]
}

interface ValidateSchemaRow {
  valid_name: boolean
  schema_exists: boolean
  missing_tables: string[] | null
  is_ready: boolean
}

/**
 * Resolves the authoritative schema name from trusted control-plane records.
 * Never reads or accepts a schema name from client requests.
 */
export function resolveAuthoritativeSchemaName(params: {
  tenantSchemaName?: string | null
  deploymentSchemaName?: string | null
  databaseRef?: string | null
  deploymentMode?: string | null
}): string | null {
  const candidates = [
    params.tenantSchemaName,
    params.deploymentSchemaName,
    params.databaseRef,
  ]

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim()
    }
  }

  if (params.deploymentMode === 'shared_schema') {
    return 'public'
  }

  return null
}

export async function validateTenantSchema(
  input: SchemaValidationInput,
): Promise<SchemaValidationResult> {
  const provStatus = (input.provisionStatus || 'pending').trim().toLowerCase()
  const rawSchema = input.schemaName?.trim() || null

  // 1. Validate deployment provisioning lifecycle first
  if (provStatus === 'pending' || provStatus === 'provisioning') {
    return {
      schemaValidated: false,
      schemaName: rawSchema,
      decisionCode: 'SCHEMA_PROVISIONING',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SCHEMA_PROVISIONING,
      userMessage: 'Your workspace environment is currently being provisioned. Please check back shortly.',
      missingTables: [],
    }
  }

  if (provStatus === 'failed') {
    return {
      schemaValidated: false,
      schemaName: rawSchema,
      decisionCode: 'SCHEMA_PROVISIONING_FAILED',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SCHEMA_PROVISIONING_FAILED,
      userMessage: 'Workspace provisioning encountered an issue. Please contact support for assistance.',
      missingTables: [],
    }
  }

  if (provStatus === 'suspended') {
    return {
      schemaValidated: false,
      schemaName: rawSchema,
      decisionCode: 'TENANT_SUSPENDED',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.TENANT_SUSPENDED,
      userMessage: 'Workspace deployment has been suspended.',
      missingTables: [],
    }
  }

  if (provStatus !== 'active') {
    return {
      schemaValidated: false,
      schemaName: rawSchema,
      decisionCode: 'SCHEMA_UNAVAILABLE',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SCHEMA_UNAVAILABLE,
      userMessage: 'Workspace schema status is not active.',
      missingTables: [],
    }
  }

  // 2. Validate schema name presence and strict naming convention
  if (!rawSchema) {
    return {
      schemaValidated: false,
      schemaName: null,
      decisionCode: 'SCHEMA_NAME_MISSING',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SCHEMA_NAME_MISSING,
      userMessage: 'Workspace database schema assignment is missing.',
      missingTables: [],
    }
  }

  if (!isValidTenantSchemaName(rawSchema)) {
    return {
      schemaValidated: false,
      schemaName: null,
      decisionCode: 'SCHEMA_INVALID_NAME',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SCHEMA_INVALID_NAME,
      userMessage: 'Workspace schema configuration is invalid. Please contact support.',
      missingTables: [],
    }
  }

  // 3. Verify PostgreSQL schema existence & required core tables
  const res = await queryBluewaveCore<ValidateSchemaRow>(
    `SELECT valid_name, schema_exists, missing_tables, is_ready
     FROM bluewave_core.validate_tenant_schema_ready($1)`,
    [rawSchema],
  )

  const row = res.rows[0]
  if (!row?.valid_name) {
    return {
      schemaValidated: false,
      schemaName: null,
      decisionCode: 'SCHEMA_INVALID_NAME',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SCHEMA_INVALID_NAME,
      userMessage: 'Workspace schema failed structural validation.',
      missingTables: [],
    }
  }

  if (!row.schema_exists) {
    return {
      schemaValidated: false,
      schemaName: rawSchema,
      decisionCode: 'SCHEMA_NOT_FOUND',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SCHEMA_NOT_FOUND,
      userMessage: 'Workspace schema was not found in the database. Please report this provisioning issue to support.',
      missingTables: row.missing_tables ?? [],
    }
  }

  if (!row.is_ready) {
    return {
      schemaValidated: false,
      schemaName: rawSchema,
      decisionCode: 'SCHEMA_UNAVAILABLE',
      redirectPath: TENANT_STATUS_REDIRECT_MAP.SCHEMA_UNAVAILABLE,
      userMessage: 'Required workspace database objects are incomplete or unavailable.',
      missingTables: row.missing_tables ?? [],
    }
  }

  return {
    schemaValidated: true,
    schemaName: rawSchema,
    decisionCode: 'ALLOWED',
    redirectPath: null,
    userMessage: 'Workspace schema validated.',
    missingTables: [],
  }
}
