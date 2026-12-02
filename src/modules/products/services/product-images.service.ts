import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db/prisma'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import {
  ALLOWED_PRODUCT_IMAGE_MIMES,
  DeleteProductImageInputSchema,
  ListProductImagesInputSchema,
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_IMAGES,
  PRODUCT_IMAGES_BUCKET,
  ReorderProductImagesInputSchema,
  SetPrimaryProductImageInputSchema,
  UploadProductImageInputSchema,
  getExtensionForMime,
  type AllowedProductImageMime,
  type DeleteProductImageInput,
  type ReorderProductImagesInput,
  type SetPrimaryProductImageInput,
  type UploadProductImageInput,
} from '../schemas/product-image.schema'
import type { ProductImageDto } from '../types/products.types'

export class ProductImageValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProductImageValidationError'
  }
}

export class ProductImageLimitError extends Error {
  constructor(message = `A product can have at most ${MAX_PRODUCT_IMAGES} images.`) {
    super(message)
    this.name = 'ProductImageLimitError'
  }
}

export class ProductImageLockedError extends Error {
  constructor(
    message = 'Product images cannot be modified while the product is pending approval or archived.'
  ) {
    super(message)
    this.name = 'ProductImageLockedError'
  }
}

export class ProductImageNotFoundError extends Error {
  constructor(message = 'Product image not found.') {
    super(message)
    this.name = 'ProductImageNotFoundError'
  }
}

const LOCKED_PRODUCT_STATUSES = new Set(['PENDING_APPROVAL', 'ARCHIVED'])

let _bucketEnsured = false

export function resetProductImagesBucketCacheForTest() {
  _bucketEnsured = false
}

export function verifyImageMagicBytes(
  buffer: Buffer,
  mimeType: AllowedProductImageMime
): boolean {
  if (!buffer || buffer.byteLength === 0) return false

  switch (mimeType) {
    case 'image/jpeg':
      return (
        buffer.byteLength >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      )
    case 'image/png':
      return (
        buffer.byteLength >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      )
    case 'image/webp':
      return (
        buffer.byteLength >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      )
    default:
      return false
  }
}

export function mapProductImageDto(row: {
  id: bigint
  productId: bigint
  publicUrl: string
  fileName: string
  mimeType: string
  fileSizeBytes: number
  sortOrder: number
  isPrimary: boolean
  createdAt: Date
}): ProductImageDto {
  return {
    id: row.id.toString(),
    productId: row.productId.toString(),
    publicUrl: row.publicUrl,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    sortOrder: row.sortOrder,
    isPrimary: row.isPrimary,
    createdAt: row.createdAt.toISOString(),
  }
}

async function ensureProductImagesBucket(admin: ReturnType<typeof getSupabaseAdmin>) {
  if (_bucketEnsured) return

  const { data: buckets, error: listError } = await admin.storage.listBuckets()
  if (!listError && Array.isArray(buckets)) {
    const exists = buckets.some(
      (b) => b.id === PRODUCT_IMAGES_BUCKET || b.name === PRODUCT_IMAGES_BUCKET
    )
    if (!exists) {
      const { error: createError } = await admin.storage.createBucket(
        PRODUCT_IMAGES_BUCKET,
        {
          public: true,
          fileSizeLimit: MAX_PRODUCT_IMAGE_BYTES,
          allowedMimeTypes: [...ALLOWED_PRODUCT_IMAGE_MIMES],
        }
      )
      if (
        createError &&
        !createError.message.toLowerCase().includes('already exists')
      ) {
        throw new Error(
          `Failed to initialize storage bucket '${PRODUCT_IMAGES_BUCKET}': ${createError.message}`
        )
      }
    }
    _bucketEnsured = true
  }
}

type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]

async function lockProductAndAssertEditable(
  tx: PrismaTx,
  companyId: bigint,
  productId: bigint
): Promise<{ id: bigint; status: string }> {
  const rows = await tx.$queryRaw<Array<{ id: bigint; status: string }>>`
    SELECT id, status::text AS status
    FROM public.products
    WHERE id = ${productId}
      AND company_id = ${companyId}
      AND deleted_at IS NULL
    FOR UPDATE
  `

  const product = rows?.[0]
  if (!product) {
    throw new ProductImageNotFoundError(`Product ID ${productId.toString()} not found.`)
  }

  if (LOCKED_PRODUCT_STATUSES.has(product.status)) {
    throw new ProductImageLockedError()
  }

  return product
}

async function syncProductMediaFields(
  tx: PrismaTx,
  productId: bigint,
  employeeId?: bigint | null
): Promise<ProductImageDto[]> {
  const images = await tx.productImage.findMany({
    where: { productId },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  })

  const primary = images.find((img) => img.isPrimary) ?? images[0] ?? null
  const galleryUrls = images.map((img) => img.publicUrl)

  await tx.product.update({
    where: { id: productId },
    data: {
      imageUrl: primary ? primary.publicUrl : null,
      galleryUrls,
      ...(employeeId ? { updatedByEmployeeId: employeeId } : {}),
    },
  })

  return images.map(mapProductImageDto)
}

export class ProductImagesService {
  static async listImages(
    companyId: bigint,
    productIdStr: string
  ): Promise<ProductImageDto[]> {
    const parsed = ListProductImagesInputSchema.parse({ productId: productIdStr })
    const productId = BigInt(parsed.productId)

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        companyId,
        deletedAt: null,
      },
      select: { id: true },
    })

    if (!product) {
      throw new ProductImageNotFoundError(`Product ID ${parsed.productId} not found.`)
    }

    const rows = await prisma.productImage.findMany({
      where: { companyId, productId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    })

    return rows.map(mapProductImageDto)
  }

  static async uploadImage(
    companyId: bigint,
    employeeId: bigint | null,
    rawInput: UploadProductImageInput
  ): Promise<ProductImageDto> {
    const input = UploadProductImageInputSchema.parse(rawInput)
    const productId = BigInt(input.productId)

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        companyId,
        deletedAt: null,
      },
      select: {
        id: true,
        status: true,
        _count: { select: { images: true } },
      },
    })

    if (!product) {
      throw new ProductImageNotFoundError(`Product ID ${input.productId} not found.`)
    }

    if (LOCKED_PRODUCT_STATUSES.has(product.status)) {
      throw new ProductImageLockedError()
    }

    if (product._count.images >= MAX_PRODUCT_IMAGES) {
      throw new ProductImageLimitError()
    }

    const rawBase64 = input.base64Content.includes(',')
      ? input.base64Content.split(',')[1] || ''
      : input.base64Content
    const buffer = Buffer.from(rawBase64, 'base64')

    if (buffer.byteLength <= 0) {
      throw new ProductImageValidationError('Uploaded image file is empty.')
    }
    if (buffer.byteLength > MAX_PRODUCT_IMAGE_BYTES) {
      throw new ProductImageValidationError(
        'Uploaded image exceeds maximum allowed size of 1 MB.'
      )
    }

    if (!verifyImageMagicBytes(buffer, input.mimeType)) {
      throw new ProductImageValidationError(
        `File content does not match declared image format (${input.mimeType}).`
      )
    }

    const ext = getExtensionForMime(input.mimeType)
    const fileKey = `${companyId.toString()}/${productId.toString()}/${randomUUID()}.${ext}`
    const admin = getSupabaseAdmin()

    await ensureProductImagesBucket(admin)

    const { error: uploadError } = await admin.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .upload(fileKey, buffer, {
        contentType: input.mimeType,
        cacheControl: '31536000',
        upsert: false,
      })

    if (uploadError) {
      throw new Error(`Failed to upload product image: ${uploadError.message}`)
    }

    const { data: urlData } = admin.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .getPublicUrl(fileKey)

    const publicUrl = urlData?.publicUrl
    if (!publicUrl) {
      await admin.storage.from(PRODUCT_IMAGES_BUCKET).remove([fileKey]).catch(() => {})
      throw new Error('Failed to resolve public URL for uploaded product image.')
    }

    try {
      const createdDto = await prisma.$transaction(async (tx) => {
        await lockProductAndAssertEditable(tx, companyId, productId)

        const existingImages = await tx.productImage.findMany({
          where: { companyId, productId },
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        })

        if (existingImages.length >= MAX_PRODUCT_IMAGES) {
          throw new ProductImageLimitError()
        }

        const shouldBePrimary =
          existingImages.length === 0 || Boolean(input.isPrimary)

        let sortOrder = existingImages.length
        if (shouldBePrimary && existingImages.length > 0) {
          await tx.productImage.updateMany({
            where: { productId, isPrimary: true },
            data: { isPrimary: false },
          })
          for (const [idx, img] of existingImages.entries()) {
            await tx.productImage.update({
              where: { id: img.id },
              data: { sortOrder: idx + 1, isPrimary: false },
            })
          }
          sortOrder = 0
        }

        const created = await tx.productImage.create({
          data: {
            companyId,
            productId,
            storageBucket: PRODUCT_IMAGES_BUCKET,
            fileKey,
            publicUrl,
            fileName: input.fileName.trim(),
            mimeType: input.mimeType,
            fileSizeBytes: buffer.byteLength,
            sortOrder,
            isPrimary: shouldBePrimary,
            uploadedByEmployeeId: employeeId,
          },
        })

        await syncProductMediaFields(tx, productId, employeeId)

        return mapProductImageDto(created)
      })

      return createdDto
    } catch (err) {
      await admin.storage.from(PRODUCT_IMAGES_BUCKET).remove([fileKey]).catch(() => {})
      throw err
    }
  }

  static async deleteImage(
    companyId: bigint,
    employeeId: bigint | null,
    rawInput: DeleteProductImageInput
  ): Promise<{ deletedId: string; images: ProductImageDto[] }> {
    const input = DeleteProductImageInputSchema.parse(rawInput)
    const productId = BigInt(input.productId)
    const imageId = BigInt(input.imageId)

    const { deletedFileKey, images } = await prisma.$transaction(async (tx) => {
      await lockProductAndAssertEditable(tx, companyId, productId)

      const existing = await tx.productImage.findFirst({
        where: { id: imageId, companyId, productId },
      })

      if (!existing) {
        throw new ProductImageNotFoundError('Product image not found.')
      }

      await tx.productImage.delete({
        where: { id: existing.id },
      })

      const remaining = await tx.productImage.findMany({
        where: { companyId, productId },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      })

      const hasPrimary = remaining.some((img) => img.isPrimary)
      for (const [idx, img] of remaining.entries()) {
        const nextPrimary = hasPrimary ? img.isPrimary : idx === 0
        if (img.sortOrder !== idx || img.isPrimary !== nextPrimary) {
          await tx.productImage.update({
            where: { id: img.id },
            data: { sortOrder: idx, isPrimary: nextPrimary },
          })
        }
      }

      const synced = await syncProductMediaFields(tx, productId, employeeId)

      return {
        deletedFileKey: existing.fileKey,
        images: synced,
      }
    })

    try {
      const admin = getSupabaseAdmin()
      await admin.storage.from(PRODUCT_IMAGES_BUCKET).remove([deletedFileKey])
    } catch {
      // Non-fatal if storage object was already removed
    }

    return {
      deletedId: input.imageId,
      images,
    }
  }

  static async setPrimaryImage(
    companyId: bigint,
    employeeId: bigint | null,
    rawInput: SetPrimaryProductImageInput
  ): Promise<ProductImageDto[]> {
    const input = SetPrimaryProductImageInputSchema.parse(rawInput)
    const productId = BigInt(input.productId)
    const imageId = BigInt(input.imageId)

    return prisma.$transaction(async (tx) => {
      await lockProductAndAssertEditable(tx, companyId, productId)

      const existing = await tx.productImage.findMany({
        where: { companyId, productId },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      })

      const target = existing.find((img) => img.id === imageId)
      if (!target) {
        throw new ProductImageNotFoundError('Product image not found.')
      }

      const reordered = [target, ...existing.filter((img) => img.id !== imageId)]
      for (const [idx, img] of reordered.entries()) {
        await tx.productImage.update({
          where: { id: img.id },
          data: {
            sortOrder: idx,
            isPrimary: idx === 0,
          },
        })
      }

      return syncProductMediaFields(tx, productId, employeeId)
    })
  }

  static async reorderImages(
    companyId: bigint,
    employeeId: bigint | null,
    rawInput: ReorderProductImagesInput
  ): Promise<ProductImageDto[]> {
    const input = ReorderProductImagesInputSchema.parse(rawInput)
    const productId = BigInt(input.productId)

    return prisma.$transaction(async (tx) => {
      await lockProductAndAssertEditable(tx, companyId, productId)

      const existing = await tx.productImage.findMany({
        where: { companyId, productId },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      })

      const uniqueRequested = Array.from(new Set(input.orderedImageIds))
      if (
        uniqueRequested.length !== existing.length ||
        uniqueRequested.length !== input.orderedImageIds.length
      ) {
        throw new ProductImageValidationError(
          'Ordered image list must contain every image of the product exactly once.'
        )
      }

      const existingMap = new Map(existing.map((img) => [img.id.toString(), img]))
      for (const id of uniqueRequested) {
        if (!existingMap.has(id)) {
          throw new ProductImageValidationError(`Image ID ${id} does not belong to this product.`)
        }
      }

      for (const [idx, id] of uniqueRequested.entries()) {
        const img = existingMap.get(id)!
        await tx.productImage.update({
          where: { id: img.id },
          data: {
            sortOrder: idx,
            isPrimary: idx === 0,
          },
        })
      }

      return syncProductMediaFields(tx, productId, employeeId)
    })
  }
}
