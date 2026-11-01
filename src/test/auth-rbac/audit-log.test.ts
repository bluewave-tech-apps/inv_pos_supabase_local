import { describe, it, expect } from 'vitest'
import * as auditService from '@/modules/rbac/services/audit.server'
const { logSecurityEvent, getSecurityAuditLogs } = auditService

describe('Security Audit Logging & Immutability (User Story 9)', () => {
  it('appends an immutable security audit event into the database', async () => {
    const res = await logSecurityEvent({
      eventType: 'ROLE_CREATED',
      targetEntityType: 'ROLE',
      targetEntityId: 'test-role-uuid-1',
      newValues: {
        key: 'test_role_audit',
        name: 'Test Role for Audit',
      },
      reason: 'Automated test suite audit verification',
    })

    expect(res.success).toBe(true)
    expect(res.id).toBeTruthy()
  })

  it('retrieves security audit logs with eventType filter', async () => {
    // 1. Log a distinct event
    const uniqueEventType = `TEST_AUDIT_${Date.now()}`
    await logSecurityEvent({
      eventType: uniqueEventType,
      targetEntityType: 'POLICY',
      targetEntityId: 'policy-test-1',
      reason: 'Testing filter by event type',
    })

    // 2. Query with filter
    const result = await getSecurityAuditLogs({
      eventType: uniqueEventType,
    })

    expect(result.total).toBeGreaterThanOrEqual(1)
    expect(result.logs[0].eventType).toBe(uniqueEventType)
    expect(result.logs[0].targetEntityType).toBe('POLICY')
    expect(result.logs[0].reason).toBe('Testing filter by event type')
  })

  it('filters audit logs by targetEntityType', async () => {
    const result = await getSecurityAuditLogs({
      targetEntityType: 'ROLE',
      limit: 10,
    })

    expect(result.logs.length).toBeGreaterThanOrEqual(1)
    for (const log of result.logs) {
      expect(log.targetEntityType).toBe('ROLE')
    }
  })

  it('verifies audit trail service guarantees append-only contract with no mutation exports', () => {
    // Immutability: service MUST NOT export deleteSecurityEvent or updateSecurityEvent
    expect((auditService as any).deleteSecurityEvent).toBeUndefined()
    expect((auditService as any).updateSecurityEvent).toBeUndefined()
    expect((auditService as any).clearSecurityLogs).toBeUndefined()
  })
})
