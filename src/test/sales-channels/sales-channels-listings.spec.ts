/**
 * Integration & Unit Tests: Centralized Product & Variant Channel Listings (T027 / US2)
 * Feature: 015-sales-channels-management
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { salesChannelApprovalService } from '@/modules/sales-channels/services/sales-channel-approval.service'
import { salesChannelListingService } from '@/modules/sales-channels/services/sales-channel-listing.service'
import { salesChannelService } from '@/modules/sales-channels/services/sales-channel.service'

describe('US2: Centralized Product & Variant Channel Listings', () => {
  const suffix = `${Date.now().toString().slice(-6)}_${Math.floor(Math.random() * 1000)}`

  let companyId: bigint
  let branchId: bigint
  let currencyId: number
  let categoryId: bigint
  let uomId: bigint
  let managerEmpId: bigint
  let approverEmpId: bigint
  let channelId: string
  let activeProductId: bigint
  let activeProduct2Id: bigint
  let draftProductId: bigint
  let pendingProductId: bigint
  let inactiveProductId: bigint
  let activeVariantId: bigint
  let inactiveVariantId: bigint
  let otherProductVariantId: bigint
  let bulkPolicyId: string | null = null

  beforeAll(async () => {
    const company = await prisma.company.findFirstOrThrow({ where: { isActive: true } })
    companyId = company.id

    const [branch, currency, role] = await Promise.all([
      prisma.branch.findFirstOrThrow({ where: { companyId, isActive: true } }),
      prisma.currency.findFirstOrThrow({ where: { isActive: true } }),
      prisma.role.findFirstOrThrow({ where: { key: 'channel_manager' } }),
    ])
    branchId = branch.id
    currencyId = currency.id

    let category = await prisma.productCategory.findFirst({
      where: { companyId, isActive: true, deletedAt: null },
    })
    if (!category) {
      category = await prisma.productCategory.create({
        data: { companyId, code: `CAT-${suffix}`, name: `Test Category ${suffix}` },
      })
    }
    categoryId = category.id

    let uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true } })
    if (!uom) {
      let uomCat = await prisma.unitCategory.findFirst()
      if (!uomCat) {
        uomCat = await prisma.unitCategory.create({
          data: { code: `UOMCAT-${suffix}`, name: 'Units' },
        })
      }
      uom = await prisma.unitOfMeasure.create({
        data: {
          categoryId: uomCat.id,
          code: `EA-${suffix}`,
          name: 'Each',
          symbol: 'ea',
          isBaseUnit: true,
        },
      })
    }
    uomId = uom.id

    const [emp1, emp2] = await Promise.all([
      prisma.employee.create({
        data: {
          employeeNumber: `L1-${suffix}`,
          firstName: 'Hana',
          lastName: 'CatalogLead',
          email: `hana.${suffix}@channels.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
      prisma.employee.create({
        data: {
          employeeNumber: `L2-${suffix}`,
          firstName: 'Ziad',
          lastName: 'ListingApprover',
          email: `ziad.${suffix}@channels.test`,
          primaryBranchId: branchId,
          status: 'ACTIVE',
        },
      }),
    ])
    managerEmpId = emp1.id
    approverEmpId = emp2.id

    await prisma.employeeRoleAssignment.createMany({
      data: [
        { employeeId: managerEmpId, roleId: role.id, scopeType: 'COMPANY', status: 'ACTIVE' },
        { employeeId: approverEmpId, roleId: role.id, scopeType: 'COMPANY', status: 'ACTIVE' },
      ],
    })

    const channel = await salesChannelService.createChannel({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        code: `LST_${suffix}`,
        name: `Listings Test Channel ${suffix}`,
        channelTypeCode: 'E_COMMERCE',
        status: 'ACTIVE',
        isInternal: false,
        defaultCurrencyId: currencyId,
      },
    })
    channelId = channel.id

    const [pActive1, pActive2, pDraft, pPending, pInactive] = await Promise.all([
      prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-A1-${suffix}`,
          name: `Active Shirt ${suffix}`,
          categoryId,
          baseUomId: uomId,
          primarySku: `SKU-A1-${suffix}`,
          hasVariants: true,
          status: 'ACTIVE',
        },
      }),
      prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-A2-${suffix}`,
          name: `Active Pants ${suffix}`,
          categoryId,
          baseUomId: uomId,
          primarySku: `SKU-A2-${suffix}`,
          hasVariants: true,
          status: 'ACTIVE',
        },
      }),
      prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-DR-${suffix}`,
          name: `Draft Item ${suffix}`,
          categoryId,
          baseUomId: uomId,
          primarySku: `SKU-DR-${suffix}`,
          status: 'DRAFT',
        },
      }),
      prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-PA-${suffix}`,
          name: `Pending Item ${suffix}`,
          categoryId,
          baseUomId: uomId,
          primarySku: `SKU-PA-${suffix}`,
          status: 'PENDING_APPROVAL',
        },
      }),
      prisma.product.create({
        data: {
          companyId,
          productCode: `PRD-IN-${suffix}`,
          name: `Inactive Item ${suffix}`,
          categoryId,
          baseUomId: uomId,
          primarySku: `SKU-IN-${suffix}`,
          status: 'INACTIVE',
        },
      }),
    ])

    activeProductId = pActive1.id
    activeProduct2Id = pActive2.id
    draftProductId = pDraft.id
    pendingProductId = pPending.id
    inactiveProductId = pInactive.id

    const [vActive, vInactive, vOther] = await Promise.all([
      prisma.productVariant.create({
        data: {
          companyId,
          productId: activeProductId,
          variantCode: `VAR-A-${suffix}`,
          variantName: 'Medium Blue',
          sku: `VSKU-A-${suffix}`,
          isActive: true,
        },
      }),
      prisma.productVariant.create({
        data: {
          companyId,
          productId: activeProductId,
          variantCode: `VAR-IN-${suffix}`,
          variantName: 'Disabled Red',
          sku: `VSKU-IN-${suffix}`,
          isActive: false,
        },
      }),
      prisma.productVariant.create({
        data: {
          companyId,
          productId: activeProduct2Id,
          variantCode: `VAR-OT-${suffix}`,
          variantName: 'Size 32',
          sku: `VSKU-OT-${suffix}`,
          isActive: true,
        },
      }),
    ])

    activeVariantId = vActive.id
    inactiveVariantId = vInactive.id
    otherProductVariantId = vOther.id
  })

  afterAll(async () => {
    if (bulkPolicyId) {
      await prisma.approvalPolicy.updateMany({
        where: { id: bulkPolicyId },
        data: { isActive: false },
      })
    }
  })

  it('enforces uniqueness at both product-level and variant-level and validates variant ownership', async () => {
    const productListing = await salesChannelListingService.createListing({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        productId: activeProductId.toString(),
        productVariantId: null,
        displayName: 'Omnichannel Polo',
        descriptionOverride: 'Web-exclusive cotton knit.',
        externalProductId: 'AMZ-ASIN-001',
        externalSku: 'AMZ-SKU-001',
        listingStatus: 'PUBLISHED',
      },
    })
    expect(productListing.listingStatus).toBe('PUBLISHED')
    expect(productListing.externalProductId).toBe('AMZ-ASIN-001')

    await expect(
      salesChannelListingService.createListing({
        companyId,
        actorEmployeeId: managerEmpId,
        data: {
          channelId,
          productId: activeProductId.toString(),
          productVariantId: null,
          listingStatus: 'DRAFT',
        },
      })
    ).rejects.toThrow(/DUPLICATE_LISTING/)

    const variantListing = await salesChannelListingService.createListing({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        productId: activeProductId.toString(),
        productVariantId: activeVariantId.toString(),
        externalSku: 'AMZ-VAR-M-BLUE',
        listingStatus: 'PUBLISHED',
      },
    })
    expect(variantListing.productVariantId).toBe(activeVariantId.toString())

    await expect(
      salesChannelListingService.createListing({
        companyId,
        actorEmployeeId: managerEmpId,
        data: {
          channelId,
          productId: activeProductId.toString(),
          productVariantId: activeVariantId.toString(),
          listingStatus: 'DRAFT',
        },
      })
    ).rejects.toThrow(/DUPLICATE_LISTING/)

    await expect(
      salesChannelListingService.createListing({
        companyId,
        actorEmployeeId: managerEmpId,
        data: {
          channelId,
          productId: activeProductId.toString(),
          productVariantId: otherProductVariantId.toString(),
          listingStatus: 'DRAFT',
        },
      })
    ).rejects.toThrow(/VARIANT_PRODUCT_MISMATCH/)
  })

  it('blocks DRAFT, PENDING_APPROVAL, and INACTIVE products and inactive variants from publishing while retaining external refs', async () => {
    for (const blockedPid of [draftProductId, pendingProductId, inactiveProductId]) {
      await expect(
        salesChannelListingService.createListing({
          companyId,
          actorEmployeeId: managerEmpId,
          data: {
            channelId,
            productId: blockedPid.toString(),
            listingStatus: 'PUBLISHED',
          },
        })
      ).rejects.toThrow(/CANNOT_PUBLISH_INACTIVE_PRODUCT/)
    }

    const inactiveVarDraft = await salesChannelListingService.createListing({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        productId: activeProductId.toString(),
        productVariantId: inactiveVariantId.toString(),
        listingStatus: 'DRAFT',
      },
    })
    await expect(
      salesChannelListingService.publishListing({
        companyId,
        actorEmployeeId: managerEmpId,
        data: { channelId, listingId: inactiveVarDraft.id },
      })
    ).rejects.toThrow(/CANNOT_PUBLISH_INACTIVE_VARIANT/)

    const extListing = await salesChannelListingService.createListing({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        productId: activeProduct2Id.toString(),
        externalProductId: 'EXT-P2-999',
        externalSku: 'EXT-SKU-999',
        listingStatus: 'PUBLISHED',
      },
    })

    const unpublished = await salesChannelListingService.unpublishListing({
      companyId,
      actorEmployeeId: managerEmpId,
      data: { channelId, listingId: extListing.id, reason: 'Seasonal pause' },
    })
    expect(unpublished.listingStatus).toBe('UNPUBLISHED')
    expect(unpublished.externalProductId).toBe('EXT-P2-999')
    expect(unpublished.externalSku).toBe('EXT-SKU-999')

    const republished = await salesChannelListingService.publishListing({
      companyId,
      actorEmployeeId: managerEmpId,
      data: { channelId, listingId: extListing.id },
    })
    expect(republished.listingStatus).toBe('PUBLISHED')
    expect(republished.externalProductId).toBe('EXT-P2-999')
    expect(republished.externalSku).toBe('EXT-SKU-999')
  })

  it('supports BULK_PUBLISH_LISTINGS ApprovalPolicy holds and chunked high-speed bulk publish (105 products)', async () => {
    const bulkProducts: bigint[] = []
    for (let i = 0; i < 105; i++) {
      const p = await prisma.product.create({
        data: {
          companyId,
          productCode: `BLK-${suffix}-${i}`,
          name: `Bulk Item ${suffix} #${i}`,
          categoryId,
          baseUomId: uomId,
          primarySku: `BSKU-${suffix}-${i}`,
          status: 'ACTIVE',
        },
      })
      bulkProducts.push(p.id)
    }

    const policy = await prisma.approvalPolicy.create({
      data: {
        name: `Bulk Publish Approval ${suffix}`,
        documentType: 'BULK_PUBLISH_LISTINGS',
        approvalLevel: 1,
        requiredPermissionKey: 'sales_channels.listings.bulk_publish',
        minQuantity: 100,
        isActive: true,
      },
    })
    bulkPolicyId = policy.id

    const holdRes = await salesChannelListingService.bulkTransitionListings({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        targetStatus: 'PUBLISHED',
        items: bulkProducts.map((id) => ({ productId: id.toString(), productVariantId: null })),
        reason: 'Launch catalog wave',
      },
    })
    expect(holdRes.pendingApprovalRequestId).toBeTruthy()
    expect(holdRes.succeededCount).toBe(0)

    await expect(
      salesChannelApprovalService.decideApprovalRequest({
        companyId,
        approverEmployeeId: managerEmpId,
        data: {
          approvalRequestId: holdRes.pendingApprovalRequestId!,
          decision: 'APPROVED',
        },
      })
    ).rejects.toThrow(/SEPARATION_OF_DUTIES/)

    const decided = await salesChannelApprovalService.decideApprovalRequest({
      companyId,
      approverEmployeeId: approverEmpId,
      data: {
        approvalRequestId: holdRes.pendingApprovalRequestId!,
        decision: 'APPROVED',
        decisionNotes: 'Approved batch wave',
      },
    })
    expect(decided.status).toBe('APPROVED')

    const listedPage = await salesChannelListingService.listListings(companyId, {
      channelId,
      listingStatus: 'PUBLISHED',
      page: 1,
      pageSize: 25,
    })
    expect(listedPage.items.length).toBe(25)
    expect(listedPage.total).toBeGreaterThanOrEqual(105)

    // Deactivate approval policy and test direct chunked unpublish + picker filtering
    await prisma.approvalPolicy.update({
      where: { id: policy.id },
      data: { isActive: false },
    })

    const unpublishRes = await salesChannelListingService.bulkTransitionListings({
      companyId,
      actorEmployeeId: managerEmpId,
      data: {
        channelId,
        targetStatus: 'UNPUBLISHED',
        items: bulkProducts.slice(0, 10).map((id) => ({
          productId: id.toString(),
          productVariantId: null,
        })),
      },
    })
    expect(unpublishRes.succeededCount).toBe(10)
    expect(unpublishRes.failedCount).toBe(0)

    const pickerRes = await salesChannelListingService.listActiveCatalogPicker({
      companyId,
      channelId,
      search: `Draft Item ${suffix}`,
      page: 1,
      pageSize: 10,
    })
    expect(pickerRes.total).toBe(0)
  })
})

