/**
 * Build & Inject Workbox Service Worker for TanStack Start (Vite 6 multi-environment)
 *
 * Compiles `src/sw.ts` with esbuild and injects the precache manifest for `dist/client`
 * using `workbox-build`'s `injectManifest`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { build as esbuild } from 'esbuild'
import { injectManifest } from 'workbox-build'

const isDev = process.argv.includes('--dev')
const rootDir = process.cwd()
const swSrc = path.resolve(rootDir, 'src', 'sw.ts')
const clientDistDir = path.resolve(rootDir, 'dist', 'client')
const tmpSwBundle = path.resolve(rootDir, 'dist', 'sw.compiled.js')

async function main() {
  if (!fs.existsSync(swSrc)) {
    throw new Error(`Service worker source not found at ${swSrc}`)
  }

  if (isDev) {
    const devOut = path.resolve(rootDir, 'public', 'sw.js')
    await esbuild({
      entryPoints: [swSrc],
      outfile: devOut,
      bundle: true,
      format: 'iife',
      target: ['es2020'],
      minify: false,
      sourcemap: true,
      define: {
        'process.env.NODE_ENV': '"development"',
        'self.__WB_MANIFEST': '[]',
      },
    })
    console.log(`[build-sw] Compiled dev service worker to ${devOut}`)
    return
  }

  if (!fs.existsSync(clientDistDir)) {
    throw new Error(
      `Client build directory not found at ${clientDistDir}. Run "vite build" first.`
    )
  }

  fs.mkdirSync(path.dirname(tmpSwBundle), { recursive: true })

  // 1. Bundle TypeScript SW + Workbox runtime into a temporary JS file
  await esbuild({
    entryPoints: [swSrc],
    outfile: tmpSwBundle,
    bundle: true,
    format: 'iife',
    target: ['es2020'],
    minify: true,
    sourcemap: false,
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  })

  // 2. Inject Workbox precache manifest for dist/client assets
  const swDest = path.resolve(clientDistDir, 'sw.js')
  const { count, size, warnings } = await injectManifest({
    swSrc: tmpSwBundle,
    swDest,
    globDirectory: clientDistDir,
    globPatterns: [
      'assets/**/*.{js,css,woff,woff2,ttf,svg,png,jpg,jpeg,webp,ico}',
      'icons/**/*.{png,svg,ico}',
      'favicon.ico',
      'manifest.webmanifest',
      'offline.html',
      'offline.js',
    ],
    globIgnores: ['**/*.map', 'sw.js', 'workbox-*.js'],
    maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5 MB
    dontCacheBustURLsMatching: /^\/?assets\/.*-[a-zA-Z0-9_-]{8,}\./,
  })

  // Clean up temp compiled bundle
  if (fs.existsSync(tmpSwBundle)) {
    fs.unlinkSync(tmpSwBundle)
  }

  if (warnings.length > 0) {
    console.warn('[build-sw] Workbox warnings:', warnings)
  }

  console.log(
    `[build-sw] Built ${swDest}: precaching ${count} files (${(size / 1024).toFixed(1)} KB)`
  )
}

main().catch((err) => {
  console.error('[build-sw] Failed:', err)
  process.exit(1)
})
