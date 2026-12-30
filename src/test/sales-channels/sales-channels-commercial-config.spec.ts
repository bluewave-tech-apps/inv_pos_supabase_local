/**
 * Integration & Unit Tests: Pricing, Fulfillment, Inventory Policy & Canonical Payment Methods
 * Tasks: T032 / US3 (Feature: 015-sales-channels-management)
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { PriceListAssignmentService } from '@/modules/pricing/services/price-list-assignment.service'
import { salesChannelApprovalService } from '@/modules/sales-channels/services/sales-channel-approval.service'
import { salesChannelFulfillmentService } from '@/modules/sales-channels/services/sales-channel-fulfillment.service'
import { salesChannelInventoryService } from '@/modules/sales-channels/services/sales-channel-inventory.service'
import { salesChannelPaymentService } from '@/modules/sales-channels/services/sales-channel-payment.service'
import { salesChannelPricingService } from '@/modules/sales-channels/services/sales-channel-pricing.service'
import { salesChannelService } from '@/modules/sales-channels/services/sales-channel.service'

describe.sequential('US3: Channel Commercial Configuration (Pricing, Fulfillment, Inventory, Payments)', () => {
  const suffix = `${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`

  let companyId: bigint
  let primaryBranchId: bigint
  let secondaryBranchId: bigint
  let matchingCurrencyId: number
  let mismatchCurrencyId: number
  let managerEmpId: bigint
  let approverEmpId: bigint
  let branchOnlyEmpId: bigint
  let channelId: string

  let whOwned1Id: bigint
  let whOwned2Id: bigint
  let whCentralId: bigint

  let productId: bigint
  let variantId: bigint
  let stockUomId: bigint
  let boxUomId: bigint
  let invItemId: bigint

  let matchingPl1Id: bigint
  let matchingPl2Id: bigint
  let mismatchPlId: bigint

  let allocOverridePolicyId: string | null = null
  let customPaymentMethodId: string | null = null

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const [branches, currencies, branchTypes, warehouseTypes, warehouseStatus, role, unitCategories] =
      await Promise.all([
        prisma.branch.findMany({ where: { companyId, isActive: true }, take: 2 }),
        prisma.currency.findMany({ where: { isActive: true }, take: 2 }),
        prisma.branchType.findFirstOrThrow(),
        prisma.warehouseType.findFirstOrThrow(),
        prisma.warehouseStatus.findFirstOrThrow({ where: { code: 'ACTIVE' } }),
        prisma.role.findFirstOrThrow({ where: { key: 'channel_manager' } }),
        prisma.unitCategory.findMany({ take: 2 }),
      ])

    primaryBranchId = branches[0].id
    matchingCurrencyId = currencies[0].id

    if (currencies.length >= 2) {
      mismatchCurrencyId = currencies[1].id
    } else {
      const altCurr = await prisma.currency.create({
        data: {
          code: `X${suffix.slice(-2).toUpperCase()}`,
          name: `Test Alt Currency ${suffix}`,
          symbol: '¤',
          decimalPlaces: 2,
          isActive: true,
        },
      })
      mismatchCurrencyId = altCurr.id
    }

    if (branches.length >= 2) {
      secondaryBranchId = branches[1].id
    } else {
      const b2 = await prisma.branch.create({
        data: {
          companyId,
          branchCode: `BR_T32_${suffix}`,
          name: `Secondary Branch ${suffix}`,
          branchTypeId: branchTypes.id,
          isActive: true,
        },
      })
      secondaryBranchId = b2.id
    }

    // Create 3 employees: manager (COMPANY scope), approver (COMPANY scope), branchOnly (BRANCH scope on secondaryBranchId)
    const [mgr, app, branchOnly] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `T32_MGR_${suffix}`,
          firstName: 'Config',
          lastName: 'Manager',
          email: `t32_mgr_${suffix}@erp.local`,
          primaryBranchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `T32_APP_${suffix}`,
          firstName: 'Config',
          lastName: 'Approver',
          email: `t32_app_${suffix}@erp.local`,
          primaryBranchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `T32_BR_${suffix}`,
          firstName: 'Branch',
          lastName: 'Manager',
          email: `t32_br_${suffix}@erp.local`,
          primaryBranchId: secondaryBranchId,
          status: 'ACTIVE',
        },
      }),
    ])
    managerEmpId = mgr.id
    approverEmpId = app.id
    branchOnlyEmpId = branchOnly.id

    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: managerEmpId,
        roleId: role.id,
        scopeType: 'COMPANY',
        status: 'ACTIVE',
      },
    })
    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: approverEmpId,
        roleId: role.id,
        scopeType: 'COMPANY',
        status: 'ACTIVE',
      },
    })
    await prisma.employeeRoleAssignment.create({
      data: {
        employeeId: branchOnlyEmpId,
        roleId: role.id,
        scopeType: 'BRANCH',
        status: 'ACTIVE',
        scopes: {
          create: { scopeType: 'BRANCH', branchId: secondaryBranchId },
        },
      },
    })

    // Create channel scoped to matchingCurrencyId
    const ch = await salesChannelService.createChannel({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        code: `COM_${suffix}`,
        name: `Commercial Config Channel ${suffix}`,
        channelTypeCode: 'E_COMMERCE',
        defaultCurrencyId: matchingCurrencyId,
      },
    })
    channelId = ch.id

    // Create Price Lists (matching & mismatching versions)
    const [pl1, pl2, plMis] = await Promise.all([
      prisma.priceList.create({
        data: {
          companyId,
          code: `PL1_${suffix}`,
          name: `Channel PL 1 ${suffix}`,
          type: 'CHANNEL',
          status: 'ACTIVE',
          isDefault: false,
          versions: {
            create: {
              versionNumber: 1,
              currencyId: matchingCurrencyId,
              effectiveFrom: new Date('2026-01-01T00:00:00Z'),
            },
          },
        },
      }),
      prisma.priceList.create({
        data: {
          companyId,
          code: `PL2_${suffix}`,
          name: `Channel PL 2 ${suffix}`,
          type: 'CHANNEL',
          status: 'ACTIVE',
          isDefault: false,
          versions: {
            create: {
              versionNumber: 1,
              currencyId: matchingCurrencyId,
              effectiveFrom: new Date('2026-01-01T00:00:00Z'),
            },
          },
        },
      }),
      prisma.priceList.create({
        data: {
          companyId,
          code: `PLM_${suffix}`,
          name: `Mismatch PL ${suffix}`,
          type: 'CHANNEL',
          status: 'ACTIVE',
          isDefault: false,
          versions: {
            create: {
              versionNumber: 1,
              currencyId: mismatchCurrencyId,
              effectiveFrom: new Date('2026-01-01T00:00:00Z'),
            },
          },
        },
      }),
    ])
    matchingPl1Id = pl1.id
    matchingPl2Id = pl2.id
    mismatchPlId = plMis.id

    // Create Warehouses (2 owned by primaryBranchId + 1 central warehouse owned by primaryBranchId)
    const [w1, w2, wc] = await Promise.all([
      prisma.warehouse.create({
        data: {
          branchId: primaryBranchId,
          warehouseTypeId: warehouseTypes.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH1_${suffix}`.slice(0, 30),
          name: `WH Primary 1 ${suffix}`,
          isCentral: false,
          allowNegativeStock: false,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: primaryBranchId,
          warehouseTypeId: warehouseTypes.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WH2_${suffix}`.slice(0, 30),
          name: `WH Primary 2 ${suffix}`,
          isCentral: false,
          allowNegativeStock: false,
        },
      }),
      prisma.warehouse.create({
        data: {
          branchId: primaryBranchId,
          warehouseTypeId: warehouseTypes.id,
          warehouseStatusId: warehouseStatus.id,
          warehouseCode: `WHC_${suffix}`.slice(0, 30),
          name: `WH Central ${suffix}`,
          isCentral: true,
          allowNegativeStock: false,
        },
      }),
    ])
    whOwned1Id = w1.id
    whOwned2Id = w2.id
    whCentralId = wc.id

    // Create UOMs & Product + Variant + InventoryItem + StockBalance + ProductUnitConversion (1 BOX = 6 PCS)
    const cat1Id = unitCategories[0].id
    const cat2Id = (unitCategories[1] ?? unitCategories[0]).id

    const [uomBase, uomBox] = await Promise.all([
      prisma.unitOfMeasure.create({
        data: {
          categoryId: cat1Id,
          code: `U1_${suffix}`.slice(0, 20),
          name: `Unit Each ${suffix}`,
          symbol: 'ea',
          isBaseUnit: false,
          factorToBase: 1,
          decimalPlaces: 2,
          isActive: true,
        },
      }),
      prisma.unitOfMeasure.create({
        data: {
          categoryId: cat2Id === cat1Id ? cat1Id : cat2Id,
          code: `BX_${suffix}`.slice(0, 20),
          name: `Pack Box ${suffix}`,
          symbol: 'box',
          isBaseUnit: false,
          factorToBase: cat2Id === cat1Id ? 6 : 1,
          decimalPlaces: 2,
          isActive: true,
        },
      }),
    ])
    stockUomId = uomBase.id
    boxUomId = uomBox.id

    let prodCat = await prisma.productCategory.findFirst({
      where: { companyId, isActive: true, deletedAt: null },
    })
    if (!prodCat) {
      prodCat = await prisma.productCategory.create({
        data: { companyId, code: `CAT32_${suffix}`, name: `Category ${suffix}`, isActive: true },
      })
    }

    const product = await prisma.product.create({
      data: {
        companyId,
        categoryId: prodCat.id,
        productCode: `PRD32_${suffix}`,
        name: `Channel Stock Product ${suffix}`,
        primarySku: `SKU32_${suffix}`,
        baseUomId: stockUomId,
        hasVariants: true,
        status: 'ACTIVE',
      },
    })
    productId = product.id

    const variant = await prisma.productVariant.create({
      data: {
        companyId,
        productId,
        variantCode: `VAR32_${suffix}`,
        sku: `SKU32_V1_${suffix}`,
        variantName: 'Default Variant',
        baseUomId: stockUomId,
        isActive: true,
      },
    })
    variantId = variant.id

    if (cat2Id !== cat1Id) {
      await prisma.productUnitConversion.create({
        data: {
          companyId,
          productId,
          variantId,
          fromUomId: boxUomId,
          toUomId: stockUomId,
          conversionFactor: 6,
          isActive: true,
        },
      })
    }

    const inv = await prisma.inventoryItem.create({
      data: {
        companyId,
        productVariantId: variantId,
        inventoryCode: `ITM32_${suffix}`,
        stockUomId,
        status: 'ACTIVE',
      },
    })
    invItemId = inv.id

    // WH1: OnHand=50, Reserved=10 (Central Available = 40); WH2: OnHand=20, Reserved=5 (Central Available = 15)
    await prisma.stockBalance.createMany({
      data: [
        {
          companyId,
          inventoryItemId: invItemId,
          warehouseId: whOwned1Id,
          quantityOnHand: 50,
          quantityReserved: 10,
          stockStatus: 'AVAILABLE',
        },
        {
          companyId,
          inventoryItemId: invItemId,
          warehouseId: whOwned2Id,
          quantityOnHand: 20,
          quantityReserved: 5,
          stockStatus: 'AVAILABLE',
        },
      ],
    })
  })

  afterAll(async () => {
    if (allocOverridePolicyId) {
      await prisma.approvalPolicy.deleteMany({ where: { id: allocOverridePolicyId } })
    }
    if (channelId) {
      await prisma.priceListAssignment.deleteMany({
        where: { companyId, salesChannelId: channelId },
      })
      await prisma.salesChannelApprovalRequest.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelInventoryAllocation.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelInventoryPolicy.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelFulfillmentLocation.deleteMany({ where: { salesChannelId: channelId } })
      await prisma.salesChannelPaymentMethod.deleteMany({ where: { salesChannelId: channelId } })
    }
    if (customPaymentMethodId) {
      await prisma.paymentMethodCatalog.deleteMany({ where: { id: customPaymentMethodId } })
    }
    if (invItemId) {
      await prisma.stockBalance.deleteMany({ where: { inventoryItemId: invItemId } })
      await prisma.inventoryItem.deleteMany({ where: { id: invItemId } })
    }
    if (productId) {
      await prisma.productUnitConversion.deleteMany({ where: { productId } })
      await prisma.productVariant.deleteMany({ where: { productId } })
      await prisma.product.deleteMany({ where: { id: productId } })
    }
    await prisma.priceListVersion.deleteMany({
      where: { priceListId: { in: [matchingPl1Id, matchingPl2Id, mismatchPlId] } },
    })
    await prisma.priceList.deleteMany({
      where: { id: { in: [matchingPl1Id, matchingPl2Id, mismatchPlId] } },
    })
    try {
      await prisma.stockReservationLine.deleteMany({
        where: { warehouseId: { in: [whOwned1Id, whOwned2Id, whCentralId] } },
      })
      await prisma.stockBalance.deleteMany({
        where: { warehouseId: { in: [whOwned1Id, whOwned2Id, whCentralId] } },
      })
      await prisma.warehouseServiceBranch.deleteMany({
        where: { warehouseId: { in: [whOwned1Id, whOwned2Id, whCentralId] } },
      })
      await prisma.warehouse.deleteMany({
        where: { id: { in: [whOwned1Id, whOwned2Id, whCentralId] } },
      })
    } catch {
      // Ignore
    }
    await prisma.unitOfMeasure.deleteMany({ where: { id: { in: [stockUomId, boxUomId] } } })
    for (const empId of [managerEmpId, approverEmpId, branchOnlyEmpId]) {
      if (empId) {
        await prisma.assignmentScope.deleteMany({ where: { assignment: { employeeId: empId } } })
        await prisma.employeeRoleAssignment.deleteMany({ where: { employeeId: empId } })
        await prisma.employee.updateMany({
          where: { id: empId },
          data: { status: 'TERMINATED' },
        })
      }
    }
  })

  it('enforces Price List currency matching and rejects overlapping active default windows via PriceListAssignmentService', async () => {
    // 1. Reject currency mismatch
    await expect(
      salesChannelPricingService.assignPriceList({
        companyId,
        actorEmployeeId: managerEmpId,
        data: {
          channelId,
          priceListId: mismatchPlId.toString(),
          priority: 100,
          isDefault: false,
          isActive: true,
        },
      })
    ).rejects.toMatchObject({ code: 'CURRENCY_MISMATCH' })

    // 2. Assign first default Price List for 2026
    const assigned1 = await salesChannelPricingService.assignPriceList({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        priceListId: matchingPl1Id.toString(),
        priority: 10,
        isDefault: true,
        effectiveFrom: '2026-01-01T00:00:00Z',
        effectiveTo: '2026-12-31T23:59:59Z',
        isActive: true,
      },
    })
    expect(assigned1.isDefault).toBe(true)
    expect(assigned1.priority).toBe(10)

    // Verify consolidated storage in PriceListAssignmentService
    const consolidated = await PriceListAssignmentService.listAssignments({
      companyId: companyId.toString(),
      scopeType: 'SALES_CHANNEL',
      targetId: channelId,
    })
    expect(consolidated.some((r) => r.id === assigned1.id && r.isDefault === true)).toBe(true)

    // 3. Reject overlapping active default
    await expect(
      salesChannelPricingService.assignPriceList({
        companyId,
        actorEmployeeId: managerEmpId,
        data: {
          channelId,
          priceListId: matchingPl2Id.toString(),
          priority: 20,
          isDefault: true,
          effectiveFrom: '2026-06-01T00:00:00Z',
          effectiveTo: '2027-01-31T23:59:59Z',
          isActive: true,
        },
      })
    ).rejects.toMatchObject({ code: 'OVERLAPPING_DEFAULT_PRICE_LIST' })

    // 4. Allow non-default fallback in same window & reprioritize
    const assigned2 = await salesChannelPricingService.assignPriceList({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        priceListId: matchingPl2Id.toString(),
        priority: 25,
        isDefault: false,
        effectiveFrom: '2026-06-01T00:00:00Z',
        effectiveTo: '2027-01-31T23:59:59Z',
        isActive: true,
      },
    })
    expect(assigned2.isDefault).toBe(false)

    const updated2 = await salesChannelPricingService.updateAssignment({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        assignmentId: assigned2.id,
        priority: 5,
      },
    })
    expect(updated2.priority).toBe(5)
  })

  it('validates Branch/Warehouse service relationships, blocks Branch-only central warehouse linking, and enforces single default location', async () => {
    // 1. Secondary Branch + Primary Warehouse 1 (neither owner nor APPROVED service link) -> rejected
    const pendingSvc = await prisma.warehouseServiceBranch.create({
      data: {
        warehouseId: whOwned1Id,
        branchId: secondaryBranchId,
        approvalStatus: 'PENDING',
        isActive: true,
      },
    })

    await expect(
      salesChannelFulfillmentService.assignLocation({
        companyId,
        actorEmployeeId: managerEmpId,
        data: {
          channelId,
          branchId: secondaryBranchId.toString(),
          warehouseId: whOwned1Id.toString(),
          priority: 100,
          isDefault: false,
          isActive: true,
        },
      })
    ).rejects.toMatchObject({ code: 'INVALID_FULFILLMENT_RELATIONSHIP' })

    // Approve service branch -> valid relationship
    await prisma.warehouseServiceBranch.update({
      where: { id: pendingSvc.id },
      data: { approvalStatus: 'APPROVED' },
    })

    // 2. Branch-only manager attempting to link Central Warehouse -> blocked by explicit COMPANY/WAREHOUSE scope check
    await expect(
      salesChannelFulfillmentService.assignLocation({
        companyId,
        actorEmployeeId: branchOnlyEmpId,
        data: {
          channelId,
          branchId: secondaryBranchId.toString(),
          warehouseId: whCentralId.toString(),
          priority: 100,
          isDefault: false,
          isActive: true,
        },
      })
    ).rejects.toThrow()

    // 3. Assign owned warehouses (WH1 default, WH2 higher priority + promote to default -> demotes WH1)
    const loc1 = await salesChannelFulfillmentService.assignLocation({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        branchId: primaryBranchId.toString(),
        warehouseId: whOwned1Id.toString(),
        priority: 10,
        isDefault: true,
        isActive: true,
      },
    })
    expect(loc1.isDefault).toBe(true)

    const loc2 = await salesChannelFulfillmentService.assignLocation({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        branchId: primaryBranchId.toString(),
        warehouseId: whOwned2Id.toString(),
        priority: 20,
        isDefault: true,
        isActive: true,
      },
    })
    expect(loc2.isDefault).toBe(true)

    const listAfterSwap = await salesChannelFulfillmentService.listLocations(companyId, channelId)
    expect(listAfterSwap.filter((l) => l.isDefault)).toHaveLength(1)
    expect(listAfterSwap.find((l) => l.id === loc1.id)?.isDefault).toBe(false)
    expect(listAfterSwap.find((l) => l.id === loc2.id)?.isDefault).toBe(true)
  })

  it('enforces unconditional allowNegativeStock=false, SHARED/ALLOCATED/PRIORITY_BASED math with UOM scaling, and ALLOCATION_OVERRIDE ApprovalPolicy', async () => {
    // Ensure policy exists and blocks allowNegativeStock=true both in service & SQL DB constraint
    await expect(
      salesChannelInventoryService.updatePolicy({
        companyId,
        actorEmployeeId: managerEmpId,
        data: {
          channelId,
          inventoryPolicy: 'SHARED',
          safetyStock: '5',
          bufferQuantity: '2',
          allowNegativeStock: true,
        },
      })
    ).rejects.toMatchObject({ code: 'ALLOW_NEGATIVE_STOCK_FORBIDDEN' })

    const sharedPolicy = await salesChannelInventoryService.updatePolicy({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        inventoryPolicy: 'SHARED',
        safetyStock: '5',
        bufferQuantity: '2',
        allowNegativeStock: false,
      },
    })
    expect(sharedPolicy.allowNegativeStock).toBe(false)

    // Verify PostgreSQL CHECK constraint also rejects direct DB allow_negative_stock = true
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE sales_channel_inventory_policies SET allow_negative_stock = TRUE WHERE sales_channel_id = $1`,
        channelId
      )
    ).rejects.toThrow()

    // SHARED availability: WH1 (40) + WH2 (15) = 55 - 5 safety - 2 buffer = 48 base units; 8 boxes in boxUomId
    const [availBase, availBox] = await Promise.all([
      salesChannelInventoryService.computeAvailability(companyId, {
        channelId,
        productVariantIds: [variantId.toString()],
      }),
      salesChannelInventoryService.computeAvailability(companyId, {
        channelId,
        productVariantIds: [variantId.toString()],
        uomId: boxUomId.toString(),
      }),
    ])
    expect(availBase[0].sellableQuantity).toBe('48')
    expect(availBox[0].sellableQuantity).toBe('8')

    // StockBalance remains untouched
    const rawBal = await prisma.stockBalance.findFirstOrThrow({
      where: { inventoryItemId: invItemId, warehouseId: whOwned1Id },
    })
    expect(rawBal.quantityOnHand.toString()).toBe('50')
    expect(rawBal.quantityReserved.toString()).toBe('10')

    // ALLOCATED mode + exceeding allocation rejection (no policy yet)
    await expect(
      salesChannelInventoryService.upsertAllocation({
        companyId,
        actorEmployeeId: managerEmpId,
        data: {
          channelId,
          warehouseId: whOwned1Id.toString(),
          productVariantId: variantId.toString(),
          allocatedQuantity: '60',
          priority: 10,
          isActive: true,
        },
      })
    ).rejects.toMatchObject({ code: 'ALLOCATION_EXCEEDS_AVAILABLE' })

    // Normal allocation within WH1 central Available (25 <= 40)
    const allocApplied = await salesChannelInventoryService.upsertAllocation({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        warehouseId: whOwned1Id.toString(),
        productVariantId: variantId.toString(),
        allocatedQuantity: '25',
        priority: 10,
        isActive: true,
      },
    })
    expect(allocApplied.status).toBe('APPLIED')

    await salesChannelInventoryService.updatePolicy({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        inventoryPolicy: 'ALLOCATED',
        safetyStock: '5',
        bufferQuantity: '2',
        allowNegativeStock: false,
      },
    })
    const availAllocated = await salesChannelInventoryService.computeAvailability(companyId, {
      channelId,
      productVariantIds: [variantId.toString()],
    })
    // WH1 capped at min(40, 25) = 25, WH2 unallocated = 0 => 25 - (5 + 2) = 18
    expect(availAllocated[0].sellableQuantity).toBe('18')

    // PRIORITY_BASED with maxSellableQuantity cap = 12
    await salesChannelInventoryService.updatePolicy({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        inventoryPolicy: 'PRIORITY_BASED',
        safetyStock: '5',
        bufferQuantity: '2',
        maxSellableQuantity: '12',
        allowNegativeStock: false,
      },
    })
    const availPriorityCap = await salesChannelInventoryService.computeAvailability(companyId, {
      channelId,
      productVariantIds: [variantId.toString()],
    })
    expect(availPriorityCap[0].sellableQuantity).toBe('12')

    // ALLOCATION_OVERRIDE ApprovalPolicy hold + dual-control approval
    const ovPolicy = await prisma.approvalPolicy.create({
      data: {
        name: `Allocation Override ${suffix}`,
        documentType: 'ALLOCATION_OVERRIDE',
        approvalLevel: 1,
        requiredPermissionKey: 'sales_channels.inventory.allocations.manage',
        warehouseId: whOwned1Id,
        allowSelfApproval: false,
        isActive: true,
      },
    })
    allocOverridePolicyId = ovPolicy.id

    const pendingAlloc = await salesChannelInventoryService.upsertAllocation({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        warehouseId: whOwned1Id.toString(),
        productVariantId: variantId.toString(),
        allocatedQuantity: '60',
        priority: 10,
        isActive: true,
      },
    })
    expect(pendingAlloc.status).toBe('PENDING_APPROVAL')
    expect(pendingAlloc.approvalRequest).not.toBeNull()

    await salesChannelApprovalService.decideApprovalRequest({
      companyId,
      approverEmployeeId: approverEmpId,
      enforceRbac: false,
      data: {
        approvalRequestId: pendingAlloc.approvalRequest!.id,
        decision: 'APPROVED',
        decisionNotes: 'Approved temporary allocation override for promo campaign',
      },
    })

    const listAllocs = await salesChannelInventoryService.listAllocations(companyId, channelId)
    expect(listAllocs.find((a) => a.warehouseId === whOwned1Id.toString())?.allocatedQuantity).toBe(
      '60'
    )
  })

  it('creates canonical payment_methods entries, toggles channel methods, and enforces checkout tender validation', async () => {
    const customCode = `BNPL_${suffix}`.toUpperCase()
    const createdCatalog = await salesChannelPaymentService.createCatalogPaymentMethod({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        code: customCode,
        name: `Buy Now Pay Later ${suffix}`,
        nameAr: 'اشتر الآن وادفع لاحقا',
        legacyEnumValue: 'BANK_TRANSFER',
        isActive: true,
      },
    })
    customPaymentMethodId = createdCatalog.id

    const catalogList = await salesChannelPaymentService.listPaymentMethodCatalog(companyId)
    expect(catalogList.some((m) => m.code === customCode)).toBe(true)

    await salesChannelPaymentService.configureChannelPaymentMethods({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        methods: [{ paymentMethodId: createdCatalog.id, isActive: true, priority: 10 }],
      },
    })

    const allowed = await salesChannelPaymentService.assertPaymentMethodAllowed({
      companyId,
      salesChannelId: channelId,
      paymentMethodCodeOrEnum: customCode,
    })
    expect(allowed.code).toBe(customCode)

    // Toggle off on channel -> rejected at checkout helper
    await salesChannelPaymentService.configureChannelPaymentMethods({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        methods: [{ paymentMethodId: createdCatalog.id, isActive: false, priority: 10 }],
      },
    })

    await expect(
      salesChannelPaymentService.assertPaymentMethodAllowed({
        companyId,
        salesChannelId: channelId,
        paymentMethodCodeOrEnum: customCode,
      })
    ).rejects.toMatchObject({ code: 'PAYMENT_METHOD_NOT_ALLOWED_FOR_CHANNEL' })
  })

  it('filters Sales Channel available price lists to ACTIVE only and supports defaultPriceListId during channel creation', async () => {
    // 1. Create an INACTIVE price list and verify it is excluded from available lists & rejected on assign
    const inactivePl = await prisma.priceList.create({
      data: {
        companyId,
        code: `PL_INACT_${suffix}`,
        name: `Inactive PL ${suffix}`,
        type: 'CHANNEL',
        status: 'INACTIVE',
        isDefault: false,
        versions: {
          create: {
            versionNumber: 1,
            currencyId: matchingCurrencyId,
            effectiveFrom: new Date('2026-01-01T00:00:00Z'),
          },
        },
      },
    })

    const createdChannelIds: string[] = []
    try {
      const available = await salesChannelPricingService.listAvailablePriceLists(
        companyId,
        channelId
      )
      expect(available.some((pl) => pl.id === matchingPl1Id.toString())).toBe(true)
      expect(available.some((pl) => pl.id === inactivePl.id.toString())).toBe(false)

      const companyActive = await salesChannelPricingService.listCompanyActivePriceLists(companyId)
      expect(companyActive.every((pl) => pl.status === 'ACTIVE')).toBe(true)
      expect(companyActive.some((pl) => pl.id === inactivePl.id.toString())).toBe(false)

      await expect(
        salesChannelPricingService.assignPriceList({
          companyId,
          actorEmployeeId: managerEmpId,
          data: {
            channelId,
            priceListId: inactivePl.id.toString(),
            priority: 100,
            isDefault: false,
            isActive: true,
          },
        })
      ).rejects.toMatchObject({ code: 'PRICE_LIST_NOT_ACTIVE' })

      // 2. Reject creating a channel with an INACTIVE defaultPriceListId
      const chType = await prisma.salesChannelType.findFirstOrThrow({
        where: { companyId, isActive: true },
      })

      await expect(
        salesChannelService.createChannel({
          companyId,
          actorEmployeeId: managerEmpId,
          enforceRbac: false,
          data: {
            code: `CH_BAD_PL_${suffix}`,
            name: 'Channel Bad PL',
            channelTypeCode: chType.code,
            status: 'DRAFT',
            defaultCurrencyId: matchingCurrencyId,
            defaultPriceListId: inactivePl.id.toString(),
          },
        })
      ).rejects.toMatchObject({ code: 'PRICE_LIST_NOT_ACTIVE' })

      // 3. Create a channel with an ACTIVE matching defaultPriceListId -> atomically assigns default price list
      const createdWithPl = await salesChannelService.createChannel({
        companyId,
        actorEmployeeId: managerEmpId,
        enforceRbac: false,
        data: {
          code: `CH_WITH_PL_${suffix}`,
          name: 'Channel With Default PL',
          channelTypeCode: chType.code,
          status: 'DRAFT',
          defaultCurrencyId: matchingCurrencyId,
          defaultPriceListId: matchingPl1Id.toString(),
        },
      })
      createdChannelIds.push(createdWithPl.id)
      expect(createdWithPl.counts?.priceLists).toBe(1)

      const channelAssignments = await salesChannelPricingService.listChannelPriceLists(
        companyId,
        createdWithPl.id
      )
      expect(channelAssignments).toHaveLength(1)
      expect(channelAssignments[0].priceListId).toBe(matchingPl1Id.toString())
      expect(channelAssignments[0].isDefault).toBe(true)
      expect(channelAssignments[0].priceListStatus).toBe('ACTIVE')
    } finally {
      for (const cid of createdChannelIds) {
        await prisma.priceListAssignment.deleteMany({ where: { salesChannelId: cid } })
        await prisma.salesChannelInventoryPolicy.deleteMany({ where: { salesChannelId: cid } })
        await prisma.salesChannelOrderSettings.deleteMany({ where: { salesChannelId: cid } })
        await prisma.salesChannelSettings.deleteMany({ where: { salesChannelId: cid } })
        await prisma.salesChannel.deleteMany({ where: { id: cid } })
      }
      await prisma.priceListVersion.deleteMany({ where: { priceListId: inactivePl.id } })
      await prisma.priceList.deleteMany({ where: { id: inactivePl.id } })
    }
  })
})
