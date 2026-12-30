import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

interface Rgb {
  r: number
  g: number
  b: number
  a: number
}

function parseColor(value: string): Rgb {
  const trimmed = value.trim()
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1)
    if (hex.length === 3) {
      return {
        r: Number.parseInt(hex[0] + hex[0], 16),
        g: Number.parseInt(hex[1] + hex[1], 16),
        b: Number.parseInt(hex[2] + hex[2], 16),
        a: 1,
      }
    }
    if (hex.length === 6) {
      return {
        r: Number.parseInt(hex.slice(0, 2), 16),
        g: Number.parseInt(hex.slice(2, 4), 16),
        b: Number.parseInt(hex.slice(4, 6), 16),
        a: 1,
      }
    }
  }

  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
  )
  if (rgbaMatch) {
    return {
      r: Number.parseFloat(rgbaMatch[1]),
      g: Number.parseFloat(rgbaMatch[2]),
      b: Number.parseFloat(rgbaMatch[3]),
      a: rgbaMatch[4] !== undefined ? Number.parseFloat(rgbaMatch[4]) : 1,
    }
  }

  throw new Error(`Unsupported color syntax in token check: ${value}`)
}

function compositeOver(fg: Rgb, bg: Rgb): Rgb {
  const alpha = fg.a
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
    a: 1,
  }
}

function relativeLuminance(rgb: Rgb): number {
  const channel = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b)
}

function contrastRatio(fgRaw: string, bgRaw: string, underlyingRaw?: string): number {
  let bg = parseColor(bgRaw)
  if (bg.a < 1) {
    if (!underlyingRaw) {
      throw new Error(`Translucent background ${bgRaw} requires an opaque underlying color`)
    }
    bg = compositeOver(bg, parseColor(underlyingRaw))
  }
  let fg = parseColor(fgRaw)
  if (fg.a < 1) {
    fg = compositeOver(fg, bg)
  }
  const l1 = relativeLuminance(fg)
  const l2 = relativeLuminance(bg)
  const lighter = Math.max(l1, l2)
  const darker = Math.min(l1, l2)
  return (lighter + 0.05) / (darker + 0.05)
}

function extractBlockTokens(css: string, selector: ':root' | '.dark'): Record<string, string> {
  const escaped = selector.replace('.', '\\.')
  const regex = new RegExp(`^${escaped}\\s*\\{([\\s\\S]*?)^\\}`, 'm')
  const match = css.match(regex)
  if (!match) {
    throw new Error(`Could not find top-level ${selector} block in globals.css`)
  }
  const tokens: Record<string, string> = {}
  const declRegex = /--([a-z0-9-]+)\s*:\s*([^;]+);/gi
  let decl: RegExpExecArray | null = declRegex.exec(match[1])
  while (decl) {
    tokens[`--${decl[1]}`] = decl[2].trim()
    decl = declRegex.exec(match[1])
  }
  return tokens
}

const globalsPath = path.resolve(process.cwd(), 'src/styles/globals.css')
const globalsCss = fs.readFileSync(globalsPath, 'utf8')
const lightTokens = extractBlockTokens(globalsCss, ':root')
const darkTokens = extractBlockTokens(globalsCss, '.dark')

const statusFamilies = ['blue', 'emerald', 'amber', 'rose', 'purple', 'teal', 'slate'] as const

describe('Design System Tokens — WCAG 2.2 AA Contrast & CSSWG Standards', () => {
  it('enforces required CSSWG architecture rules in globals.css', () => {
    expect(globalsCss).toContain('@layer base')
    expect(globalsCss).toContain('@layer components')
    expect(globalsCss).toContain('@media (prefers-reduced-motion: reduce)')
    expect(globalsCss).toContain('@media (forced-colors: active)')
    expect(globalsCss).toContain('@media (pointer: coarse)')
    expect(globalsCss).toContain(':root[data-density="compact"]')
    expect(globalsCss).toContain('@supports (color: color-mix(in oklab, red, blue))')
  })

  it.each([
    ['light', lightTokens],
    ['dark', darkTokens],
  ] as const)('%s theme meets WCAG 2.2 AA >= 4.5:1 text contrast on core surfaces', (_mode, tokens) => {
    expect(contrastRatio(tokens['--foreground'], tokens['--background'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--card-foreground'], tokens['--card'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--popover-foreground'], tokens['--popover'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--muted-foreground'], tokens['--background'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--muted-foreground'], tokens['--card'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--primary-foreground'], tokens['--primary'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--destructive-foreground'], tokens['--destructive'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--primary-text'], tokens['--background'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--primary-text'], tokens['--card'])).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(tokens['--secondary-foreground'], tokens['--secondary'])).toBeGreaterThanOrEqual(4.5)
    expect(
      contrastRatio(tokens['--accent-foreground'], tokens['--accent'], tokens['--card']),
    ).toBeGreaterThanOrEqual(4.5)
  })

  it.each([
    ['light', lightTokens],
    ['dark', darkTokens],
  ] as const)('%s theme meets WCAG 2.2 SC 1.4.11 >= 3.0:1 UI boundary contrast', (_mode, tokens) => {
    expect(contrastRatio(tokens['--input'], tokens['--card'])).toBeGreaterThanOrEqual(3.0)
    expect(contrastRatio(tokens['--input'], tokens['--background'])).toBeGreaterThanOrEqual(3.0)
    expect(contrastRatio(tokens['--border-strong'], tokens['--card'])).toBeGreaterThanOrEqual(3.0)
    expect(contrastRatio(tokens['--ring'], tokens['--card'])).toBeGreaterThanOrEqual(3.0)
  })

  it.each([
    ['light', lightTokens],
    ['dark', darkTokens],
  ] as const)('%s theme semantic status badges meet >= 4.5:1 text contrast over card & canvas', (_mode, tokens) => {
    for (const family of statusFamilies) {
      const text = tokens[`--status-${family}-text`]
      const bg = tokens[`--status-${family}-bg`]
      expect(text, `missing --status-${family}-text`).toBeDefined()
      expect(bg, `missing --status-${family}-bg`).toBeDefined()
      expect(
        contrastRatio(text, bg, tokens['--card']),
        `--status-${family}-text on --card`,
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastRatio(text, bg, tokens['--background']),
        `--status-${family}-text on --background`,
      ).toBeGreaterThanOrEqual(4.5)
    }
  })
})
