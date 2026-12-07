import React, { useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { ChevronLeft, ChevronRight, Star, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface ProductLightboxSlide {
  id: string
  url: string
  fileName?: string
  isPrimary?: boolean
}

interface ProductImageLightboxProps {
  slides: ProductLightboxSlide[]
  initialIndex?: number
  open: boolean
  onOpenChange: (open: boolean) => void
  productName?: string
}

const SWIPE_DISTANCE_THRESHOLD = 50
const SWIPE_VELOCITY_THRESHOLD = 300

export function ProductImageLightbox({
  slides,
  initialIndex = 0,
  open,
  onOpenChange,
  productName,
}: ProductImageLightboxProps) {
  const { t, i18n } = useTranslation()
  const isRtl = i18n.dir() === 'rtl'

  const safeInitial = Math.max(0, Math.min(initialIndex, Math.max(0, slides.length - 1)))
  const [[activeIndex, direction], setSlide] = useState<[number, number]>([
    safeInitial,
    0,
  ])

  useEffect(() => {
    if (open) {
      const clamped = Math.max(0, Math.min(initialIndex, Math.max(0, slides.length - 1)))
      setSlide([clamped, 0])
    }
  }, [open, initialIndex, slides.length])

  const goToIndex = useCallback(
    (nextIndex: number) => {
      if (slides.length <= 1) return
      const normalized = ((nextIndex % slides.length) + slides.length) % slides.length
      const dir = nextIndex > activeIndex ? 1 : -1
      setSlide([normalized, dir])
    },
    [activeIndex, slides.length]
  )

  const goNext = useCallback(() => {
    if (slides.length <= 1) return
    setSlide([(activeIndex + 1) % slides.length, 1])
  }, [activeIndex, slides.length])

  const goPrev = useCallback(() => {
    if (slides.length <= 1) return
    setSlide([(activeIndex - 1 + slides.length) % slides.length, -1])
  }, [activeIndex, slides.length])

  // Keyboard navigation & body scroll lock
  useEffect(() => {
    if (!open) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onOpenChange(false)
      } else if (e.key === 'ArrowRight') {
        if (isRtl) goPrev()
        else goNext()
      } else if (e.key === 'ArrowLeft') {
        if (isRtl) goNext()
        else goPrev()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, isRtl, goNext, goPrev, onOpenChange])

  if (!open || slides.length === 0 || typeof document === 'undefined') {
    return null
  }

  const currentSlide = slides[activeIndex] ?? slides[0]

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (slides.length <= 1) return
    const { offset, velocity } = info

    if (isRtl) {
      if (offset.x > SWIPE_DISTANCE_THRESHOLD || velocity.x > SWIPE_VELOCITY_THRESHOLD) {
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

  const variants = {
    enter: (dir: number) => ({
      x: dir === 0 ? 0 : (isRtl ? -dir : dir) * 280,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (dir: number) => ({
      x: dir === 0 ? 0 : (isRtl ? dir : -dir) * 280,
      opacity: 0,
    }),
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-foreground select-none"
      role="dialog"
      aria-modal="true"
      aria-label={productName || t('products.media.galleryTitle', 'Product Photos')}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-white/10 text-foreground/90 shrink-0">
            {activeIndex + 1} / {slides.length}
          </span>
          {currentSlide.isPrimary && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 shrink-0">
              <Star className="h-3 w-3 fill-current" />
              {t('products.media.coverBadge', 'Cover')}
            </span>
          )}
          {productName && (
            <span className="text-sm font-medium text-foreground/90 truncate">
              {productName}
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onOpenChange(false)}
          className="h-9 w-9 p-0 text-foreground hover:bg-white/15 hover:text-white shrink-0"
          aria-label={t('products.media.closeLightbox', 'Close viewer')}
        >
          <X className="h-5 w-5" />
        </Button>
      </div>

      {/* Main Touch-Swipeable Stage */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden touch-pan-y px-2 sm:px-14">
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
            className="w-full h-full flex items-center justify-center cursor-grab active:cursor-grabbing"
          >
            <img
              src={currentSlide.url}
              alt={currentSlide.fileName || productName || t('products.mediaExtra.defaultAlt')}
              draggable={false}
              className="max-h-[72vh] max-w-full object-contain rounded-lg pointer-events-none"
            />
          </motion.div>
        </AnimatePresence>

        {slides.length > 1 && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={isRtl ? goNext : goPrev}
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 p-0 rounded-full bg-black/60 hover:bg-black/80 text-foreground border border-white/15"
              aria-label={
                isRtl
                  ? t('products.media.nextSlide', 'Next image')
                  : t('products.media.prevSlide', 'Previous image')
              }
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={isRtl ? goPrev : goNext}
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 p-0 rounded-full bg-black/60 hover:bg-black/80 text-foreground border border-white/15"
              aria-label={
                isRtl
                  ? t('products.media.prevSlide', 'Previous image')
                  : t('products.media.nextSlide', 'Next image')
              }
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </>
        )}
      </div>

      {/* Bottom Dots & Thumbnail Strip */}
      {slides.length > 1 && (
        <div className="px-4 pb-5 pt-2 flex flex-col items-center gap-3 border-t border-white/10 bg-black/60">
          <div className="flex items-center gap-1.5">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goToIndex(idx)}
                aria-label={`${idx + 1} / ${slides.length}`}
                className={`h-2 rounded-full transition-all ${
                  idx === activeIndex
                    ? 'w-6 bg-white'
                    : 'w-2 bg-white/35 hover:bg-white/60'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto max-w-full py-1">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goToIndex(idx)}
                className={`relative h-14 w-14 rounded-md overflow-hidden border-2 shrink-0 transition-all ${
                  idx === activeIndex
                    ? 'border-white ring-2 ring-white/40 scale-105'
                    : 'border-white/20 opacity-60 hover:opacity-100'
                }`}
              >
                <img
                  src={s.url}
                  alt={s.fileName || t('products.mediaExtra.photoNumberAlt', { number: idx + 1 })}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>,
    document.body
  )
}
