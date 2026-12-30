import { z } from 'zod'

export const PRODUCT_IMAGES_BUCKET = 'product-images'
export const MAX_PRODUCT_IMAGES = 5
export const MAX_PRODUCT_IMAGE_BYTES = 1024 * 1024 // 1 MB (1,048,576 bytes)

export const ALLOWED_PRODUCT_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export type AllowedProductImageMime = (typeof ALLOWED_PRODUCT_IMAGE_MIMES)[number]

const MAX_BASE64_LENGTH = Math.ceil((MAX_PRODUCT_IMAGE_BYTES * 4) / 3) + 1024

export const ListProductImagesInputSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
})

export const UploadProductImageInputSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  fileName: z.string().trim().min(1, 'File name is required').max(255),
  mimeType: z.enum(ALLOWED_PRODUCT_IMAGE_MIMES, {
    errorMap: () => ({ message: 'Only JPEG, PNG, and WebP images are allowed.' }),
  }),
  fileSizeBytes: z
    .number()
    .int()
    .min(1, 'Image file cannot be empty')
    .max(MAX_PRODUCT_IMAGE_BYTES, 'Image exceeds maximum allowed size of 1 MB.'),
  base64Content: z
    .string()
    .min(1, 'Image content is required')
    .max(MAX_BASE64_LENGTH, 'Encoded image exceeds maximum allowed size of 1 MB.'),
  isPrimary: z.boolean().optional().default(false),
})

export const DeleteProductImageInputSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  imageId: z.string().regex(/^\d+$/, 'Invalid image ID'),
})

export const SetPrimaryProductImageInputSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  imageId: z.string().regex(/^\d+$/, 'Invalid image ID'),
})

export const ReorderProductImagesInputSchema = z.object({
  productId: z.string().regex(/^\d+$/, 'Invalid product ID'),
  orderedImageIds: z
    .array(z.string().regex(/^\d+$/, 'Invalid image ID'))
    .min(1)
    .max(MAX_PRODUCT_IMAGES),
})

export type ListProductImagesInput = z.input<typeof ListProductImagesInputSchema>
export type UploadProductImageInput = z.input<typeof UploadProductImageInputSchema>
export type DeleteProductImageInput = z.input<typeof DeleteProductImageInputSchema>
export type SetPrimaryProductImageInput = z.input<typeof SetPrimaryProductImageInputSchema>
export type ReorderProductImagesInput = z.input<typeof ReorderProductImagesInputSchema>

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`
  }
  return `${bytes} B`
}

export type ProductImageFileValidationErrorCode =
  | 'INVALID_TYPE'
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'

export type ProductImageFileValidationResult =
  | { valid: true }
  | {
      valid: false
      code: ProductImageFileValidationErrorCode
      message: string
    }

export function validateProductImageFile(file: {
  name: string
  type: string
  size: number
}): ProductImageFileValidationResult {
  const normalizedType = (file.type || '').trim().toLowerCase()
  if (
    !ALLOWED_PRODUCT_IMAGE_MIMES.includes(
      normalizedType as AllowedProductImageMime
    )
  ) {
    return {
      valid: false,
      code: 'INVALID_TYPE',
      message: `${file.name}: unsupported format (${file.type || 'unknown'}). Allowed: JPG, PNG, WebP.`,
    }
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: `${file.name}: file is empty.`,
    }
  }

  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return {
      valid: false,
      code: 'FILE_TOO_LARGE',
      message: `${file.name} (${formatFileSize(file.size)}) exceeds the 1 MB limit.`,
    }
  }

  return { valid: true }
}

export function getExtensionForMime(mime: AllowedProductImageMime): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg'
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
  }
}
