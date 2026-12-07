import React, { useMemo, useRef, useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Lock,
  Maximize2,
  Package,
  Star,
  Trash2,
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
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  MAX_PRODUCT_IMAGES,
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

interface ProductImageSliderProps {
  productId: string
  productName: string
  productStatus: ProductStatus
  images: ProductImageDto[]
  legacyImageUrl?: string | null
  onChanged?: () => void
}

const SWIPE_DISTANCE_THRESHOLD = 45
const SWIPE_VELOCITY_THRESHOLD = 280

export function ProductImageSlider({
  productId,
  productName,
  productStatus,
  images,
  legacyImageUrl,
  onChanged,
}: ProductImageSliderProps) {
  const { t, i18n } = useTranslation()
  const isRtl = i18n.dir() === 'rtl'
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const uploadMut = useUploadProductImage(productId)
  const deleteMut = useDeleteProductImage(productId)
  const setPrimaryMut = useSetPrimaryProductImage(productId)
  const reorderMut = useReorderProductImages(productId)

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ProductImageDto | null>(null)
  const [[activeIndex, direction], setSlide] = useState<[number, number]>([0, 0])

  const isLocked =
    productStatus === 'PENDING_APPROVAL' || productStatus === 'ARCHIVED'

  const slides = useMemo<
    Array<ProductLightboxSlide & { uploaded?: ProductImageDto }>
  >(() => {
    if (images.length > 0) {
      return images.map((img) => ({
        id: img.id,
        url: img.publicUrl,
        fileName: img.fileName,
        isPrimary: img.isPrimary,
        uploaded: img,
      }))
    }
    if (legacyImageUrl) {
      return [
        {
          id: 'legacy-url',
          url: legacyImageUrl,
          fileName: productName,
          isPrimary: true,
        },
      ]
    }
    return []
  }, [images, legacyImageUrl, productName])

  useEffect(() => {
    if (activeIndex >= slides.length && slides.length > 0) {
      setSlide([slides.length - 1, 0])
    } else if (slides.length === 0 && activeIndex !== 0) {
      setSlide([0, 0])
    }
  }, [slides.length, activeIndex])

  const currentSlide = slides[activeIndex] ?? slides[0]
  const currentUploaded = currentSlide?.uploaded

  const isBusy =
    uploadMut.isPending ||
    deleteMut.isPending ||
    setPrimaryMut.isPending ||
    reorderMut.isPending

  const goToIndex = (nextIndex: number) => {
    if (slides.length <= 1) return
    const clamped = ((nextIndex % slides.length) + slides.length) % slides.length
    setSlide([clamped, nextIndex > activeIndex ? 1 : -1])
  }

  const goNext = () => {
    if (slides.length <= 1) return
    setSlide([(activeIndex + 1) % slides.length, 1])
  }

  const goPrev = () => {
    if (slides.length <= 1) return
    setSlide([(activeIndex - 1 + slides.length) % slides.length, -1])
  }

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (slides.length <= 1) return
    const { offset, velocity } = info

    if (isRtl) {
      if (
        offset.x > SWIPE_DISTANCE_THRESHOLD ||
        velocity.x > SWIPE_VELOCITY_THRESHOLD
      ) {
        goNext()
      } else if (
        offset.x < -SWIPE_DISTANCE_THRESHOLD ||
        velocity.x < -SWIPE_VELOCITY_THRESHOLD
      ) {
        goPrev()
      }
    } else {
      if (
        offset.x < -SWIPE_DISTANCE_THRESHOLD ||
        velocity.x < -SWIPE_VELOCITY_THRESHOLD
      ) {
        goNext()
      } else if (
        offset.x > SWIPE_DISTANCE_THRESHOLD ||
        velocity.x > SWIPE_VELOCITY_THRESHOLD
      ) {
        goPrev()
      }
    }
  }

  const handleFileSelection = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList || fileList.length === 0) return

    setErrorMsg(null)
    const files = Array.from(fileList)
    e.target.value = ''

    const remainingSlots = MAX_PRODUCT_IMAGES - images.length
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
      const res = validateProductImageFile(file)
      if (!res.valid) {
        errors.push(res.message)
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

    for (const file of validFiles) {
      try {
        const base64Content = await fileToBase64(file)
        await uploadMut.mutateAsync({
          productId,
          fileName: file.name,
          mimeType: file.type.toLowerCase() as AllowedProductImageMime,
          fileSizeBytes: file.size,
          base64Content,
          isPrimary: images.length === 0,
        })
      } catch (err: any) {
        errors.push(
          err?.message || t('products.mediaExtra.uploadFailed', { fileName: file.name })
        )
      }
    }

    if (errors.length > 0) {
      setErrorMsg(errors.join(' '))
    }
    if (validFiles.length > 0) {
      onChanged?.()
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setErrorMsg(null)
    try {
      await deleteMut.mutateAsync({
        productId,
        imageId: deleteTarget.id,
      })
      setDeleteTarget(null)
      onChanged?.()
    } catch (err: any) {
      setErrorMsg(err?.message || t('products.mediaExtra.deleteFailed'))
      setDeleteTarget(null)
    }
  }

  const handleSetPrimary = async (imageId: string) => {
    setErrorMsg(null)
    try {
      await setPrimaryMut.mutateAsync({ productId, imageId })
      setSlide([0, -1])
      onChanged?.()
    } catch (err: any) {
      setErrorMsg(err?.message || t('products.mediaExtra.coverUpdateFailed'))
    }
  }

  const handleMove = async (delta: -1 | 1) => {
    if (!currentUploaded || images.length < 2) return
    const idx = images.findIndex((i) => i.id === currentUploaded.id)
    const targetIdx = idx + delta
    if (idx < 0 || targetIdx < 0 || targetIdx >= images.length) return

    const nextIds = images.map((i) => i.id)
    const [moved] = nextIds.splice(idx, 1)
    nextIds.splice(targetIdx, 0, moved)

    setErrorMsg(null)
    try {
      await reorderMut.mutateAsync({
        productId,
        orderedImageIds: nextIds,
      })
      setSlide([targetIdx, delta])
      onChanged?.()
    } catch (err: any) {
      setErrorMsg(err?.message || t('products.mediaExtra.reorderFailed'))
    }
  }

  const variants = {
    enter: (dir: number) => ({
      x: dir === 0 ? 0 : (isRtl ? -dir : dir) * 200,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (dir: number) => ({
      x: dir === 0 ? 0 : (isRtl ? dir : -dir) * 200,
      opacity: 0,
    }),
  }

  return (
    <div className="space-y-3">
      {/* Main Swipeable Viewport */}
      <div className="group relative aspect-[4/3] w-full rounded-lg bg-muted border overflow-hidden touch-pan-y select-none">
        {slides.length > 0 ? (
          <>
            <AnimatePresence initial={false} custom={direction} mode="popLayout">
              <motion.div
                key={currentSlide.id}
                custom={direction}
                variants={variants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                drag={slides.length > 1 ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.25}
                onDragEnd={handleDragEnd}
                onTap={() => setIsLightboxOpen(true)}
                className="h-full w-full cursor-pointer"
              >
                <img
                  src={currentSlide.url}
                  alt={currentSlide.fileName || productName}
                  draggable={false}
                  className="h-full w-full object-cover pointer-events-none"
                />
              </motion.div>
            </AnimatePresence>

            {/* Cover Badge */}
            {currentSlide.isPrimary && (
              <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/70 text-amber-300 px-2 py-0.5 text-[10px] font-semibold backdrop-blur-xs pointer-events-none">
                <Star className="h-3 w-3 fill-current" />
                {t('products.media.coverBadge', 'Cover')}
              </span>
            )}

            {/* Counter + Fullscreen Trigger */}
            <div className="absolute top-2 right-2 flex items-center gap-1.5">
              <span className="rounded-full bg-black/70 text-foreground px-2 py-0.5 text-[11px] font-mono backdrop-blur-xs">
                {activeIndex + 1} / {slides.length}
              </span>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(true)}
                className="h-7 w-7 rounded-full bg-black/70 text-foreground flex items-center justify-center hover:bg-black/90 transition-colors backdrop-blur-xs"
                aria-label={t('products.media.expandView', 'Open fullscreen viewer')}
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Desktop Hover Arrows */}
            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (isRtl) goNext()
                    else goPrev()
                  }}
                  className="hidden sm:flex opacity-0 group-hover:opacity-100 transition-opacity absolute left-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/65 hover:bg-black/85 text-foreground items-center justify-center"
                  aria-label={
                    isRtl
                      ? t('products.media.nextSlide', 'Next image')
                      : t('products.media.prevSlide', 'Previous image')
                  }
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (isRtl) goPrev()
                    else goNext()
                  }}
                  className="hidden sm:flex opacity-0 group-hover:opacity-100 transition-opacity absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/65 hover:bg-black/85 text-foreground items-center justify-center"
                  aria-label={
                    isRtl
                      ? t('products.media.prevSlide', 'Previous image')
                      : t('products.media.nextSlide', 'Next image')
                  }
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}

            {/* Pagination Dots */}
            {slides.length > 1 && (
              <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5 pointer-events-auto">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goToIndex(idx)}
                    aria-label={`${idx + 1} / ${slides.length}`}
                    className={`h-1.5 rounded-full transition-all shadow-xs ${
                      idx === activeIndex
                        ? 'w-5 bg-white'
                        : 'w-1.5 bg-white/60 hover:bg-white/90'
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-muted-foreground p-4">
            <Package className="h-10 w-10 opacity-35" />
            <span className="text-xs">
              {t('products.media.noImagesYet', 'No product photos uploaded')}
            </span>
          </div>
        )}
      </div>

      {/* Thumbnail Strip */}
      {slides.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => goToIndex(idx)}
              className={`relative h-12 w-12 rounded-md overflow-hidden border-2 shrink-0 transition-all ${
                idx === activeIndex
                  ? 'border-primary ring-1 ring-primary'
                  : 'border-border opacity-75 hover:opacity-100'
              }`}
            >
              <img
                src={s.url}
                alt={s.fileName || `Photo ${idx + 1}`}
                className="h-full w-full object-cover"
              />
              {s.isPrimary && (
                <span className="absolute top-0.5 left-0.5 rounded-full bg-black/70 text-amber-300 p-0.5">
                  <Star className="h-2.5 w-2.5 fill-current" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Quick Actions (RBAC-gated) */}
      <PermissionGate anyOf={['products.product.update', 'products.product.create']}>
        {isLocked ? (
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground bg-muted/60 rounded-md px-2.5 py-1.5 text-start">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {t(
                'products.media.lockedNotice',
                'Images are locked while product is pending approval or archived.'
              )}
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={handleFileSelection}
            />

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy || images.length >= MAX_PRODUCT_IMAGES}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 text-xs gap-1.5"
              >
                {uploadMut.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                {t('products.media.addPhoto', 'Add Photo')} ({images.length}/
                {MAX_PRODUCT_IMAGES})
              </Button>

              {currentUploaded && (
                <div className="flex items-center gap-1">
                  {!currentUploaded.isPrimary && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleSetPrimary(currentUploaded.id)}
                      className="h-8 px-2 text-xs gap-1"
                      title={t('products.media.setAsCover', 'Set as Cover')}
                    >
                      <Star className="h-3.5 w-3.5" />
                      {t('products.media.coverBtn', 'Cover')}
                    </Button>
                  )}

                  {images.length > 1 && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isBusy || activeIndex === 0}
                        onClick={() => handleMove(-1)}
                        className="h-8 w-8 p-0"
                        title={t('products.media.moveEarlier', 'Move earlier')}
                      >
                        <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isBusy || activeIndex === images.length - 1}
                        onClick={() => handleMove(1)}
                        className="h-8 w-8 p-0"
                        title={t('products.media.moveLater', 'Move later')}
                      >
                        <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                      </Button>
                    </>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => setDeleteTarget(currentUploaded)}
                    className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                    title={t('products.media.deletePhoto', 'Delete photo')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>

            <div className="text-[11px] text-muted-foreground text-start">
              {t('products.media.limitsHint', 'JPG, PNG, WebP • Max 1 MB each • Up to 5 photos')}
            </div>
          </div>
        )}
      </PermissionGate>

      {errorMsg && (
        <div className="rounded-md bg-destructive/10 border border-destructive/30 px-2.5 py-2 text-xs text-destructive flex items-start gap-2 text-start">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      <ProductImageLightbox
        slides={slides}
        initialIndex={activeIndex}
        open={isLightboxOpen}
        onOpenChange={setIsLightboxOpen}
        productName={productName}
      />

      {/* Delete Confirmation Dialog */}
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
