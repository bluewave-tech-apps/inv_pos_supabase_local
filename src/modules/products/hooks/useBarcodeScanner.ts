import { useEffect, useRef } from 'react'

interface UseBarcodeScannerOptions {
  onScan: (barcode: string) => void
  minChars?: number
  maxIntervalMs?: number
  enabled?: boolean
}

/**
 * Custom React Hook for Point-of-Sale Hardware Keyboard-Wedge Barcode Scanners.
 * Hardware scanners send character sequences rapidly followed by 'Enter'.
 */
export function useBarcodeScanner({
  onScan,
  minChars = 3,
  maxIntervalMs = 50,
  enabled = true,
}: UseBarcodeScannerOptions) {
  const bufferRef = useRef<string>('')
  const lastKeyTimeRef = useRef<number>(0)

  useEffect(() => {
    if (!enabled) return

    const handleKeyDown = (event: KeyboardEvent) => {
      const now = Date.now()
      const timeDiff = now - lastKeyTimeRef.current
      lastKeyTimeRef.current = now

      // If key is Enter, evaluate if we have a scanned barcode
      if (event.key === 'Enter') {
        const barcode = bufferRef.current.trim()
        if (barcode.length >= minChars) {
          event.preventDefault()
          onScan(barcode)
        }
        bufferRef.current = ''
        return
      }

      // If typing too slowly (> maxIntervalMs), reset buffer unless it's the first key
      if (timeDiff > maxIntervalMs && bufferRef.current.length > 0) {
        bufferRef.current = ''
      }

      // Only accumulate printable single characters
      if (event.key.length === 1) {
        bufferRef.current += event.key
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onScan, minChars, maxIntervalMs, enabled])
}

