import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { getRouter } from '@/router'
import { Route as RootRoute } from '@/routes/__root'
import { NotFoundPage } from '@/components/common/NotFoundPage'
import { RouteErrorPage } from '@/components/common/RouteErrorPage'
import i18n from '@/lib/i18n'

describe('Router & 404 Configuration', () => {
  it('should initialize router with defaultNotFoundComponent and defaultErrorComponent configured', () => {
    const router = getRouter()
    expect(router).toBeDefined()
    expect(router.options.defaultNotFoundComponent).toBe(NotFoundPage)
    expect(router.options.defaultErrorComponent).toBe(RouteErrorPage)
  })

  it('should have notFoundComponent and errorComponent configured on root route', () => {
    expect(RootRoute.options.notFoundComponent).toBe(NotFoundPage)
    expect(typeof RootRoute.options.errorComponent).toBe('function')
  })

  it('should have symmetrical 404 and error fallback translation keys in English and Arabic locales', async () => {
    await i18n.changeLanguage('en')
    expect(i18n.t('error.notFoundTitle')).toBe('404 - Page Not Found')
    expect(i18n.t('error.returnHome')).toBe('Back to Dashboard')
    expect(i18n.t('error.unexpectedTitle')).toBe('Something Went Wrong')
    expect(i18n.t('error.retry')).toBe('Try Again')

    await i18n.changeLanguage('ar')
    expect(i18n.t('error.notFoundTitle')).toBe('٤٠٤ - الصفحة غير موجودة')
    expect(i18n.t('error.returnHome')).toBe('العودة للوحة التحكم')
    expect(i18n.t('error.unexpectedTitle')).toBe('حدث خطأ غير متوقع')
    expect(i18n.t('error.retry')).toBe('إعادة المحاولة')
  })

  it('should enforce TanStack Router code-splitting: no non-Route exports in src/routes', () => {
    const routesDir = path.resolve(process.cwd(), 'src/routes')

    function getFiles(dir: string): string[] {
      const entries = fs.readdirSync(dir, { withFileTypes: true })
      const files: string[] = []
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          files.push(...getFiles(fullPath))
        } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
          files.push(fullPath)
        }
      }
      return files
    }

    const routeFiles = getFiles(routesDir)
    const offendingExports: { file: string; line: string }[] = []

    for (const file of routeFiles) {
      const content = fs.readFileSync(file, 'utf-8')
      const lines = content.split('\n')
      lines.forEach((line, index) => {
        const trimmed = line.trim()
        // Allowed exports in TanStack Router route files: export const Route, export default (if applicable)
        if (
          trimmed.startsWith('export ') &&
          !trimmed.startsWith('export const Route') &&
          !trimmed.startsWith('export default') &&
          !trimmed.startsWith('export type')
        ) {
          const relativePath = path.relative(process.cwd(), file)
          offendingExports.push({ file: `${relativePath}:${index + 1}`, line: trimmed })
        }
      })
    }

    expect(offendingExports).toEqual([])
  })
})
