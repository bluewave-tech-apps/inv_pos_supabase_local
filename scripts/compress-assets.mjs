/**
 * Pre-compress built static assets under `dist/client` into sibling `.br` and `.gz` files
 * so `scripts/prod-server.mjs` can serve them with zero runtime compression CPU overhead.
 */
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import zlib from 'node:zlib'

const brotliCompressAsync = promisify(zlib.brotliCompress)
const gzipAsync = promisify(zlib.gzip)

const MIN_COMPRESS_BYTES = 1024
const COMPRESSIBLE_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.css',
  '.html',
  '.json',
  '.webmanifest',
  '.svg',
  '.txt',
  '.xml',
])

const distClientDir = path.resolve(process.cwd(), 'dist', 'client')

async function collectFiles(dir, acc = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await collectFiles(fullPath, acc)
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase()
      if (ext === '.br' || ext === '.gz') continue
      if (COMPRESSIBLE_EXTENSIONS.has(ext)) {
        acc.push(fullPath)
      }
    }
  }
  return acc
}

async function compressFile(filePath) {
  const original = await fs.readFile(filePath)
  if (original.length < MIN_COMPRESS_BYTES) {
    return { skipped: true, brWritten: false, gzWritten: false, savedBytes: 0 }
  }

  const [brBuffer, gzBuffer] = await Promise.all([
    brotliCompressAsync(original, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: original.length,
      },
    }),
    gzipAsync(original, { level: 9 }),
  ])

  let brWritten = false
  let gzWritten = false
  let savedBytes = 0

  if (brBuffer.length < original.length) {
    await fs.writeFile(`${filePath}.br`, brBuffer)
    brWritten = true
    savedBytes += original.length - brBuffer.length
  }

  if (gzBuffer.length < original.length) {
    await fs.writeFile(`${filePath}.gz`, gzBuffer)
    gzWritten = true
    if (!brWritten) {
      savedBytes += original.length - gzBuffer.length
    }
  }

  return { skipped: false, brWritten, gzWritten, savedBytes }
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = []
  let index = 0

  async function next() {
    while (index < items.length) {
      const current = items[index++]
      results.push(await worker(current))
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next())
  await Promise.all(workers)
  return results
}

async function main() {
  try {
    const stat = await fs.stat(distClientDir)
    if (!stat.isDirectory()) {
      throw new Error(`${distClientDir} is not a directory`)
    }
  } catch {
    throw new Error(`Client build directory not found at ${distClientDir}. Run "vite build" first.`)
  }

  const candidates = await collectFiles(distClientDir)
  const concurrency = Math.max(2, Math.min(8, os.cpus().length || 4))
  const results = await runWithConcurrency(candidates, concurrency, compressFile)

  let processed = 0
  let brCount = 0
  let gzCount = 0
  let savedBytes = 0

  for (const res of results) {
    if (!res.skipped) processed++
    if (res.brWritten) brCount++
    if (res.gzWritten) gzCount++
    savedBytes += res.savedBytes
  }

  console.log(
    `[compress-assets] Processed ${processed} files (br: ${brCount}, gz: ${gzCount}, saved ${(savedBytes / 1024).toFixed(1)} KB)`,
  )
}

main().catch((err) => {
  console.error('[compress-assets] Failed:', err)
  process.exit(1)
})
