import { prisma } from '@/lib/db/prisma'
import type { CreateProductInput, UpdateProductInput, ProductFilter } from '../schemas/product.schema'
import type { ProductDetailDto, ProductSummaryDto } from '../types/products.types'
import { mapProductImageDto } from './product-images.service'
import { TaxValidationService } from '@/modules/taxes/services/tax-validation.service'
import { TaxAuditService } from '@/modules/taxes/services/tax-audit.service'

export class SkuCollisionError extends Error {
  constructor(sku: string, reason = 'already in use or previously retired') {
    super(`SKU '${sku}' cannot be assigned because it is ${reason}`)
    this.name = 'SkuCollisionError'
  }
}

export class ProductLockedError extends Error {
  constructor(message = 'Product master record is locked while pending governance approval') {
    super(message)
    this.name = 'ProductLockedError'
  }
}

export class ProductsService {
  /**
   * Helper: Normalize SKU (uppercase, strip all whitespace)
   */
  static normalizeSku(sku: string): string {
    return sku.trim().toUpperCase().replace(/\s+/g, '')
  }

  /**
   * Verify that a SKU has never been used or retired in this company
   */
  static async assertSkuAvailable(
    companyId: bigint,
    sku: string,
    excludeProductId?: bigint,
    excludeVariantId?: bigint
  ): Promise<void> {
    const normalized = this.normalizeSku(sku)

    // 1. Check in-use product primary SKUs
    const existingProduct = await prisma.product.findFirst({
      where: {
        companyId,
        primarySku: { equals: sku, mode: 'insensitive' },
        deletedAt: null,
        ...(excludeProductId ? { id: { not: excludeProductId } } : {}),
      },
      select: { id: true, productCode: true },
    })

    if (existingProduct) {
      throw new SkuCollisionError(sku, `in active use by product ${existingProduct.productCode}`)
    }

    // 2. Check in-use variant SKUs
    const existingVariant = await prisma.productVariant.findFirst({
      where: {
        companyId,
        sku: { equals: sku, mode: 'insensitive' },
        deletedAt: null,
        ...(excludeVariantId ? { id: { not: excludeVariantId } } : {}),
      },
      select: { id: true, variantCode: true },
    })

    if (existingVariant) {
      throw new SkuCollisionError(sku, `in active use by variant ${existingVariant.variantCode}`)
    }

    // 3. Check historical SKU registry (prevent reusing retired SKUs)
    const retiredSku = await prisma.productSkuHistory.findFirst({
      where: {
        companyId,
        normalizedSku: normalized,
        isCurrent: false,
        ...(excludeProductId ? { productId: { not: excludeProductId } } : {}),
      },
      select: { id: true, sku: true },
    })

    if (retiredSku) {
      throw new SkuCollisionError(
        sku,
        'was previously used and retired. Reissuing retired SKUs is strictly prohibited.'
      )
    }
  }

  /**
   * Create Product Master record with initial SKU history & audit log
   */
  static async createProduct(
    companyId: bigint,
    employeeId: bigint | null,
    input: CreateProductInput
  ): Promise<ProductDetailDto> {
    // 1. Verify category belongs to company
    const category = await prisma.productCategory.findUnique({
      where: { id: BigInt(input.categoryId) },
    })
    if (!category || category.companyId !== companyId || category.deletedAt !== null) {
      throw new Error(`Category ID ${input.categoryId} not found or inactive`)
    }

    // 2. Verify brand if provided
    if (input.brandId) {
      const brand = await prisma.brand.findUnique({
        where: { id: BigInt(input.brandId) },
      })
      if (!brand || brand.companyId !== companyId || brand.deletedAt !== null) {
        throw new Error(`Brand ID ${input.brandId} not found or inactive`)
      }
    }

    // 3. Verify base UOM exists
    const uom = await prisma.unitOfMeasure.findUnique({
      where: { id: BigInt(input.baseUomId) },
    })
    if (!uom || !uom.isActive) {
      throw new Error(`Base Unit of Measure ID ${input.baseUomId} not found or inactive`)
    }

    if (input.defaultTaxId) {
      await TaxValidationService.assertTaxBelongsToCompany(
        prisma,
        companyId,
        BigInt(input.defaultTaxId),
      )
    }

    // 4. Verify SKU uniqueness
    await this.assertSkuAvailable(companyId, input.primarySku)

    const normalizedSku = this.normalizeSku(input.primarySku)

    // 5. Transactional creation: Product + SkuHistory + ApprovalHistory
    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          companyId,
          productCode: input.productCode.trim().toUpperCase(),
          name: input.name.trim(),
          nameAr: input.nameAr?.trim() || null,
          description: input.description?.trim() || null,
          categoryId: BigInt(input.categoryId),
          brandId: input.brandId ? BigInt(input.brandId) : null,
          productType: input.productType,
          status: 'DRAFT',
          hasVariants: input.hasVariants,
          baseUomId: BigInt(input.baseUomId),
          defaultTaxId: input.defaultTaxId ? BigInt(input.defaultTaxId) : null,
          storageConditionId: input.storageConditionId || null,
          isFragile: input.isFragile,
          requiresRefrigeration: input.requiresRefrigeration,
          minStorageTemp: input.minStorageTemp ?? null,
          maxStorageTemp: input.maxStorageTemp ?? null,
          trackExpiration: input.trackExpiration,
          trackBatchLot: input.trackBatchLot,
          trackSerialNumber: input.trackSerialNumber,
          primarySku: input.primarySku.trim(),
          imageUrl: input.imageUrl || null,
          galleryUrls: input.galleryUrls || [],
          createdByEmployeeId: employeeId,
          updatedByEmployeeId: employeeId,
        },
        include: {
          category: { select: { name: true } },
          brand: { select: { name: true } },
          baseUom: { select: { name: true, code: true } },
          defaultTax: {
            include: {
              taxRates: {
                where: { effectiveFrom: { lte: new Date() } },
                orderBy: { effectiveFrom: 'desc' },
                take: 1,
              },
            },
          },
          storageCondition: { select: { name: true } },
          createdByEmployee: { select: { firstName: true, lastName: true } },
        },
      })

      // Insert immutable SKU history entry
      await tx.productSkuHistory.create({
        data: {
          companyId,
          productId: product.id,
          sku: product.primarySku,
          normalizedSku,
          isCurrent: true,
          effectiveFrom: new Date(),
          changeReason: 'Initial Product Master creation',
          changedByEmployeeId: employeeId,
        },
      })

      if (product.defaultTaxId) {
        await tx.productTax.create({
          data: {
            companyId,
            productId: product.id,
            taxId: product.defaultTaxId,
            priority: 1,
            isActive: true,
            createdByEmployeeId: employeeId,
          },
        })
        await TaxAuditService.record(tx, {
          companyId,
          actorEmployeeId: employeeId,
          action: 'ASSIGNMENT_UPDATE',
          entityType: 'PRODUCT_TAX',
          entityId: product.id.toString(),
          afterState: [{ taxId: product.defaultTaxId.toString(), priority: 1, isActive: true }],
        })
      }

      // Insert configured attributes if provided
      if (input.configuredAttributes && input.configuredAttributes.length > 0) {
        for (const [idx, ca] of input.configuredAttributes.entries()) {
          const createdPca = await tx.productConfiguredAttribute.create({
            data: {
              productId: product.id,
              attributeId: BigInt(ca.attributeId),
              sortOrder: ca.sortOrder ?? idx,
            },
          })
          if (ca.attributeValueIds && ca.attributeValueIds.length > 0) {
            await tx.productConfiguredAttributeValue.createMany({
              data: ca.attributeValueIds.map((vId) => ({
                configuredAttributeId: createdPca.id,
                attributeValueId: BigInt(vId),
              })),
            })
          }
        }

        return tx.product.findUniqueOrThrow({
          where: { id: product.id },
          include: {
            category: { select: { name: true } },
            brand: { select: { name: true } },
            baseUom: { select: { name: true, code: true } },
            defaultTax: {
              include: {
                taxRates: {
                  where: { effectiveFrom: { lte: new Date() } },
                  orderBy: { effectiveFrom: 'desc' },
                  take: 1,
                },
              },
            },
            storageCondition: { select: { name: true } },
            createdByEmployee: { select: { firstName: true, lastName: true } },
            images: {
              orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            },
            configuredAttributes: {
              orderBy: { sortOrder: 'asc' },
              include: {
                attribute: {
                  include: {
                    uomCategory: { select: { id: true, name: true } },
                  },
                },
                values: {
                  include: {
                    attributeValue: true,
                  },
                },
              },
            },
          },
        })
      }

      return product
    })

    return this.mapToDetailDto(result, 0)
  }

  /**
   * Update Product Master record
   */
  static async updateProduct(
    companyId: bigint,
    employeeId: bigint | null,
    input: UpdateProductInput
  ): Promise<ProductDetailDto> {
    const productId = BigInt(input.id)
    const existing = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!existing || existing.companyId !== companyId || existing.deletedAt !== null) {
      throw new Error(`Product ID ${input.id} not found`)
    }

    if (existing.status === 'PENDING_APPROVAL') {
      throw new ProductLockedError()
    }

    // SKU alteration logic
    let shouldUpdateSku = false
    if (input.primarySku && input.primarySku.trim() !== existing.primarySku) {
      shouldUpdateSku = true
      await this.assertSkuAvailable(companyId, input.primarySku, productId)
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (shouldUpdateSku) {
        // Retire current SKU in history
        await tx.productSkuHistory.updateMany({
          where: { productId, isCurrent: true, variantId: null },
          data: {
            isCurrent: false,
            effectiveTo: new Date(),
          },
        })

        // Insert new current SKU in history
        await tx.productSkuHistory.create({
          data: {
            companyId,
            productId,
            sku: input.primarySku!.trim(),
            normalizedSku: this.normalizeSku(input.primarySku!),
            isCurrent: true,
            effectiveFrom: new Date(),
            changeReason: 'Product Master primary SKU updated',
            changedByEmployeeId: employeeId,
          },
        })
      }

      if (input.configuredAttributes !== undefined) {
        await tx.productConfiguredAttribute.deleteMany({
          where: { productId },
        })
        for (const [idx, ca] of input.configuredAttributes.entries()) {
          const createdPca = await tx.productConfiguredAttribute.create({
            data: {
              productId,
              attributeId: BigInt(ca.attributeId),
              sortOrder: ca.sortOrder ?? idx,
            },
          })
          if (ca.attributeValueIds && ca.attributeValueIds.length > 0) {
            await tx.productConfiguredAttributeValue.createMany({
              data: ca.attributeValueIds.map((vId) => ({
                configuredAttributeId: createdPca.id,
                attributeValueId: BigInt(vId),
              })),
            })
          }
        }
      }

      if (input.defaultTaxId !== undefined) {
        if (input.defaultTaxId) {
          await TaxValidationService.assertTaxBelongsToCompany(
            tx,
            companyId,
            BigInt(input.defaultTaxId),
          )
        }
        const existingCount = await tx.productTax.count({ where: { productId } })
        if (existingCount <= 1) {
          await tx.productTax.deleteMany({ where: { productId } })
          if (input.defaultTaxId) {
            await tx.productTax.create({
              data: {
                companyId,
                productId,
                taxId: BigInt(input.defaultTaxId),
                priority: 1,
                isActive: true,
                createdByEmployeeId: employeeId,
              },
            })
          }
          await TaxAuditService.record(tx, {
            companyId,
            actorEmployeeId: employeeId,
            action: 'ASSIGNMENT_UPDATE',
            entityType: 'PRODUCT_TAX',
            entityId: productId.toString(),
            afterState: input.defaultTaxId
              ? [{ taxId: input.defaultTaxId, priority: 1, isActive: true }]
              : [],
          })
        }
      }

      return tx.product.update({
        where: { id: productId },
        data: {
          productCode: input.productCode ? input.productCode.trim().toUpperCase() : undefined,
          name: input.name ? input.name.trim() : undefined,
          nameAr: input.nameAr !== undefined ? input.nameAr?.trim() || null : undefined,
          description: input.description !== undefined ? input.description?.trim() || null : undefined,
          categoryId: input.categoryId ? BigInt(input.categoryId) : undefined,
          brandId: input.brandId !== undefined ? (input.brandId ? BigInt(input.brandId) : null) : undefined,
          productType: input.productType,
          hasVariants: input.hasVariants,
          baseUomId: input.baseUomId ? BigInt(input.baseUomId) : undefined,
          defaultTaxId: input.defaultTaxId !== undefined ? (input.defaultTaxId ? BigInt(input.defaultTaxId) : null) : undefined,
          storageConditionId: input.storageConditionId !== undefined ? input.storageConditionId : undefined,
          isFragile: input.isFragile,
          requiresRefrigeration: input.requiresRefrigeration,
          minStorageTemp: input.minStorageTemp,
          maxStorageTemp: input.maxStorageTemp,
          trackExpiration: input.trackExpiration,
          trackBatchLot: input.trackBatchLot,
          trackSerialNumber: input.trackSerialNumber,
          primarySku: shouldUpdateSku ? input.primarySku!.trim() : undefined,
          imageUrl: input.imageUrl !== undefined ? input.imageUrl || null : undefined,
          galleryUrls: input.galleryUrls,
          updatedByEmployeeId: employeeId,
        },
        include: {
          category: { select: { name: true } },
          brand: { select: { name: true } },
          baseUom: { select: { name: true, code: true } },
          defaultTax: {
            include: {
              taxRates: {
                where: { effectiveFrom: { lte: new Date() } },
                orderBy: { effectiveFrom: 'desc' },
                take: 1,
              },
            },
          },
          storageCondition: { select: { name: true } },
          createdByEmployee: { select: { firstName: true, lastName: true } },
          images: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
          },
          configuredAttributes: {
            orderBy: { sortOrder: 'asc' },
            include: {
              attribute: {
                include: {
                  uomCategory: { select: { id: true, name: true } },
                },
              },
              values: {
                include: {
                  attributeValue: true,
                },
              },
            },
          },
          _count: {
            select: { variants: { where: { deletedAt: null } } },
          },
        },
      })
    })

    return this.mapToDetailDto(updated, updated._count?.variants || 0)
  }

  /**
   * Get Product Detail by ID
   */
  static async getProductById(companyId: bigint, id: string): Promise<ProductDetailDto> {
    const product = await prisma.product.findUnique({
      where: { id: BigInt(id) },
      include: {
        category: { select: { name: true } },
        brand: { select: { name: true } },
        baseUom: { select: { name: true, code: true } },
        defaultTax: {
          include: {
            taxRates: {
              where: { effectiveFrom: { lte: new Date() } },
              orderBy: { effectiveFrom: 'desc' },
              take: 1,
            },
          },
        },
        storageCondition: { select: { name: true } },
        createdByEmployee: { select: { firstName: true, lastName: true } },
        images: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        },
        configuredAttributes: {
          orderBy: { sortOrder: 'asc' },
          include: {
            attribute: {
              include: {
                uomCategory: { select: { id: true, name: true } },
              },
            },
            values: {
              include: {
                attributeValue: true,
              },
            },
          },
        },
        _count: {
          select: { variants: { where: { deletedAt: null } } },
        },
      },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new Error(`Product ID ${id} not found`)
    }

    return this.mapToDetailDto(product, product._count.variants)
  }

  /**
   * List and filter products
   */
  static async listProducts(
    companyId: bigint,
    filter: ProductFilter
  ): Promise<{ data: ProductSummaryDto[]; total: number; page: number; pageSize: number }> {
    const where: any = {
      companyId,
      deletedAt: null,
    }

    if (filter.categoryId) {
      where.categoryId = BigInt(filter.categoryId)
    }

    if (filter.brandId) {
      where.brandId = BigInt(filter.brandId)
    }

    if (filter.productType) {
      where.productType = filter.productType
    }

    if (filter.status) {
      where.status = filter.status
    }

    if (filter.hasVariants !== undefined) {
      where.hasVariants = filter.hasVariants
    }

    if (filter.search) {
      const term = filter.search.trim()
      where.OR = [
        { productCode: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
        { nameAr: { contains: term, mode: 'insensitive' } },
        { primarySku: { contains: term, mode: 'insensitive' } },
        { barcodes: { some: { barcode: { contains: term, mode: 'insensitive' } } } },
      ]
    }

    const skip = (filter.page - 1) * filter.pageSize
    const take = filter.pageSize

    const [total, items] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: { [filter.sortBy]: filter.sortOrder },
        include: {
          category: { select: { name: true } },
          brand: { select: { name: true } },
          baseUom: { select: { name: true, code: true } },
          _count: {
            select: {
              variants: { where: { deletedAt: null } },
              images: true,
            },
          },
        },
      }),
    ])

    const data: ProductSummaryDto[] = items.map((p) => {
      const galleryUrls = p.galleryUrls || []
      const imageCount =
        p._count.images > 0
          ? p._count.images
          : galleryUrls.length > 0
            ? galleryUrls.length
            : p.imageUrl
              ? 1
              : 0

      return {
        id: p.id.toString(),
        companyId: p.companyId.toString(),
        productCode: p.productCode,
        name: p.name,
        nameAr: p.nameAr,
        categoryId: p.categoryId.toString(),
        categoryName: p.category.name,
        brandId: p.brandId?.toString() || null,
        brandName: p.brand?.name || null,
        productType: p.productType,
        status: p.status,
        hasVariants: p.hasVariants,
        baseUomId: p.baseUomId.toString(),
        baseUomCode: p.baseUom.code,
        baseUomName: p.baseUom.name,
        primarySku: p.primarySku,
        imageUrl: p.imageUrl,
        galleryUrls,
        imageCount,
        variantCount: p._count.variants,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }
    })

    return {
      data,
      total,
      page: filter.page,
      pageSize: filter.pageSize,
    }
  }

  private static mapToDetailDto(product: any, variantCount: number): ProductDetailDto {
    const taxRate = product.defaultTax?.taxRates?.[0]?.rate
      ? (Number(product.defaultTax.taxRates[0].rate) * 100).toFixed(2) + '%'
      : null

    return {
      id: product.id.toString(),
      companyId: product.companyId.toString(),
      productCode: product.productCode,
      name: product.name,
      nameAr: product.nameAr,
      description: product.description,
      categoryId: product.categoryId.toString(),
      categoryName: product.category?.name || '',
      brandId: product.brandId?.toString() || null,
      brandName: product.brand?.name || null,
      productType: product.productType,
      status: product.status,
      hasVariants: product.hasVariants,
      baseUomId: product.baseUomId.toString(),
      baseUomCode: product.baseUom?.code || '',
      baseUomName: product.baseUom?.name || '',
      defaultTaxId: product.defaultTaxId?.toString() || null,
      defaultTaxName: product.defaultTax?.name || null,
      defaultTaxRate: taxRate,
      storageConditionId: product.storageConditionId,
      storageConditionName: product.storageCondition?.name || null,
      isFragile: product.isFragile,
      requiresRefrigeration: product.requiresRefrigeration,
      minStorageTemp: product.minStorageTemp ? Number(product.minStorageTemp) : null,
      maxStorageTemp: product.maxStorageTemp ? Number(product.maxStorageTemp) : null,
      trackExpiration: product.trackExpiration,
      trackBatchLot: product.trackBatchLot,
      trackSerialNumber: product.trackSerialNumber,
      primarySku: product.primarySku,
      imageUrl: product.imageUrl,
      galleryUrls: product.galleryUrls || [],
      imageCount: Array.isArray(product.images)
        ? product.images.length
        : product.galleryUrls?.length || (product.imageUrl ? 1 : 0),
      images: Array.isArray(product.images)
        ? product.images.map(mapProductImageDto)
        : [],
      createdByEmployeeId: product.createdByEmployeeId?.toString() || null,
      createdByName: product.createdByEmployee
        ? `${product.createdByEmployee.firstName} ${product.createdByEmployee.lastName}`
        : null,
      updatedByEmployeeId: product.updatedByEmployeeId?.toString() || null,
      configuredAttributes: product.configuredAttributes
        ? product.configuredAttributes.map((pca: any) => ({
            id: pca.id.toString(),
            productId: pca.productId.toString(),
            attributeId: pca.attributeId.toString(),
            attributeCode: pca.attribute.code,
            attributeName: pca.attribute.name,
            attributeNameAr: pca.attribute.nameAr,
            displayType: pca.attribute.displayType,
            uomCategoryId: pca.attribute.uomCategoryId,
            sortOrder: pca.sortOrder,
            values: pca.values.map((v: any) => ({
              id: v.attributeValue.id.toString(),
              attributeId: v.attributeValue.attributeId.toString(),
              code: v.attributeValue.code,
              value: v.attributeValue.value,
              valueAr: v.attributeValue.valueAr,
              colorHex: v.attributeValue.colorHex,
              sortOrder: v.attributeValue.sortOrder,
              isActive: v.attributeValue.isActive,
            })),
          }))
        : [],
      variantCount,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    }
  }
}

