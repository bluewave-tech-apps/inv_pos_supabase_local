import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { PricingResolutionService } from '@/modules/pricing/services/pricing-resolution.service'

export interface SimulatorBranchOption {
  id: string
  branchCode: string
  name: string
  isActive: boolean
  branchTypeId: number
  branchTypeCode: string
  branchTypeName: string
}

export interface SimulatorPromotionOption {
  id: string
  code: string
  name: string
  promotionType: string
  status: string
  priority: number
  isStackable: boolean
  isExclusive: boolean
  validFrom: string
  validTo: string
  requiresCoupon: boolean
}

export interface SimulatorCategoryOption {
  id: string
  code: string
  name: string
  nameAr: string | null
}

export interface SimulatorBrandOption {
  id: string
  code: string
  name: string
  nameAr: string | null
}

export interface SimulatorCustomerGroupOption {
  id: string
  code: string
  name: string
  discountPercent: string
  defaultPriceListId: string | null
  isActive: boolean
}

export interface SimulatorCouponOption {
  id: string
  code: string
  codeNormalized: string
  status: string
  campaignName: string
  promotionId: string
  promotionCode: string
  promotionName: string
  validFrom: string
  validTo: string
  maxRedemptions: number
  currentRedemptions: number
}

export interface SimulatorBootstrapData {
  branches: SimulatorBranchOption[]
  promotions: SimulatorPromotionOption[]
  categories: SimulatorCategoryOption[]
  brands: SimulatorBrandOption[]
  customerGroups: SimulatorCustomerGroupOption[]
  coupons: SimulatorCouponOption[]
}

export interface SimulatorProductSearchParams {
  search?: string
  categoryId?: string
  brandId?: string
  status?: string
  limit?: number
}

export interface SimulatorProductOption {
  id: string
  productCode: string
  name: string
  nameAr: string | null
  primarySku: string
  status: string
  hasVariants: boolean
  categoryId: string
  categoryName: string
  categoryNameAr: string | null
  brandId: string | null
  brandName: string | null
  brandNameAr: string | null
  baseUomId: string
  baseUomCode: string | null
  variantCount: number
}

export interface SimulatorVariantAttributeValue {
  attributeName: string
  attributeNameAr: string | null
  value: string
  valueAr: string | null
}

export interface SimulatorProductVariantOption {
  id: string
  productId: string
  variantCode: string
  variantName: string
  variantNameAr: string | null
  sku: string
  isActive: boolean
  baseUomId: string | null
  inventoryItemId: string | null
  inventoryCode: string | null
  attributes: SimulatorVariantAttributeValue[]
}

export interface SimulatorLinePriceParams {
  productId: string
  variantId?: string | null
  unitOfMeasureId: string
  branchId?: string | null
  channel?: string
  customerGroupId?: string | null
  quantity?: string
  evaluatedAt?: string
}

export interface SimulatorResolvedPrice {
  unitPrice: string | null
  priceSource: string
  priceListName: string | null
  currencyCode: string | null
}

function toBigIntId(id: string): bigint {
  return BigInt(id.trim())
}

export class PromotionSimulatorLookupService {
  /**
   * Loads real company-scoped reference data for the Promotions Simulator dropdowns.
   */
  async getBootstrapData(companyId: string): Promise<SimulatorBootstrapData> {
    const cid = toBigIntId(companyId)

    const [branches, promotions, categories, brands, customerGroups, coupons] = await Promise.all([
      prisma.branch.findMany({
        where: { companyId: cid },
        include: {
          branchType: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      }),
      prisma.promotion.findMany({
        where: { companyId: cid, deletedAt: null },
        include: {
          couponCampaigns: {
            where: { status: 'ACTIVE' },
            select: { id: true },
            take: 1,
          },
        },
        orderBy: [{ priority: 'asc' }, { updatedAt: 'desc' }],
      }),
      prisma.productCategory.findMany({
        where: { companyId: cid, deletedAt: null, isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.brand.findMany({
        where: { companyId: cid, deletedAt: null, isActive: true },
        orderBy: { name: 'asc' },
      }),
      prisma.customerGroup.findMany({
        where: { companyId: cid, isActive: true },
        orderBy: [{ priority: 'asc' }, { name: 'asc' }],
      }),
      prisma.coupon.findMany({
        where: { companyId: cid },
        include: {
          campaign: {
            select: {
              name: true,
              promotion: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 250,
      }),
    ])

    return {
      branches: branches.map((b) => ({
        id: b.id.toString(),
        branchCode: b.branchCode,
        name: b.name,
        isActive: b.isActive,
        branchTypeId: b.branchTypeId,
        branchTypeCode: b.branchType?.code ?? '',
        branchTypeName: b.branchType?.name ?? '',
      })),
      promotions: promotions.map((p) => ({
        id: p.id.toString(),
        code: p.code,
        name: p.name,
        promotionType: p.promotionType,
        status: p.status,
        priority: p.priority,
        isStackable: p.isStackable,
        isExclusive: p.isExclusive,
        validFrom: p.validFrom.toISOString(),
        validTo: p.validTo.toISOString(),
        requiresCoupon: p.promotionType === 'COUPON_BASED' || (p.couponCampaigns?.length ?? 0) > 0,
      })),
      categories: categories.map((c) => ({
        id: c.id.toString(),
        code: c.code,
        name: c.name,
        nameAr: c.nameAr ?? null,
      })),
      brands: brands.map((b) => ({
        id: b.id.toString(),
        code: b.code,
        name: b.name,
        nameAr: b.nameAr ?? null,
      })),
      customerGroups: customerGroups.map((cg) => ({
        id: cg.id.toString(),
        code: cg.code,
        name: cg.name,
        discountPercent: cg.discountPercent.toString(),
        defaultPriceListId: cg.defaultPriceListId ? cg.defaultPriceListId.toString() : null,
        isActive: cg.isActive,
      })),
      coupons: coupons.map((c) => ({
        id: c.id.toString(),
        code: c.code,
        codeNormalized: c.codeNormalized,
        status: c.status,
        campaignName: c.campaign?.name ?? '',
        promotionId: c.campaign?.promotion?.id ? c.campaign.promotion.id.toString() : '',
        promotionCode: c.campaign?.promotion?.code ?? '',
        promotionName: c.campaign?.promotion?.name ?? '',
        validFrom: c.validFrom.toISOString(),
        validTo: c.validTo.toISOString(),
        maxRedemptions: c.maxRedemptions,
        currentRedemptions: c.currentRedemptions,
      })),
    }
  }

  /**
   * Searches real products for the simulator cart-line selector with optional category, brand, and status filters.
   */
  async searchProducts(
    companyId: string,
    params: SimulatorProductSearchParams,
  ): Promise<SimulatorProductOption[]> {
    const cid = toBigIntId(companyId)
    const trimmedSearch = params.search?.trim()
    const take = Math.min(Math.max(params.limit ?? 150, 1), 300)

    const where: Prisma.ProductWhereInput = {
      companyId: cid,
      deletedAt: null,
    }

    if (params.categoryId && /^\d+$/.test(params.categoryId)) {
      where.categoryId = BigInt(params.categoryId)
    }
    if (params.brandId && /^\d+$/.test(params.brandId)) {
      where.brandId = BigInt(params.brandId)
    }
    if (params.status && params.status !== 'ALL') {
      where.status = params.status as Prisma.ProductWhereInput['status']
    }
    if (trimmedSearch) {
      where.OR = [
        { name: { contains: trimmedSearch, mode: 'insensitive' } },
        { nameAr: { contains: trimmedSearch, mode: 'insensitive' } },
        { productCode: { contains: trimmedSearch, mode: 'insensitive' } },
        { primarySku: { contains: trimmedSearch, mode: 'insensitive' } },
      ]
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, nameAr: true } },
        brand: { select: { id: true, name: true, nameAr: true } },
        baseUom: { select: { id: true, code: true } },
        _count: { select: { variants: { where: { deletedAt: null } } } },
      },
      orderBy: [{ name: 'asc' }],
      take,
    })

    return products.map((p) => ({
      id: p.id.toString(),
      productCode: p.productCode,
      name: p.name,
      nameAr: p.nameAr ?? null,
      primarySku: p.primarySku,
      status: p.status,
      hasVariants: p.hasVariants,
      categoryId: p.categoryId.toString(),
      categoryName: p.category?.name ?? '',
      categoryNameAr: p.category?.nameAr ?? null,
      brandId: p.brandId ? p.brandId.toString() : null,
      brandName: p.brand?.name ?? null,
      brandNameAr: p.brand?.nameAr ?? null,
      baseUomId: p.baseUomId.toString(),
      baseUomCode: p.baseUom?.code ?? null,
      variantCount: p._count?.variants ?? 0,
    }))
  }

  /**
   * Lists real variants for a given product along with attribute labels and primary linked inventory item.
   */
  async listProductVariants(
    companyId: string,
    params: { productId: string; search?: string; onlyActive?: boolean },
  ): Promise<SimulatorProductVariantOption[]> {
    if (!/^\d+$/.test(params.productId)) {
      return []
    }
    const cid = toBigIntId(companyId)
    const pid = toBigIntId(params.productId)
    const trimmedSearch = params.search?.trim()

    const where: Prisma.ProductVariantWhereInput = {
      companyId: cid,
      productId: pid,
      deletedAt: null,
    }
    if (params.onlyActive) {
      where.isActive = true
    }
    if (trimmedSearch) {
      where.OR = [
        { variantName: { contains: trimmedSearch, mode: 'insensitive' } },
        { variantNameAr: { contains: trimmedSearch, mode: 'insensitive' } },
        { variantCode: { contains: trimmedSearch, mode: 'insensitive' } },
        { sku: { contains: trimmedSearch, mode: 'insensitive' } },
      ]
    }

    const variants = await prisma.productVariant.findMany({
      where,
      include: {
        inventoryItems: {
          where: { isArchived: false },
          orderBy: [{ status: 'asc' }, { id: 'asc' }],
          take: 1,
          select: { id: true, inventoryCode: true },
        },
        attributeValues: {
          include: {
            attribute: { select: { name: true, nameAr: true } },
            attributeValue: { select: { value: true, valueAr: true } },
          },
        },
      },
      orderBy: [{ isActive: 'desc' }, { variantName: 'asc' }],
    })

    return variants.map((v) => {
      const primaryInv = v.inventoryItems?.[0] ?? null
      return {
        id: v.id.toString(),
        productId: v.productId.toString(),
        variantCode: v.variantCode,
        variantName: v.variantName,
        variantNameAr: v.variantNameAr ?? null,
        sku: v.sku,
        isActive: v.isActive,
        baseUomId: v.baseUomId ? v.baseUomId.toString() : null,
        inventoryItemId: primaryInv ? primaryInv.id.toString() : null,
        inventoryCode: primaryInv ? primaryInv.inventoryCode : null,
        attributes: (v.attributeValues ?? []).map((av) => ({
          attributeName: av.attribute?.name ?? '',
          attributeNameAr: av.attribute?.nameAr ?? null,
          value: av.attributeValue?.value ?? '',
          valueAr: av.attributeValue?.valueAr ?? null,
        })),
      }
    })
  }

  /**
   * Resolves a real unit price for a simulated cart line via the Pricing Engine,
   * falling back to the latest published active PriceListItem for the product/variant.
   */
  async resolveLinePrice(
    companyId: string,
    params: SimulatorLinePriceParams,
  ): Promise<SimulatorResolvedPrice> {
    if (!/^\d+$/.test(params.productId)) {
      return { unitPrice: null, priceSource: 'MANUAL', priceListName: null, currencyCode: null }
    }

    try {
      const resolved = await PricingResolutionService.resolvePrice({
        companyId,
        productId: params.productId,
        variantId: params.variantId || undefined,
        unitOfMeasureId: params.unitOfMeasureId,
        quantity: params.quantity || '1',
        branchId: params.branchId || undefined,
        customerGroupIds: params.customerGroupId ? [params.customerGroupId] : undefined,
        transactionTimestamp: params.evaluatedAt || new Date().toISOString(),
      })

      if (resolved.status === 'RESOLVED' && resolved.finalUnitPrice != null) {
        return {
          unitPrice: Number(resolved.finalUnitPrice).toFixed(2),
          priceSource: resolved.priceSource || 'PRICE_LIST',
          priceListName: resolved.priceListName ?? null,
          currencyCode: resolved.currencyCode ?? null,
        }
      }
    } catch {
      // Fallback to direct PriceListItem lookup below
    }

    try {
      const cid = toBigIntId(companyId)
      const pid = toBigIntId(params.productId)
      const vid =
        params.variantId && /^\d+$/.test(params.variantId) ? toBigIntId(params.variantId) : null

      const items = await prisma.priceListItem.findMany({
        where: {
          isActive: true,
          productId: pid,
          ...(vid ? { OR: [{ productVariantId: vid }, { productVariantId: null }] } : {}),
          version: {
            status: 'PUBLISHED',
            priceList: {
              companyId: cid,
              status: 'ACTIVE',
            },
          },
        },
        include: {
          version: {
            select: {
              effectiveFrom: true,
              currency: { select: { code: true } },
              priceList: { select: { name: true, isDefault: true } },
            },
          },
        },
        take: 10,
      })

      if (items.length > 0) {
        const sorted = [...items].sort((a, b) => {
          const aExact = vid && a.productVariantId === vid ? 1 : 0
          const bExact = vid && b.productVariantId === vid ? 1 : 0
          if (aExact !== bExact) return bExact - aExact
          const aDef = a.version?.priceList?.isDefault ? 1 : 0
          const bDef = b.version?.priceList?.isDefault ? 1 : 0
          if (aDef !== bDef) return bDef - aDef
          return (
            (b.version?.effectiveFrom?.getTime() ?? 0) - (a.version?.effectiveFrom?.getTime() ?? 0)
          )
        })
        const best = sorted[0]
        return {
          unitPrice: Number(best.unitPrice).toFixed(2),
          priceSource: vid && best.productVariantId === vid ? 'VARIANT' : 'PRODUCT_FALLBACK',
          priceListName: best.version?.priceList?.name ?? null,
          currencyCode: best.version?.currency?.code ?? null,
        }
      }
    } catch {
      // Non-fatal fallback
    }

    return {
      unitPrice: null,
      priceSource: 'MANUAL',
      priceListName: null,
      currencyCode: null,
    }
  }
}

export const promotionSimulatorLookupService = new PromotionSimulatorLookupService()
