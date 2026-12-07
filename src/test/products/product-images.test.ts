import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_PRODUCT_IMAGES,
  MAX_PRODUCT_IMAGE_BYTES,
  UploadProductImageInputSchema,
  formatFileSize,
  validateProductImageFile,
} from '@/modules/products/schemas/product-image.schema'
import {
  ProductImageLimitError,
  ProductImageLockedError,
  ProductImageValidationError,
  ProductImagesService,
  resetProductImagesBucketCacheForTest,
  verifyImageMagicBytes,
} from '@/modules/products/services/product-images.service'

const {
  mockPrisma,
  mockStorageRemove,
  mockStorageUpload,
  mockStorageGetPublicUrl,
  mockListBuckets,
  mockCreateBucket,
} = vi.hoisted(() => {
  const mockStorageRemove = vi.fn()
  const mockStorageUpload = vi.fn()
  const mockStorageGetPublicUrl = vi.fn()
  const mockListBuckets = vi.fn()
  const mockCreateBucket = vi.fn()

  const mockPrisma = {
    product: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    productImage: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
  }

  return {
    mockPrisma,
    mockStorageRemove,
    mockStorageUpload,
    mockStorageGetPublicUrl,
    mockListBuckets,
    mockCreateBucket,
  }
})

vi.mock('@/lib/db/prisma', () => ({
  prisma: mockPrisma,
}))

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    storage: {
      listBuckets: mockListBuckets,
      createBucket: mockCreateBucket,
      from: () => ({
        upload: mockStorageUpload,
        getPublicUrl: mockStorageGetPublicUrl,
        remove: mockStorageRemove,
      }),
    },
  }),
}))

function makeJpegBase64(size = 64): string {
  const buf = Buffer.alloc(size, 0xaa)
  buf[0] = 0xff
  buf[1] = 0xd8
  buf[2] = 0xff
  return buf.toString('base64')
}

function makePngBuffer(size = 64): Buffer {
  const buf = Buffer.alloc(size, 0x11)
  buf[0] = 0x89
  buf[1] = 0x50
  buf[2] = 0x4e
  buf[3] = 0x47
  buf[4] = 0x0d
  buf[5] = 0x0a
  buf[6] = 0x1a
  buf[7] = 0x0a
  return buf
}

function makeWebpBuffer(size = 64): Buffer {
  const buf = Buffer.alloc(size, 0x22)
  buf.write('RIFF', 0, 'ascii')
  buf.write('WEBP', 8, 'ascii')
  return buf
}

describe('Product Image Validation & Magic Bytes', () => {
  it('accepts valid JPEG, PNG, and WebP files up to exact 1 MB limit', () => {
    expect(
      validateProductImageFile({
        name: 'photo.jpg',
        type: 'image/jpeg',
        size: MAX_PRODUCT_IMAGE_BYTES,
      })
    ).toEqual({ valid: true })

    expect(
      validateProductImageFile({
        name: 'photo.png',
        type: 'image/png',
        size: 256_000,
      })
    ).toEqual({ valid: true })

    expect(
      validateProductImageFile({
        name: 'photo.webp',
        type: 'image/webp',
        size: 1024,
      })
    ).toEqual({ valid: true })
  })

  it('rejects files over 1 MB and empty files', () => {
    const tooLarge = validateProductImageFile({
      name: 'oversized.jpg',
      type: 'image/jpeg',
      size: MAX_PRODUCT_IMAGE_BYTES + 1,
    })
    expect(tooLarge.valid).toBe(false)
    if (!tooLarge.valid) {
      expect(tooLarge.code).toBe('FILE_TOO_LARGE')
      expect(tooLarge.message).toContain('1 MB')
    }

    const empty = validateProductImageFile({
      name: 'empty.png',
      type: 'image/png',
      size: 0,
    })
    expect(empty.valid).toBe(false)
    if (!empty.valid) {
      expect(empty.code).toBe('EMPTY_FILE')
    }
  })

  it('rejects unsupported MIME types in both client helper and Zod schema', () => {
    const gifRes = validateProductImageFile({
      name: 'anim.gif',
      type: 'image/gif',
      size: 10_000,
    })
    expect(gifRes.valid).toBe(false)
    if (!gifRes.valid) {
      expect(gifRes.code).toBe('INVALID_TYPE')
    }

    expect(() =>
      UploadProductImageInputSchema.parse({
        productId: '10',
        fileName: 'doc.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        base64Content: 'JVBERi0xLjQ=',
      })
    ).toThrow()

    expect(() =>
      UploadProductImageInputSchema.parse({
        productId: '10',
        fileName: 'big.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: MAX_PRODUCT_IMAGE_BYTES + 1,
        base64Content: makeJpegBase64(),
      })
    ).toThrow()
  })

  it('verifies magic bytes for JPEG, PNG, and WebP and rejects spoofed buffers', () => {
    expect(
      verifyImageMagicBytes(Buffer.from(makeJpegBase64(), 'base64'), 'image/jpeg')
    ).toBe(true)
    expect(verifyImageMagicBytes(makePngBuffer(), 'image/png')).toBe(true)
    expect(verifyImageMagicBytes(makeWebpBuffer(), 'image/webp')).toBe(true)

    const fakeBuffer = Buffer.from('not-actually-an-image', 'utf8')
    expect(verifyImageMagicBytes(fakeBuffer, 'image/jpeg')).toBe(false)
    expect(verifyImageMagicBytes(fakeBuffer, 'image/png')).toBe(false)
    expect(verifyImageMagicBytes(fakeBuffer, 'image/webp')).toBe(false)
  })

  it('formats file sizes clearly', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(2048)).toBe('2 KB')
    expect(formatFileSize(1024 * 1024)).toBe('1.00 MB')
  })
})

describe('ProductImagesService', () => {
  const companyId = 1n
  const employeeId = 9n
  const productId = '42'

  beforeEach(() => {
    vi.clearAllMocks()
    resetProductImagesBucketCacheForTest()

    mockListBuckets.mockResolvedValue({
      data: [{ id: 'product-images', name: 'product-images' }],
      error: null,
    })
    mockCreateBucket.mockResolvedValue({ error: null })
    mockStorageUpload.mockResolvedValue({ error: null })
    mockStorageRemove.mockResolvedValue({ error: null })
    mockStorageGetPublicUrl.mockImplementation((key: string) => ({
      data: {
        publicUrl: `http://localhost:8001/storage/v1/object/public/product-images/${key}`,
      },
    }))
  })

  it('uploads the first image as primary and syncs Product.imageUrl & galleryUrls', async () => {
    mockPrisma.product.findFirst.mockResolvedValue({
      id: 42n,
      status: 'DRAFT',
      _count: { images: 0 },
    })

    const createdRow = {
      id: 101n,
      companyId,
      productId: 42n,
      storageBucket: 'product-images',
      fileKey: '1/42/uuid.jpg',
      publicUrl:
        'http://localhost:8001/storage/v1/object/public/product-images/1/42/uuid.jpg',
      fileName: 'coffee.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 64,
      sortOrder: 0,
      isPrimary: true,
      createdAt: new Date('2026-12-02T12:00:00Z'),
    }

    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 42n, status: 'DRAFT' }]),
      productImage: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([]) // existing before insert
          .mockResolvedValueOnce([createdRow]), // sync read
        updateMany: vi.fn(),
        update: vi.fn(),
        create: vi.fn().mockResolvedValue(createdRow),
      },
      product: {
        update: vi.fn().mockResolvedValue({}),
      },
    }
    mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(tx))

    const dto = await ProductImagesService.uploadImage(companyId, employeeId, {
      productId,
      fileName: 'coffee.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 64,
      base64Content: makeJpegBase64(64),
    })

    expect(dto.isPrimary).toBe(true)
    expect(dto.sortOrder).toBe(0)
    expect(mockStorageUpload).toHaveBeenCalledTimes(1)
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 42n },
      data: {
        imageUrl: createdRow.publicUrl,
        galleryUrls: [createdRow.publicUrl],
        updatedByEmployeeId: employeeId,
      },
    })
  })

  it('rejects uploading a 6th image and cleans up storage if concurrent race happens', async () => {
    mockPrisma.product.findFirst.mockResolvedValue({
      id: 42n,
      status: 'ACTIVE',
      _count: { images: MAX_PRODUCT_IMAGES - 1 },
    })

    const existingFive = Array.from({ length: MAX_PRODUCT_IMAGES }, (_, i) => ({
      id: BigInt(200 + i),
      sortOrder: i,
      isPrimary: i === 0,
      publicUrl: `http://localhost:8001/img-${i}.jpg`,
    }))

    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 42n, status: 'ACTIVE' }]),
      productImage: {
        findMany: vi.fn().mockResolvedValue(existingFive),
      },
      product: { update: vi.fn() },
    }
    mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(tx))

    await expect(
      ProductImagesService.uploadImage(companyId, employeeId, {
        productId,
        fileName: 'sixth.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 64,
        base64Content: makeJpegBase64(64),
      })
    ).rejects.toThrow(ProductImageLimitError)

    expect(mockStorageUpload).toHaveBeenCalledTimes(1)
    expect(mockStorageRemove).toHaveBeenCalledTimes(1)
  })

  it('rejects decoded payloads exceeding 1 MB even if fileSizeBytes was spoofed', async () => {
    mockPrisma.product.findFirst.mockResolvedValue({
      id: 42n,
      status: 'DRAFT',
      _count: { images: 0 },
    })

    const oversizedBase64 = makeJpegBase64(MAX_PRODUCT_IMAGE_BYTES + 10)

    await expect(
      ProductImagesService.uploadImage(companyId, employeeId, {
        productId,
        fileName: 'spoof.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 500,
        base64Content: oversizedBase64,
      })
    ).rejects.toThrow(ProductImageValidationError)

    expect(mockStorageUpload).not.toHaveBeenCalled()
  })

  it('blocks image mutations when product is PENDING_APPROVAL or ARCHIVED', async () => {
    mockPrisma.product.findFirst.mockResolvedValue({
      id: 42n,
      status: 'PENDING_APPROVAL',
      _count: { images: 1 },
    })

    await expect(
      ProductImagesService.uploadImage(companyId, employeeId, {
        productId,
        fileName: 'coffee.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 64,
        base64Content: makeJpegBase64(64),
      })
    ).rejects.toThrow(ProductImageLockedError)

    const archivedTx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 42n, status: 'ARCHIVED' }]),
    }
    mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(archivedTx))

    await expect(
      ProductImagesService.deleteImage(companyId, employeeId, {
        productId,
        imageId: '101',
      })
    ).rejects.toThrow(ProductImageLockedError)
  })

  it('deletes primary image from DB and Storage and promotes next remaining image', async () => {
    const img1 = {
      id: 101n,
      companyId,
      productId: 42n,
      fileKey: '1/42/one.jpg',
      publicUrl: 'http://localhost:8001/one.jpg',
      fileName: 'one.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 500,
      sortOrder: 0,
      isPrimary: true,
      createdAt: new Date(),
    }
    const img2 = {
      id: 102n,
      companyId,
      productId: 42n,
      fileKey: '1/42/two.jpg',
      publicUrl: 'http://localhost:8001/two.jpg',
      fileName: 'two.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 500,
      sortOrder: 1,
      isPrimary: false,
      createdAt: new Date(),
    }
    const promotedImg2 = { ...img2, sortOrder: 0, isPrimary: true }

    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 42n, status: 'ACTIVE' }]),
      productImage: {
        findFirst: vi.fn().mockResolvedValue(img1),
        delete: vi.fn().mockResolvedValue(img1),
        findMany: vi
          .fn()
          .mockResolvedValueOnce([img2])
          .mockResolvedValueOnce([promotedImg2]),
        update: vi.fn().mockResolvedValue(promotedImg2),
      },
      product: {
        update: vi.fn().mockResolvedValue({}),
      },
    }
    mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(tx))

    const result = await ProductImagesService.deleteImage(companyId, employeeId, {
      productId,
      imageId: '101',
    })

    expect(result.deletedId).toBe('101')
    expect(result.images).toHaveLength(1)
    expect(result.images[0].isPrimary).toBe(true)
    expect(tx.productImage.update).toHaveBeenCalledWith({
      where: { id: 102n },
      data: { sortOrder: 0, isPrimary: true },
    })
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 42n },
      data: {
        imageUrl: img2.publicUrl,
        galleryUrls: [img2.publicUrl],
        updatedByEmployeeId: employeeId,
      },
    })
    expect(mockStorageRemove).toHaveBeenCalledWith(['1/42/one.jpg'])
  })

  it('resets Product.imageUrl to null and galleryUrls to [] when deleting the last image', async () => {
    const img1 = {
      id: 101n,
      companyId,
      productId: 42n,
      fileKey: '1/42/only.jpg',
      publicUrl: 'http://localhost:8001/only.jpg',
      fileName: 'only.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 500,
      sortOrder: 0,
      isPrimary: true,
      createdAt: new Date(),
    }

    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 42n, status: 'DRAFT' }]),
      productImage: {
        findFirst: vi.fn().mockResolvedValue(img1),
        delete: vi.fn().mockResolvedValue(img1),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
      product: {
        update: vi.fn().mockResolvedValue({}),
      },
    }
    mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(tx))

    const result = await ProductImagesService.deleteImage(companyId, employeeId, {
      productId,
      imageId: '101',
    })

    expect(result.images).toEqual([])
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 42n },
      data: {
        imageUrl: null,
        galleryUrls: [],
        updatedByEmployeeId: employeeId,
      },
    })
  })

  it('reorders images and sets index 0 as primary cover', async () => {
    const img1 = {
      id: 101n,
      companyId,
      productId: 42n,
      publicUrl: 'http://localhost:8001/1.jpg',
      fileName: '1.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 500,
      sortOrder: 0,
      isPrimary: true,
      createdAt: new Date(),
    }
    const img2 = {
      id: 102n,
      companyId,
      productId: 42n,
      publicUrl: 'http://localhost:8001/2.jpg',
      fileName: '2.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 500,
      sortOrder: 1,
      isPrimary: false,
      createdAt: new Date(),
    }
    const reordered = [
      { ...img2, sortOrder: 0, isPrimary: true },
      { ...img1, sortOrder: 1, isPrimary: false },
    ]

    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 42n, status: 'ACTIVE' }]),
      productImage: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([img1, img2])
          .mockResolvedValueOnce(reordered),
        update: vi.fn().mockResolvedValue({}),
      },
      product: {
        update: vi.fn().mockResolvedValue({}),
      },
    }
    mockPrisma.$transaction.mockImplementation(async (fn: any) => fn(tx))

    const result = await ProductImagesService.reorderImages(companyId, employeeId, {
      productId,
      orderedImageIds: ['102', '101'],
    })

    expect(result[0].id).toBe('102')
    expect(result[0].isPrimary).toBe(true)
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 42n },
      data: {
        imageUrl: img2.publicUrl,
        galleryUrls: [img2.publicUrl, img1.publicUrl],
        updatedByEmployeeId: employeeId,
      },
    })
  })
})
