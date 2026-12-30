/**
 * DevOps PWA Build Verification Script
 * Validates dist/client manifest, icons, offline fallback, and injected Service Worker.
 */
import fs from 'node:fs'
import path from 'node:path'

const distClient = path.resolve(process.cwd(), 'dist', 'client')
const errors = []

function assertFile(relPath, label) {
  const full = path.join(distClient, relPath)
  if (!fs.existsSync(full)) {
    errors.push(`Missing ${label}: ${relPath}`)
    return null
  }
  const stat = fs.statSync(full)
  if (stat.size === 0) {
    errors.push(`Empty ${label}: ${relPath}`)
    return null
  }
  return full
}

// 1. Check manifest.webmanifest
const manifestPath = assertFile('manifest.webmanifest', 'Web App Manifest')
if (manifestPath) {
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
    for (const field of ['name', 'short_name', 'start_url', 'display', 'icons']) {
      if (!manifest[field]) {
        errors.push(`Manifest missing required field: ${field}`)
      }
    }
    const icons = Array.isArray(manifest.icons) ? manifest.icons : []
    const has192 = icons.some((i) => i.sizes === '192x192')
    const has512 = icons.some((i) => i.sizes === '512x512')
    const hasMaskable = icons.some((i) => String(i.purpose || '').includes('maskable'))
    if (!has192) errors.push('Manifest missing 192x192 icon')
    if (!has512) errors.push('Manifest missing 512x512 icon')
    if (!hasMaskable) errors.push('Manifest missing maskable icon')

    for (const icon of icons) {
      const iconRel = String(icon.src || '').replace(/^\//, '')
      assertFile(iconRel, `Manifest icon (${icon.src})`)
    }
  } catch (err) {
    errors.push(`Invalid manifest JSON: ${err.message}`)
  }
}

// 2. Check offline fallback page, script, and favicon.ico
assertFile('offline.html', 'Offline fallback page')
assertFile('offline.js', 'Offline fallback script')
const faviconPath = assertFile('favicon.ico', 'Favicon ICO')
if (faviconPath) {
  const buf = fs.readFileSync(faviconPath)
  const isValidIco =
    buf.length >= 22 &&
    buf.readUInt16LE(0) === 0 &&
    buf.readUInt16LE(2) === 1 &&
    buf.readUInt16LE(4) >= 1
  if (!isValidIco) {
    errors.push('Invalid favicon.ico header signature')
  }
}

// 2b. Verify zero source maps leak into production client build
function collectMapFiles(dir) {
  const found = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      found.push(...collectMapFiles(full))
    } else if (entry.isFile() && entry.name.endsWith('.map')) {
      found.push(path.relative(distClient, full))
    }
  }
  return found
}
const mapFiles = fs.existsSync(distClient) ? collectMapFiles(distClient) : []
if (mapFiles.length > 0) {
  errors.push(`Production build must not contain source maps: ${mapFiles.join(', ')}`)
}

// 3. Check built Service Worker
const swPath = assertFile('sw.js', 'Service Worker')
if (swPath) {
  const swContent = fs.readFileSync(swPath, 'utf-8')
  if (swContent.includes('self.__WB_MANIFEST')) {
    errors.push('Service Worker still contains uninjected self.__WB_MANIFEST placeholder')
  }
  if (!swContent.includes('offline.html')) {
    errors.push('Service Worker does not reference offline.html fallback')
  }
}

if (errors.length > 0) {
  console.error('[verify-pwa] FAILED:')
  for (const e of errors) console.error(`  - ${e}`)
  process.exit(1)
}

console.log('[verify-pwa] PASSED: Manifest, icons, offline.html, and Workbox sw.js are valid.')
