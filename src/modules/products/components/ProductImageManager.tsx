import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Lock,
  Maximize2,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  MAX_PRODUCT_IMAGES,
  formatFileSize,
  validateProductImageFile,
  type AllowedProductImageMime,
} from '../schemas/product-image.schema'
import {
  fileToBase64,
  useDeleteProductImage,
  useReorderProductImages,
  useSetPrimaryProductImage,
  useUploadProductImage,
} from '../hooks/useProductImages'
import type { ProductImageDto, ProductStatus } from '../types/products.types'
import { ProductImageLightbox, type ProductLightboxSlide } from './ProductImageLightbox'

export interface StagedProductImage {
  id: string
  file: File
  previewUrl: string
  isPrimary: boolean
}

interface ProductImageManagerBaseProps {
  productName?: string
}

interface ProductImageManagerCreateProps extends ProductImageManagerBaseProps {
  mode: 'create'
  stagedImages: StagedProductImage[]
  onStagedImagesChange: React.Dispatch<React.SetStateAction<StagedProductImage[]>>
  isUploading?: boolean
  uploadProgressText?: string | null
}

interface ProductImageManagerEditProps extends ProductImageManagerBaseProps {
  mode: 'edit'
  productId: string
  images: ProductImageDto[]
  legacyImageUrl?: string | null
  productStatus?: ProductStatus
}

export type ProductImageManagerProps =
  | ProductImageManagerCreateProps
  | ProductImageManagerEditProps

export function ProductImageManager(props: ProductImageManagerProps) {
  const { t } = useTranslation()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProductImageDto | null>(null)

  const editProductId = props.mode === 'edit' ? props.productId : ''
  const uploadMut = useUploadProductImage(editProductId)
  const deleteMut = useDeleteProductImage(editProductId)
  const setPrimaryMut = useSetPrimaryProductImage(editProductId)
  const reorderMut = useReorderProductImages(editProductId)

  // Revoke any remaining staged object URLs on unmount in Create mode
  const stagedRef = useRef<StagedProductImage[]>([])
  if (props.mode === 'create') {
    stagedRef.current = props.stagedImages
  }
  useEffect(() => {
    if (props.mode !== 'create') return
    return () => {
      for (const item of stagedRef.current) {
        URL.revokeObjectURL(item.previewUrl)
      }
    }
  }, [props.mode])

  const isLocked =
    props.mode === 'edit' &&
    (props.productStatus === 'PENDING_APPROVAL' ||
      props.productStatus === 'ARCHIVED')

  const currentCount =
    props.mode === 'create' ? props.stagedImages.length : props.images.length

  const isMutating =
    props.mode === 'create'
      ? Boolean(props.isUploading)
      : uploadMut.isPending ||
        deleteMut.isPending ||
        setPrimaryMut.isPending ||
        reorderMut.isPending

  const lightboxSlides = useMemo<ProductLightboxSlide[]>(() => {
    if (props.mode === 'create') {
      return props.stagedImages.map((img) => ({
        id: img.id,
        url: img.previewUrl,
        fileName: img.file.name,
        isPrimary: img.isPrimary,
      }))
    }
    if (props.images.length > 0) {
      return props.images.map((img) => ({
        id: img.id,
        url: img.publicUrl,
        fileName: img.fileName,
        isPrimary: img.isPrimary,
      }))
    }
    if (props.legacyImageUrl) {
      return [
        {
          id: 'legacy-url',
          url: props.legacyImageUrl,
          fileName: props.productName || 'Product photo',
          isPrimary: true,
        },
      ]
    }
    return []
  }, [props])

  const processFiles = async (fileList: FileList | File[]) => {
    if (isLocked || isMutating) return
    const files = Array.from(fileList)
    if (files.length === 0) return

    setErrorMsg(null)
    const remainingSlots = MAX_PRODUCT_IMAGES - currentCount
    if (remainingSlots <= 0) {
      setErrorMsg(
        t(
          'products.media.maxReached',
          'Maximum of 5 images reached. Delete an existing photo first.'
        )
      )
      return
    }

    const errors: string[] = []
    const validFiles: File[] = []

    for (const file of files) {
      const check = validateProductImageFile(file)
      if (!check.valid) {
        errors.push(check.message)
      } else if (validFiles.length >= remainingSlots) {
        errors.push(
          t('products.mediaExtra.skippedMaxFiles', {
            fileName: file.name,
            max: MAX_PRODUCT_IMAGES,
          })
        )
      } else {
        validFiles.push(file)
      }
    }

    if (props.mode === 'create') {
      if (validFiles.length > 0) {
        props.onStagedImagesChange((prev) => {
          const hasPrimary = prev.some((p) => p.isPrimary)
          const added: StagedProductImage[] = validFiles.map((file, idx) => ({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            file,
            previewUrl: URL.createObjectURL(file),
            isPrimary: !hasPrimary && idx === 0,
          }))
          return [...prev, ...added].slice(0, MAX_PRODUCT_IMAGES)
        })
      }
    } else {
      for (const [idx, file] of validFiles.entries()) {
        try {
          const base64Content = await fileToBase64(file)
          await uploadMut.mutateAsync({
            productId: props.productId,
            fileName: file.name,
            mimeType: file.type.toLowerCase() as AllowedProductImageMime,
            fileSizeBytes: file.size,
            base64Content,
            isPrimary: props.images.length === 0 && idx === 0,
          })
        } catch (err: any) {
          errors.push(
            err?.message || t('products.mediaExtra.uploadFailed', { fileName: file.name })
          )
        }
      }
    }

    if (errors.length > 0) {
      setErrorMsg(errors.join(' '))
    }
  }

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (e.dataTransfer?.files?.length) {
      await processFiles(e.dataTransfer.files)
    }
  }

  const handleStagedSetPrimary = (id: string) => {
    if (props.mode !== 'create') return
    props.onStagedImagesChange((prev) => {
      const target = prev.find((p) => p.id === id)
      if (!target) return prev
      const rest = prev.filter((p) => p.id !== id)
      return [
        { ...target, isPrimary: true },
        ...rest.map((r) => ({ ...r, isPrimary: false })),
      ]
    })
  }

  const handleStagedMove = (idx: number, delta: -1 | 1) => {
    if (props.mode !== 'create') return
    const targetIdx = idx + delta
    if (targetIdx < 0 || targetIdx >= props.stagedImages.length) return
    props.onStagedImagesChange((prev) => {
      const copy = [...prev]
      const [moved] = copy.splice(idx, 1)
      copy.splice(targetIdx, 0, moved)
      return copy.map((item, i) => ({ ...item, isPrimary: i === 0 }))
    })
  }

  const handleStagedRemove = (id: string) => {
    if (props.mode !== 'create') return
    props.onStagedImagesChange((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) {
        URL.revokeObjectURL(target.previewUrl)
      }
      const next = prev.filter((p) => p.id !== id)
      if (next.length > 0 && !next.some((p) => p.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true }
      }
      return next
    })
  }

  const handleEditSetPrimary = async (imageId: string) => {
    if (props.mode !== 'edit') return
    setErrorMsg(null)
    try {
      await setPrimaryMut.mutateAsync({
        productId: props.productId,
        imageId,
      })
    } catch (err: any) {
      setErrorMsg(err?.message || t('products.mediaExtra.coverUpdateFailed'))
    }
  }

  const handleEditMove = async (idx: number, delta: -1 | 1) => {
    if (props.mode !== 'edit') return
    const targetIdx = idx + delta
    if (targetIdx < 0 || targetIdx >= props.images.length) return
    const nextIds = props.images.map((i) => i.id)
    const [moved] = nextIds.splice(idx, 1)
    nextIds.splice(targetIdx, 0, moved)

    setErrorMsg(null)
    try {
      await reorderMut.mutateAsync({
        productId: props.productId,
        orderedImageIds: nextIds,
      })
    } catch (err: any) {
      setErrorMsg(err?.message || t('products.mediaExtra.reorderFailed'))
    }
  }

  const handleConfirmDelete = async () => {
    if (props.mode !== 'edit' || !deleteTarget) return
    setErrorMsg(null)
    try {
      await deleteMut.mutateAsync({
        productId: props.productId,
        imageId: deleteTarget.id,
      })
      setDeleteTarget(null)
    } catch (err: any) {
      setErrorMsg(err?.message || t('products.mediaExtra.deleteFailed'))
      setDeleteTarget(null)
    }
  }

  return (
    <div className="space-y-3">
      {/* Header Row with Counter */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {t('products.media.limitsHint', 'JPG, PNG, WebP • Max 1 MB each • Up to 5 photos')}
        </span>
        <span
          className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-full ${
            currentCount >= MAX_PRODUCT_IMAGES
              ? 'bg-amber-500/15 text-amber-500'
              : 'bg-muted text-muted-foreground'
          }`}
        >
          {currentCount} / {MAX_PRODUCT_IMAGES}
        </span>
      </div>

      {/* Locked State Notice */}
      {isLocked && (
        <div className="rounded-lg border bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            {t(
              'products.media.lockedNotice',
              'Images are locked while product is pending approval or archived.'
            )}
          </span>
        </div>
      )}

      {/* Upload Dropzone */}
      {!isLocked && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            if (currentCount < MAX_PRODUCT_IMAGES && !isMutating) {
              setIsDragging(true)
            }
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => {
            if (currentCount < MAX_PRODUCT_IMAGES && !isMutating) {
              fileInputRef.current?.click()
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (
              (e.key === 'Enter' || e.key === ' ') &&
              currentCount < MAX_PRODUCT_IMAGES &&
              !isMutating
            ) {
              e.preventDefault()
              fileInputRef.current?.click()
            }
          }}
          className={`rounded-lg border-2 border-dashed p-4 text-center transition-colors ${
            currentCount >= MAX_PRODUCT_IMAGES || isMutating
              ? 'border-border/60 bg-muted/30 opacity-60 cursor-not-allowed'
              : isDragging
                ? 'border-primary bg-primary/5 cursor-pointer'
                : 'border-border hover:border-primary/60 hover:bg-accent/30 cursor-pointer'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            disabled={currentCount >= MAX_PRODUCT_IMAGES || isMutating}
            onChange={(e) => {
              if (e.target.files) {
                void processFiles(e.target.files)
                e.target.value = ''
              }
            }}
          />

          <div className="flex flex-col items-center gap-1.5">
            {isMutating ? (
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            ) : currentCount >= MAX_PRODUCT_IMAGES ? (
              <ImagePlus className="h-6 w-6 text-muted-foreground" />
            ) : (
              <Upload className="h-6 w-6 text-primary" />
            )}

            <div className="text-xs font-medium">
              {props.mode === 'create' && props.uploadProgressText
                ? props.uploadProgressText
                : uploadMut.isPending
                  ? t('products.media.uploading', 'Uploading photo...')
                  : currentCount >= MAX_PRODUCT_IMAGES
                    ? t('products.media.maxReachedShort', 'Maximum 5 images reached')
                    : t('products.media.dropzoneTitle', 'Click or drop product photos here')}
            </div>

            <div className="text-[11px] text-muted-foreground">
              {t('products.media.dropzoneSub', 'Tap to choose from gallery or camera')}
            </div>
          </div>
        </div>
      )}

      {/* Inline Validation / Upload Error */}
      {errorMsg && (
        <div className="rounded-lg bg-destructive/10 border border-destructive/30 px-3 py-2 text-xs text-destructive flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span className="flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-destructive/80 hover:text-destructive"
            aria-label={t('common.close', 'Dismiss')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Create Mode Preview Grid */}
      {props.mode === 'create' && props.stagedImages.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {props.stagedImages.map((img, idx) => (
            <div
              key={img.id}
              className="group relative rounded-lg border bg-card overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="relative aspect-square w-full bg-muted overflow-hidden"
              >
                <img
                  src={img.previewUrl}
                  alt={img.file.name}
                  className="h-full w-full object-cover"
                />
                {img.isPrimary && (
                  <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/75 text-amber-300 px-2 py-0.5 text-[10px] font-semibold">
                    <Star className="h-2.5 w-2.5 fill-current" />
                    {t('products.media.coverBadge', 'Cover')}
                  </span>
                )}
                <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 text-foreground px-1.5 py-0.5 text-[10px] font-mono">
                  {formatFileSize(img.file.size)}
                </span>
                <span className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/65 text-foreground flex items-center justify-center opacity-80 group-hover:opacity-100">
                  <Maximize2 className="h-3 w-3" />
                </span>
              </button>

              <div className="p-1.5 flex items-center justify-between gap-1 border-t bg-muted/30">
                <div className="flex items-center gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isMutating || idx === 0}
                    onClick={() => handleStagedMove(idx, -1)}
                    className="h-7 w-7 p-0"
                    title={t('products.media.moveEarlier', 'Move earlier')}
                  >
                    <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isMutating || idx === props.stagedImages.length - 1}
                    onClick={() => handleStagedMove(idx, 1)}
                    className="h-7 w-7 p-0"
                    title={t('products.media.moveLater', 'Move later')}
                  >
                    <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </Button>
                </div>

                <div className="flex items-center gap-0.5">
                  {!img.isPrimary && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isMutating}
                      onClick={() => handleStagedSetPrimary(img.id)}
                      className="h-7 px-1.5 text-[11px] gap-1"
                      title={t('products.media.setAsCover', 'Set as Cover')}
                    >
                      <Star className="h-3 w-3" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => handleStagedRemove(img.id)}
                    className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                    title={t('products.media.deletePhoto', 'Remove photo')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Mode Uploaded Images Grid */}
      {props.mode === 'edit' && props.images.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {props.images.map((img, idx) => (
            <div
              key={img.id}
              className="group relative rounded-lg border bg-card overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="relative aspect-square w-full bg-muted overflow-hidden"
              >
                <img
                  src={img.publicUrl}
                  alt={img.fileName}
                  className="h-full w-full object-cover"
                />
                {img.isPrimary && (
                  <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/75 text-amber-300 px-2 py-0.5 text-[10px] font-semibold">
                    <Star className="h-2.5 w-2.5 fill-current" />
                    {t('products.media.coverBadge', 'Cover')}
                  </span>
                )}
                <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 text-foreground px-1.5 py-0.5 text-[10px] font-mono">
                  {formatFileSize(img.fileSizeBytes)}
                </span>
                <span className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/65 text-foreground flex items-center justify-center opacity-80 group-hover:opacity-100">
                  <Maximize2 className="h-3 w-3" />
                </span>
              </button>

              {!isLocked && (
                <div className="p-1.5 flex items-center justify-between gap-1 border-t bg-muted/30">
                  <div className="flex items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isMutating || idx === 0}
                      onClick={() => handleEditMove(idx, -1)}
                      className="h-7 w-7 p-0"
                      title={t('products.media.moveEarlier', 'Move earlier')}
                    >
                      <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isMutating || idx === props.images.length - 1}
                      onClick={() => handleEditMove(idx, 1)}
                      className="h-7 w-7 p-0"
                      title={t('products.media.moveLater', 'Move later')}
                    >
                      <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    {!img.isPrimary && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => handleEditSetPrimary(img.id)}
                        className="h-7 px-1.5 text-[11px] gap-1"
                        title={t('products.media.setAsCover', 'Set as Cover')}
                      >
                        <Star className="h-3 w-3" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isMutating}
                      onClick={() => setDeleteTarget(img)}
                      className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                      title={t('products.media.deletePhoto', 'Delete photo')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Legacy External Image Fallback Notice (Edit Mode) */}
      {props.mode === 'edit' &&
        props.images.length === 0 &&
        props.legacyImageUrl && (
          <div className="rounded-lg border p-2.5 flex items-center gap-3 bg-muted/30">
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className="h-14 w-14 rounded-md overflow-hidden border bg-muted shrink-0"
            >
              <img
                src={props.legacyImageUrl}
                alt={props.productName || t('products.media.legacyTitle', 'Legacy External Image')}
                className="h-full w-full object-cover"
              />
            </button>
            <div className="text-xs text-muted-foreground min-w-0">
              <div className="font-medium text-foreground">
                {t('products.media.legacyTitle', 'Legacy External Image')}
              </div>
              <div className="truncate">{props.legacyImageUrl}</div>
              <div>
                {t(
                  'products.media.legacyHint',
                  'Upload photos above to replace with managed gallery images.'
                )}
              </div>
            </div>
          </div>
        )}

      {/* Fullscreen Lightbox Preview */}
      <ProductImageLightbox
        slides={lightboxSlides}
        initialIndex={lightboxIndex ?? 0}
        open={lightboxIndex !== null}
        onOpenChange={(open) => {
          if (!open) setLightboxIndex(null)
        }}
        productName={props.productName}
      />

      {/* Delete Confirmation Dialog (Edit Mode) */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('products.media.deleteConfirmTitle', 'Delete Product Image?')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                'products.media.deleteConfirmDesc',
                'This permanently deletes "{{fileName}}" from storage. If this is the cover photo, the next image will automatically become the cover.',
                { fileName: deleteTarget?.fileName || '' }
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMut.isPending}>
              {t('common.cancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleteMut.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMut.isPending
                ? t('products.media.deleting', 'Deleting...')
                : t('products.media.deleteAction', 'Delete Image')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
