import { prisma } from '@/lib/db/prisma'
import type {
  CreateAttributeInput,
  UpdateAttributeInput,
  GenerateMatrixInput,
  BulkCreateVariantsInput,
  ConfigureProductAttributes,
} from '../schemas/variant.schema'
import type {
  ProductAttributeDto,
  ProductVariantDto,
  MatrixCombinationPreviewDto,
  ProductConfiguredAttributeDto,
} from '../types/products.types'

export class VariantError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'VariantError'
  }
}

function cartesianProduct<T>(arrays: T[][]): T[][] {
  if (arrays.length === 0) return []
  return arrays.reduce<T[][]>(
    (acc, curr) => acc.flatMap((prev) => curr.map((item) => [...prev, item])),
    [[]]
  )
}

export class VariantsService {
  /**
   * Create an attribute with its allowable values
   */
  static async createAttribute(
    companyId: bigint,
    input: CreateAttributeInput
  ): Promise<ProductAttributeDto> {
    const existing = await prisma.productAttribute.findUnique({
      where: {
        companyId_code: {
          companyId,
          code: input.code.toUpperCase(),
        },
      },
    })

    if (existing) {
      throw new VariantError(`Attribute code '${input.code}' already exists in your company`)
    }

    const attribute = await prisma.$transaction(async (tx) => {
      const created = await tx.productAttribute.create({
        data: {
          companyId,
          code: input.code.toUpperCase(),
          name: input.name,
          nameAr: input.nameAr || null,
          displayType: input.displayType,
          uomCategoryId: input.uomCategoryId ?? null,
          isActive: true,
          values: {
            create: input.values.map((v, index) => ({
              code: v.code.toUpperCase(),
              value: v.value,
              valueAr: v.valueAr || null,
              colorHex: v.colorHex || null,
              sortOrder: v.sortOrder ?? index,
              isActive: true,
            })),
          },
        },
        include: {
          uomCategory: { select: { id: true, name: true } },
          values: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      })
      return created
    })

    return {
      id: attribute.id.toString(),
      companyId: attribute.companyId.toString(),
      code: attribute.code,
      name: attribute.name,
      nameAr: attribute.nameAr,
      displayType: attribute.displayType,
      uomCategoryId: attribute.uomCategoryId,
      uomCategoryName: attribute.uomCategory?.name || null,
      isActive: attribute.isActive,
      values: attribute.values.map((v) => ({
        id: v.id.toString(),
        attributeId: v.attributeId.toString(),
        code: v.code,
        value: v.value,
        valueAr: v.valueAr,
        colorHex: v.colorHex,
        sortOrder: v.sortOrder,
        isActive: v.isActive,
      })),
    }
  }

  /**
   * Update an existing attribute and its allowable values
   */
  static async updateAttribute(
    companyId: bigint,
    input: UpdateAttributeInput
  ): Promise<ProductAttributeDto> {
    const attributeId = BigInt(input.id)
    const existing = await prisma.productAttribute.findUnique({
      where: { id: attributeId },
      include: { values: true },
    })

    if (!existing || existing.companyId !== companyId) {
      throw new VariantError(`Attribute ID ${input.id} not found in your company`)
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (input.values && input.values.length > 0) {
        const inputCodes = new Set(input.values.map((v) => v.code.toUpperCase()))
        // Deactivate or delete omitted values
        for (const existingVal of existing.values) {
          if (!inputCodes.has(existingVal.code.toUpperCase())) {
            const isUsed = await tx.productVariantAttributeValue.count({
              where: { attributeValueId: existingVal.id },
            })
            if (isUsed > 0) {
              await tx.productAttributeValue.update({
                where: { id: existingVal.id },
                data: { isActive: false },
              })
            } else {
              await tx.productConfiguredAttributeValue.deleteMany({
                where: { attributeValueId: existingVal.id },
              })
              await tx.productAttributeValue.delete({
                where: { id: existingVal.id },
              })
            }
          }
        }

        for (const [index, val] of input.values.entries()) {
          const valCode = val.code.toUpperCase()
          const existingVal = existing.values.find((v) => v.code.toUpperCase() === valCode)
          if (existingVal) {
            await tx.productAttributeValue.update({
              where: { id: existingVal.id },
              data: {
                value: val.value,
                valueAr: val.valueAr || null,
                colorHex: val.colorHex || null,
                sortOrder: val.sortOrder ?? index,
                isActive: true,
              },
            })
          } else {
            await tx.productAttributeValue.create({
              data: {
                attributeId,
                code: valCode,
                value: val.value,
                valueAr: val.valueAr || null,
                colorHex: val.colorHex || null,
                sortOrder: val.sortOrder ?? index,
                isActive: true,
              },
            })
          }
        }
      }

      return tx.productAttribute.update({
        where: { id: attributeId },
        data: {
          name: input.name ? input.name.trim() : undefined,
          nameAr: input.nameAr !== undefined ? input.nameAr?.trim() || null : undefined,
          displayType: input.displayType,
          uomCategoryId: input.uomCategoryId !== undefined ? input.uomCategoryId : undefined,
          isActive: input.isActive !== undefined ? input.isActive : undefined,
        },
        include: {
          uomCategory: { select: { id: true, name: true } },
          values: {
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
          },
        },
      })
    })

    return {
      id: updated.id.toString(),
      companyId: updated.companyId.toString(),
      code: updated.code,
      name: updated.name,
      nameAr: updated.nameAr,
      displayType: updated.displayType,
      uomCategoryId: updated.uomCategoryId,
      uomCategoryName: updated.uomCategory?.name || null,
      isActive: updated.isActive,
      values: updated.values.map((v) => ({
        id: v.id.toString(),
        attributeId: v.attributeId.toString(),
        code: v.code,
        value: v.value,
        valueAr: v.valueAr,
        colorHex: v.colorHex,
        sortOrder: v.sortOrder,
        isActive: v.isActive,
      })),
    }
  }

  /**
   * Delete an attribute if not in use by product variants
   */
  static async deleteAttribute(
    companyId: bigint,
    attributeId: string
  ): Promise<{ success: boolean }> {
    const id = BigInt(attributeId)
    const existing = await prisma.productAttribute.findUnique({
      where: { id },
      include: {
        variantValues: { take: 1 },
      },
    })

    if (!existing || existing.companyId !== companyId) {
      throw new VariantError(`Attribute ID ${attributeId} not found in your company`)
    }

    if (existing.variantValues.length > 0) {
      throw new VariantError(
        'Cannot delete attribute because it is in use by product variants. Deactivate it instead.'
      )
    }

    await prisma.productAttribute.delete({
      where: { id },
    })

    return { success: true }
  }

  /**
   * List all attributes and their values for a company
   */
  static async listAttributes(companyId: bigint): Promise<ProductAttributeDto[]> {
    const attributes = await prisma.productAttribute.findMany({
      where: { companyId },
      include: {
        uomCategory: { select: { id: true, name: true } },
        values: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    })

    return attributes.map((attr) => ({
      id: attr.id.toString(),
      companyId: attr.companyId.toString(),
      code: attr.code,
      name: attr.name,
      nameAr: attr.nameAr,
      displayType: attr.displayType,
      uomCategoryId: attr.uomCategoryId,
      uomCategoryName: attr.uomCategory?.name || null,
      isActive: attr.isActive,
      values: attr.values.map((v) => ({
        id: v.id.toString(),
        attributeId: v.attributeId.toString(),
        code: v.code,
        value: v.value,
        valueAr: v.valueAr,
        colorHex: v.colorHex,
        sortOrder: v.sortOrder,
        isActive: v.isActive,
      })),
    }))
  }

  /**
   * Get configured attributes and values for a specific product
   */
  static async getProductConfiguredAttributes(
    companyId: bigint,
    productId: string
  ): Promise<ProductConfiguredAttributeDto[]> {
    const pId = BigInt(productId)
    const product = await prisma.product.findUnique({
      where: { id: pId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new VariantError(`Product ID ${productId} not found`)
    }

    const configured = await prisma.productConfiguredAttribute.findMany({
      where: { productId: pId },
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
      orderBy: { sortOrder: 'asc' },
    })

    return configured.map((pca) => ({
      id: pca.id.toString(),
      productId: pca.productId.toString(),
      attributeId: pca.attributeId.toString(),
      attributeCode: pca.attribute.code,
      attributeName: pca.attribute.name,
      attributeNameAr: pca.attribute.nameAr,
      displayType: pca.attribute.displayType,
      uomCategoryId: pca.attribute.uomCategoryId,
      sortOrder: pca.sortOrder,
      values: pca.values.map((v) => ({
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
  }

  /**
   * Persist configured attributes and values for a specific product
   */
  static async configureProductAttributes(
    companyId: bigint,
    input: ConfigureProductAttributes
  ): Promise<ProductConfiguredAttributeDto[]> {
    const pId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: pId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new VariantError(`Product ID ${input.productId} not found`)
    }

    await prisma.$transaction(async (tx) => {
      await tx.productConfiguredAttribute.deleteMany({
        where: { productId: pId },
      })

      for (const [idx, ca] of input.configuredAttributes.entries()) {
        const attrId = BigInt(ca.attributeId)
        const createdPca = await tx.productConfiguredAttribute.create({
          data: {
            productId: pId,
            attributeId: attrId,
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
    })

    return this.getProductConfiguredAttributes(companyId, input.productId)
  }

  /**
   * Generate Cartesian product permutation matrix preview for selected attribute values
   */
  static async generateMatrixPreview(
    companyId: bigint,
    input: GenerateMatrixInput
  ): Promise<MatrixCombinationPreviewDto[]> {
    const productId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new VariantError(`Product ID ${input.productId} not found`)
    }

    if (!product.hasVariants) {
      throw new VariantError('Product does not have variants enabled (hasVariants = false)')
    }

    // Fetch the selected attribute values
    const selectedIds = input.selectedAttributeValueIds.map((id) => BigInt(id))
    const values = await prisma.productAttributeValue.findMany({
      where: {
        id: { in: selectedIds },
        attribute: { companyId },
      },
      include: {
        attribute: true,
      },
      orderBy: { sortOrder: 'asc' },
    })

    if (values.length === 0) {
      return []
    }

    // Group values by attribute ID
    const attributeGroups = new Map<string, typeof values>()
    for (const val of values) {
      const attrKey = val.attributeId.toString()
      const existing = attributeGroups.get(attrKey) || []
      existing.push(val)
      attributeGroups.set(attrKey, existing)
    }

    const groupArrays = Array.from(attributeGroups.values()).sort((a, b) =>
      a[0].attribute.code.localeCompare(b[0].attribute.code)
    )
    const rawCombinations = cartesianProduct(groupArrays)

    // Fetch existing variants for this product to prevent duplicate combinations
    const existingVariants = await prisma.productVariant.findMany({
      where: { productId, deletedAt: null },
      include: { attributeValues: true },
    })

    const existingCombinationsSet = new Set<string>()
    for (const v of existingVariants) {
      const key = v.attributeValues
        .map((av) => av.attributeValueId.toString())
        .sort()
        .join('-')
      existingCombinationsSet.add(key)
    }

    const previews: MatrixCombinationPreviewDto[] = []

    for (const combo of rawCombinations) {
      const comboKey = combo
        .map((c) => c.id.toString())
        .sort()
        .join('-')
      if (existingCombinationsSet.has(comboKey)) {
        continue // Combination already exists
      }

      const codeSuffix = combo.map((c) => c.code.toUpperCase()).join('-')
      const nameSuffix = combo.map((c) => c.value).join(' / ')
      const variantCode = `${product.productCode}-${codeSuffix}`
      const suggestedSku = `${product.primarySku}-${codeSuffix}`

      previews.push({
        variantCode,
        variantName: `${product.name} - ${nameSuffix}`,
        suggestedSku,
        attributeValueIds: combo.map((c) => c.id.toString()),
        attributesSummary: combo.map((c) => ({
          attributeName: c.attribute.name,
          value: c.value,
          colorHex: c.colorHex,
        })),
      })
    }

    return previews
  }

  /**
   * Bulk persist variant combinations into database with SKU history tracking
   */
  static async bulkCreateVariants(
    companyId: bigint,
    input: BulkCreateVariantsInput
  ): Promise<ProductVariantDto[]> {
    const productId = BigInt(input.productId)
    const product = await prisma.product.findUnique({
      where: { id: productId },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new VariantError(`Product ID ${input.productId} not found`)
    }

    if (!product.hasVariants) {
      throw new VariantError('Product does not have variants enabled')
    }

    // Verify uniqueness of proposed SKUs and codes against existing records
    const inputSkus = input.variants.map((v) => v.sku.trim().toUpperCase())
    const inputCodes = input.variants.map((v) => v.variantCode.trim().toUpperCase())

    // Check duplicate in input
    if (new Set(inputSkus).size !== inputSkus.length) {
      throw new VariantError('Duplicate SKUs found within the proposed variant batch')
    }
    if (new Set(inputCodes).size !== inputCodes.length) {
      throw new VariantError('Duplicate variant codes found within the proposed variant batch')
    }

    // Check collisions in company productVariants and productSkuHistory
    const existingVariantsWithSku = await prisma.productVariant.findFirst({
      where: {
        companyId,
        sku: { in: inputSkus },
        deletedAt: null,
      },
    })
    if (existingVariantsWithSku) {
      throw new VariantError(`SKU '${existingVariantsWithSku.sku}' is already assigned to another variant`)
    }

    const existingSkuHistory = await prisma.productSkuHistory.findFirst({
      where: {
        companyId,
        normalizedSku: { in: inputSkus },
      },
    })
    if (existingSkuHistory) {
      throw new VariantError(
        `SKU '${existingSkuHistory.sku}' has been historically used and cannot be reissued`
      )
    }

    // Also verify against primarySku of any product in company
    const existingProductSku = await prisma.product.findFirst({
      where: {
        companyId,
        primarySku: { in: inputSkus },
        deletedAt: null,
      },
    })
    if (existingProductSku) {
      throw new VariantError(`SKU '${existingProductSku.primarySku}' is already used as a product primary SKU`)
    }

    // Verify attribute value IDs exist
    const allAttrValueIds = Array.from(
      new Set(input.variants.flatMap((v) => v.attributeValueIds.map((id) => BigInt(id))))
    )
    const dbAttrValues = await prisma.productAttributeValue.findMany({
      where: { id: { in: allAttrValueIds } },
    })
    const attrValueMap = new Map<string, { attributeId: bigint; attributeValueId: bigint }>()
    for (const av of dbAttrValues) {
      attrValueMap.set(av.id.toString(), {
        attributeId: av.attributeId,
        attributeValueId: av.id,
      })
    }

    const createdVariants = await prisma.$transaction(async (tx) => {
      const results = []

      for (const v of input.variants) {
        const variant = await tx.productVariant.create({
          data: {
            companyId,
            productId,
            variantCode: v.variantCode.trim().toUpperCase(),
            variantName: v.variantName.trim(),
            variantNameAr: v.variantNameAr?.trim() || null,
            sku: v.sku.trim().toUpperCase(),
            isActive: true,
          },
        })

        // Link attribute values
        for (const attrValId of v.attributeValueIds) {
          const mapping = attrValueMap.get(attrValId)
          if (mapping) {
            await tx.productVariantAttributeValue.create({
              data: {
                variantId: variant.id,
                attributeId: mapping.attributeId,
                attributeValueId: mapping.attributeValueId,
              },
            })
          }
        }

        // Record immutable SKU history
        await tx.productSkuHistory.create({
          data: {
            companyId,
            productId,
            variantId: variant.id,
            sku: variant.sku,
            normalizedSku: variant.sku,
            isCurrent: true,
            changeReason: 'Initial variant creation via matrix generator',
          },
        })

        results.push(variant)
      }

      return results
    })

    return this.getProductVariants(companyId, input.productId)
  }

  /**
   * Retrieve all variants for a product
   */
  static async getProductVariants(
    companyId: bigint,
    productId: string
  ): Promise<ProductVariantDto[]> {
    const variants = await prisma.productVariant.findMany({
      where: {
        companyId,
        productId: BigInt(productId),
        deletedAt: null,
      },
      include: {
        tax: {
          select: {
            id: true,
            name: true,
            taxRates: {
              where: { effectiveFrom: { lte: new Date() } },
              orderBy: { effectiveFrom: 'desc' },
              take: 1,
            },
          },
        },
        baseUom: { select: { id: true, name: true } },
        attributeValues: {
          include: {
            attribute: { select: { id: true, name: true, code: true } },
            attributeValue: {
              select: { id: true, code: true, value: true, valueAr: true, colorHex: true },
            },
          },
        },
      },
      orderBy: { variantCode: 'asc' },
    })

    return variants.map((v) => ({
      id: v.id.toString(),
      productId: v.productId.toString(),
      companyId: v.companyId.toString(),
      variantCode: v.variantCode,
      variantName: v.variantName,
      variantNameAr: v.variantNameAr,
      sku: v.sku,
      taxId: v.taxId ? v.taxId.toString() : null,
      taxAssignmentMode: v.taxAssignmentMode as 'INHERIT' | 'OVERRIDE',
      taxName: v.tax?.name || null,
      taxRate: v.tax?.taxRates?.[0]?.rate ? v.tax.taxRates[0].rate.toString() : null,
      baseUomId: v.baseUomId ? v.baseUomId.toString() : null,
      baseUomName: v.baseUom?.name || null,
      imageUrl: v.imageUrl,
      isActive: v.isActive,
      attributeValues: v.attributeValues.map((av) => ({
        attributeId: av.attribute.id.toString(),
        attributeName: av.attribute.name,
        attributeValueId: av.attributeValue.id.toString(),
        value: av.attributeValue.value,
        valueAr: av.attributeValue.valueAr,
        colorHex: av.attributeValue.colorHex,
      })),
      createdAt: v.createdAt.toISOString(),
      updatedAt: v.updatedAt.toISOString(),
    }))
  }

  /**
   * Toggle variant active status
   */
  static async toggleVariantStatus(
    companyId: bigint,
    variantId: string,
    isActive: boolean
  ): Promise<ProductVariantDto> {
    const id = BigInt(variantId)
    const variant = await prisma.productVariant.findUnique({
      where: { id },
      include: { product: true },
    })

    if (!variant || variant.companyId !== companyId || variant.deletedAt !== null) {
      throw new VariantError(`Variant ID ${variantId} not found`)
    }

    await prisma.productVariant.update({
      where: { id },
      data: { isActive },
    })

    const list = await this.getProductVariants(companyId, variant.productId.toString())
    const updated = list.find((v) => v.id === variantId)
    if (!updated) {
      throw new VariantError('Variant not found after status update')
    }
    return updated
  }
}
