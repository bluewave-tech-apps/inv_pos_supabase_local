/**
 * Unit & Integration Tests: POS Terminals Lifecycle & Warehouse Assignment Rules
 * Feature: 014-pos-management-module (US1: T019)
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { posTerminalService } from '@/modules/pos/services/pos-terminal.service'

describe('US1: POS Terminals & Store-Scoped Warehouse Assignments', () => {
  const suffix = Date.now().toString().slice(-6)

  let companyId: bigint
  let actorEmployeeId: bigint
  let branchAId: bigint
  let branchBId: bigint
  let storeAId: string
  let whA1Id: bigint
  let whA2Id: bigint
  let whB1Id: bigint
  const createdTerminalIds: string[] = []

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const branchType = await prisma.branchType.findFirstOrThrow()
    const warehouseType = await prisma.warehouseType.findFirstOrThrow()
    const warehouseStatus = await prisma.warehouseStatus.findFirstOrThrow()
    const currency = await prisma.currency.findFirstOrThrow()

    const branchA = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-POSA-${suffix}`,
        name: `POS Branch A ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchAId = branchA.id

    const branchB = await prisma.branch.create({
      data: {
        companyId,
        branchCode: `BR-POSB-${suffix}`,
        name: `POS Branch B ${suffix}`,
        branchTypeId: branchType.id,
        isActive: true,
      },
    })
    branchBId = branchB.id

    const employee = await prisma.employee.findFirstOrThrow({ where: { status: 'ACTIVE' } })
    actorEmployeeId = employee.id

    const storeA = await prisma.store.create({
      data: {
        branchId: branchAId,
        storeCode: `STR-POS-${suffix}`,
        name: `POS Retail Store ${suffix}`,
        storeType: 'RETAIL',
        currencyId: currency.id,
        isActive: true,
      },
    })
    storeAId = storeA.id

    const whA1 = await prisma.warehouse.create({
      data: {
        branchId: branchAId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-POS-A1-${suffix}`,
        name: `Primary Store Warehouse ${suffix}`,
      },
    })
    whA1Id = whA1.id

    const whA2 = await prisma.warehouse.create({
      data: {
        branchId: branchAId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-POS-A2-${suffix}`,
        name: `Overflow Store Warehouse ${suffix}`,
      },
    })
    whA2Id = whA2.id

    const whB1 = await prisma.warehouse.create({
      data: {
        branchId: branchBId,
        warehouseTypeId: warehouseType.id,
        warehouseStatusId: warehouseStatus.id,
        warehouseCode: `WH-POS-B1-${suffix}`,
        name: `Remote Branch B Warehouse ${suffix}`,
      },
    })
    whB1Id = whB1.id

    // Link whA1 & whA2 explicitly as APPROVED store warehouses for storeA
    await prisma.storeWarehouse.createMany({
      data: [
        {
          storeId: storeAId,
          warehouseId: whA1Id,
          isDefaultSalesSource: true,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
        {
          storeId: storeAId,
          warehouseId: whA2Id,
          isDefaultSalesSource: false,
          approvalStatus: 'APPROVED',
          isActive: true,
        },
      ],
    })
  })

  afterAll(async () => {
    if (createdTerminalIds.length > 0) {
      await prisma.posTerminalWarehouse.deleteMany({
        where: { posTerminalId: { in: createdTerminalIds } },
      })
      await prisma.posTerminal.deleteMany({
        where: { id: { in: createdTerminalIds } },
      })
    }
    await prisma.storeWarehouse.deleteMany({ where: { storeId: storeAId } })
    await prisma.store.deleteMany({ where: { id: storeAId } })
    await prisma.warehouse.deleteMany({
      where: { id: { in: [whA1Id, whA2Id, whB1Id] } },
    })
    await prisma.branch.deleteMany({ where: { id: { in: [branchAId, branchBId] } } })
  })

  it('creates terminal in DRAFT, derives branch from store, seeds default warehouse allowlist, and writes audit + outbox', async () => {
    const created = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId,
      initialStatus: 'DRAFT',
      data: {
        terminalCode: `pos-t1-${suffix}`,
        name: `Front Counter ${suffix}`,
        storeId: storeAId,
        defaultWarehouseId: whA1Id.toString(),
        terminalType: 'COUNTER',
        warehouseSelectionPolicy: 'ALLOW_ALLOWED_LIST',
        inventoryAvailabilityPolicy: 'ALTERNATIVE_WAREHOUSE',
      },
    })
    createdTerminalIds.push(created.id)

    expect(created.status).toBe('DRAFT')
    expect(created.isActive).toBe(false)
    expect(created.terminalCode).toBe(`POS-T1-${suffix}`)
    expect(created.branchId).toBe(branchAId.toString())
    expect(created.assignedWarehouseId).toBe(whA1Id.toString())
    expect(created.warehouses).toHaveLength(1)
    expect(created.warehouses?.[0].isDefault).toBe(true)
    expect(created.warehouses?.[0].warehouseId).toBe(whA1Id.toString())

    const history = await posTerminalService.getTerminalActivityHistory(companyId, created.id)
    expect(history.logs.some((l) => l.eventType === 'POS_TERMINAL_CREATED')).toBe(true)

    const outbox = await prisma.eventOutbox.findFirst({
      where: { aggregateId: created.id, eventType: 'pos.terminal.created' },
    })
    expect(outbox).not.toBeNull()
  })

  it('rejects duplicate terminal code within the same store and rejects unauthorized cross-branch warehouses', async () => {
    await expect(
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId,
        data: {
          terminalCode: `POS-T1-${suffix}`,
          name: 'Duplicate Code Counter',
          storeId: storeAId,
          defaultWarehouseId: whA1Id.toString(),
        },
      })
    ).rejects.toThrow(/already exists/i)

    await expect(
      posTerminalService.createTerminalV2({
        companyId,
        actorEmployeeId,
        data: {
          terminalCode: `POS-CROSS-${suffix}`,
          name: 'Cross Branch Attempt',
          storeId: storeAId,
          defaultWarehouseId: whB1Id.toString(),
        },
      })
    ).rejects.toThrow(/not authorized for store/i)
  })

  it('supports warehouse allowlist update, atomic default swap, and blocks unauthorized warehouse addition', async () => {
    const terminalId = createdTerminalIds[0]

    // Reject cross-branch warehouse
    await expect(
      posTerminalService.setTerminalWarehouses({
        companyId,
        actorEmployeeId,
        data: {
          terminalId,
          warehouses: [
            { warehouseId: whA1Id.toString(), isDefault: true, canSell: true, canReturn: true, priority: 1, isActive: true },
            { warehouseId: whB1Id.toString(), isDefault: false, canSell: true, canReturn: true, priority: 2, isActive: true },
          ],
        },
      })
    ).rejects.toThrow(/not authorized for store/i)

    // Assign whA1 + whA2 and swap default to whA2
    const updatedWarehouses = await posTerminalService.setTerminalWarehouses({
      companyId,
      actorEmployeeId,
      data: {
        terminalId,
        warehouses: [
          { warehouseId: whA1Id.toString(), isDefault: false, canSell: true, canReturn: false, priority: 2, isActive: true },
          { warehouseId: whA2Id.toString(), isDefault: true, canSell: true, canReturn: true, priority: 1, isActive: true },
        ],
      },
    })

    const activeWarehouses = updatedWarehouses.filter((w) => w.isActive)
    expect(activeWarehouses).toHaveLength(2)
    expect(activeWarehouses.find((w) => w.isDefault)?.warehouseId).toBe(whA2Id.toString())

    const reloaded = await posTerminalService.getTerminalDetail(terminalId, companyId)
    expect(reloaded.assignedWarehouseId).toBe(whA2Id.toString())
  })

  it('enforces lifecycle state machine transitions and prevents edits/transitions out of DECOMMISSIONED', async () => {
    const terminalId = createdTerminalIds[0]

    const activated = await posTerminalService.transitionTerminalStatus({
      companyId,
      actorEmployeeId,
      data: { terminalId, targetStatus: 'ACTIVE', reason: 'Go-live verified' },
    })
    expect(activated.status).toBe('ACTIVE')
    expect(activated.isActive).toBe(true)

    const suspended = await posTerminalService.transitionTerminalStatus({
      companyId,
      actorEmployeeId,
      data: { terminalId, targetStatus: 'SUSPENDED', reason: 'Cash audit freeze' },
    })
    expect(suspended.status).toBe('SUSPENDED')
    expect(suspended.isActive).toBe(false)

    // Non-DRAFT cannot be soft-deleted
    await expect(
      posTerminalService.softDeleteDraftTerminal({
        companyId,
        terminalId,
        actorEmployeeId,
      })
    ).rejects.toThrow(/only draft terminals/i)

    const decommissioned = await posTerminalService.transitionTerminalStatus({
      companyId,
      actorEmployeeId,
      data: { terminalId, targetStatus: 'DECOMMISSIONED', reason: 'Hardware retired' },
    })
    expect(decommissioned.status).toBe('DECOMMISSIONED')

    await expect(
      posTerminalService.transitionTerminalStatus({
        companyId,
        actorEmployeeId,
        data: { terminalId, targetStatus: 'ACTIVE' },
      })
    ).rejects.toThrow(/invalid terminal status transition/i)
  })

  it('soft-deletes unused DRAFT terminal cleanly and releases terminalCode for reuse', async () => {
    const draftCode = `POS-REUSE-${suffix}`
    const draft = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId,
      initialStatus: 'DRAFT',
      data: {
        terminalCode: draftCode,
        name: 'Temporary Draft Counter',
        storeId: storeAId,
        defaultWarehouseId: whA1Id.toString(),
      },
    })
    createdTerminalIds.push(draft.id)

    const delRes = await posTerminalService.softDeleteDraftTerminal({
      companyId,
      terminalId: draft.id,
      actorEmployeeId,
      reason: 'Superseded before launch',
    })
    expect(delRes.deleted).toBe(true)

    // Reusing same terminalCode in same store now succeeds
    const recreated = await posTerminalService.createTerminalV2({
      companyId,
      actorEmployeeId,
      initialStatus: 'ACTIVE',
      data: {
        terminalCode: draftCode,
        name: 'Production Draft Replacement',
        storeId: storeAId,
        defaultWarehouseId: whA1Id.toString(),
      },
    })
    createdTerminalIds.push(recreated.id)
    expect(recreated.status).toBe('ACTIVE')

    const listing = await posTerminalService.listTerminalsV2({
      companyId,
      storeId: storeAId,
      search: draftCode,
    })
    expect(listing.total).toBe(1)
    expect(listing.items[0].id).toBe(recreated.id)
  })
})
