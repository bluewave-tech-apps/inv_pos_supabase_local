/**
 * Print Page-Size & Portal Orchestration Utilities
 * Dynamically sets @page size and document title for crisp thermal & A4/A5 printing
 * without browser chrome or modal backdrop artifacts.
 */

export type PosPaperSize = 'THERMAL_80MM' | 'THERMAL_58MM' | 'A4' | 'A5' | 'A4_LANDSCAPE'

const DYNAMIC_STYLE_ID = 'pos-dynamic-print-page'

function getPageCss(paperSize: PosPaperSize): string {
  switch (paperSize) {
    case 'THERMAL_58MM':
      return '@page { size: 58mm auto; margin: 0; }'
    case 'THERMAL_80MM':
      return '@page { size: 80mm auto; margin: 0; }'
    case 'A5':
      return '@page { size: A5 portrait; margin: 0; }'
    case 'A4_LANDSCAPE':
      return '@page { size: A4 landscape; margin: 0; }'
    case 'A4':
    default:
      return '@page { size: A4 portrait; margin: 0; }'
  }
}

function sanitizeFilenameTitle(title: string): string {
  return title.replace(/[\\/:*?"<>|]+/g, '-').trim()
}

/**
 * Triggers window.print() with an explicit @page size rule and clean PDF filename suggestion.
 */
export function printWithPageSize(paperSize: PosPaperSize, documentTitle?: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return

  const previousTitle = document.title
  const existingStyle = document.getElementById(DYNAMIC_STYLE_ID)
  if (existingStyle) existingStyle.remove()

  const styleEl = document.createElement('style')
  styleEl.id = DYNAMIC_STYLE_ID
  styleEl.setAttribute('media', 'print')
  styleEl.textContent = getPageCss(paperSize)
  document.head.appendChild(styleEl)

  if (documentTitle) {
    document.title = sanitizeFilenameTitle(documentTitle)
  }

  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    document.title = previousTitle
    const el = document.getElementById(DYNAMIC_STYLE_ID)
    if (el) el.remove()
    document.body.classList.remove('pos-printing-modal')
    window.removeEventListener('afterprint', cleanup)
  }

  window.addEventListener('afterprint', cleanup, { once: true })
  window.print()

  // Fallback cleanup if browser does not fire afterprint (e.g. headless/cancelled)
  window.setTimeout(cleanup, 60_000)
}

/**
 * Triggers print exclusively for content rendered inside #pos-print-portal.
 */
export function printPortalElement(paperSize: PosPaperSize, documentTitle?: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  document.body.classList.add('pos-printing-modal')
  // Allow one animation frame so portal content is visible before print snapshot
  window.requestAnimationFrame(() => {
    printWithPageSize(paperSize, documentTitle)
  })
}
