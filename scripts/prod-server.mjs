/**
 * Production Node.js HTTP Server for TanStack Start + Workbox PWA
 *
 * Serves static client/PWA assets from `dist/client` via an in-memory startup index
 * with pre-compressed `.br`/`.gz` zero-CPU delivery, caching, ETag, and pre-computed
 * security headers, handles `/api/health` liveness directly, and bridges SSR/API/serverFn
 * requests to `dist/server/server.js`. Designed to run behind Coolify's Traefik/Caddy
 * reverse proxy (or standalone Caddy).
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { pathToFileURL } from 'node:url'
import zlib from 'node:zlib'

const HOST = process.env.HOST || '0.0.0.0'
const PORT = Number(process.env.PORT) || 3000
const SHUTDOWN_TIMEOUT_MS = Number(process.env.SHUTDOWN_TIMEOUT_MS) || 15000
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS) || 60000

const rootDir = process.cwd()
const distClientDir = path.resolve(rootDir, 'dist', 'client')
const serverEntryPath = path.resolve(rootDir, 'dist', 'server', 'server.js')

if (!fs.existsSync(serverEntryPath)) {
  console.error(`[prod-server] Missing server bundle at ${serverEntryPath}. Run "pnpm run build" first.`)
  process.exit(1)
}

const serverModule = await import(pathToFileURL(serverEntryPath).href)
const serverEntry = serverModule.default
if (!serverEntry || typeof serverEntry.fetch !== 'function') {
  console.error('[prod-server] Invalid server entry: expected default export with fetch(request).')
  process.exit(1)
}

const MIME_TYPES = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
}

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

function addOriginWithWebsocket(origins, rawUrl, isProduction) {
  if (!rawUrl) return
  const trimmed = String(rawUrl).trim()
  if (!trimmed) return
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      if (isProduction && parsed.protocol === 'http:') return
      origins.add(parsed.origin)
      origins.add(`${parsed.protocol === 'https:' ? 'wss:' : 'ws:'}//${parsed.host}`)
    } else if (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') {
      if (isProduction && parsed.protocol === 'ws:') return
      origins.add(parsed.origin)
    }
  } catch {
    if (!/[\s;'"]/.test(trimmed)) {
      origins.add(trimmed)
    }
  }
}

function buildDynamicCsp() {
  const isProduction = process.env.NODE_ENV === 'production'
  const origins = new Set([
    "'self'",
    'https://*.supabase.co',
    'wss://*.supabase.co',
    'https://maps.googleapis.com',
    'https://places.googleapis.com',
    'https://maps.gstatic.com',
  ])
  if (!isProduction) {
    origins.add('http://localhost:8001')
    origins.add('ws://localhost:8001')
  }

  const rawViteSupabaseUrl = process.env.VITE_SUPABASE_URL?.trim() || ''
  const rawSupabaseUrl = process.env.SUPABASE_URL?.trim() || ''
  const rawExtraConnectSrc = process.env.CSP_EXTRA_CONNECT_SRC?.trim() || ''

  if (isProduction) {
    if (
      rawViteSupabaseUrl.toLowerCase().startsWith('http://') ||
      rawSupabaseUrl.toLowerCase().startsWith('http://')
    ) {
      console.warn(
        '[prod-server] Warning: Production CSP strips plaintext http:// Supabase origins; set VITE_SUPABASE_URL and SUPABASE_URL to https:// in runtime env.',
      )
    }
    if (!rawViteSupabaseUrl && !rawSupabaseUrl && !rawExtraConnectSrc) {
      console.warn(
        '[prod-server] Warning: VITE_SUPABASE_URL / SUPABASE_URL not set at runtime; custom Supabase origins are not in CSP connect-src.',
      )
    }
  }

  addOriginWithWebsocket(origins, rawViteSupabaseUrl, isProduction)
  addOriginWithWebsocket(origins, rawSupabaseUrl, isProduction)
  if (rawExtraConnectSrc) {
    for (const token of rawExtraConnectSrc.split(/[\s,]+/)) {
      addOriginWithWebsocket(origins, token, isProduction)
    }
  }
  const connectSrcList = Array.from(origins)
  return {
    csp: [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: https: blob:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      `connect-src ${connectSrcList.join(' ')}`,
      "frame-ancestors 'none'",
    ].join('; '),
    connectSrcList,
  }
}

const { csp: STATIC_CSP, connectSrcList: STATIC_CONNECT_SRC_ORIGINS } = buildDynamicCsp()

function buildStaticAssetIndex(baseDir) {
  const index = new Map()
  if (!fs.existsSync(baseDir)) {
    return index
  }

  function walk(currentDir, urlPrefix) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath, `${urlPrefix}/${entry.name}`)
        continue
      }
      if (!entry.isFile()) continue
      if (entry.name.endsWith('.br') || entry.name.endsWith('.gz')) continue

      const stat = fs.statSync(fullPath)
      const ext = path.extname(entry.name).toLowerCase()
      const baseTag = `${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}`
      const pathname = `${urlPrefix}/${entry.name}`

      const brPath = `${fullPath}.br`
      let br = null
      if (fs.existsSync(brPath)) {
        const brStat = fs.statSync(brPath)
        if (brStat.isFile()) {
          br = {
            filePath: brPath,
            size: brStat.size,
            etag: `W/"${baseTag}-br"`,
          }
        }
      }

      const gzPath = `${fullPath}.gz`
      let gz = null
      if (fs.existsSync(gzPath)) {
        const gzStat = fs.statSync(gzPath)
        if (gzStat.isFile()) {
          gz = {
            filePath: gzPath,
            size: gzStat.size,
            etag: `W/"${baseTag}-gz"`,
          }
        }
      }

      index.set(pathname, {
        filePath: fullPath,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
        mtimeUtc: stat.mtime.toUTCString(),
        ext,
        contentType: MIME_TYPES[ext] || 'application/octet-stream',
        etag: `W/"${baseTag}"`,
        br,
        gz,
      })
    }
  }

  walk(baseDir, '')
  return index
}

const staticAssets = buildStaticAssetIndex(distClientDir)

function getForwardedHeader(req, name) {
  const raw = req.headers[name]
  if (!raw) return ''
  const value = Array.isArray(raw) ? raw[0] : raw
  return value.split(',')[0].trim()
}

function setBaselineSecurityHeaders(res, isHttps) {
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(), geolocation=(self), browsing-topics=()',
  )
  res.setHeader('Content-Security-Policy', STATIC_CSP)

  if (isHttps || process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
}

function setStaticSecurityAndCacheHeaders(res, pathname, isHttps) {
  setBaselineSecurityHeaders(res, isHttps)

  if (pathname === '/sw.js') {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
    res.setHeader('Service-Worker-Allowed', '/')
  } else if (pathname === '/manifest.webmanifest') {
    res.setHeader('Cache-Control', 'public, max-age=3600')
  } else if (pathname.startsWith('/assets/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  } else if (pathname.startsWith('/icons/') || pathname === '/favicon.ico') {
    res.setHeader('Cache-Control', 'public, max-age=86400')
  } else {
    res.setHeader('Cache-Control', 'public, max-age=3600')
  }
}

const DEFAULT_MAX_BODY_BYTES = 2 * 1024 * 1024
const UPLOAD_MAX_BODY_BYTES = 25 * 1024 * 1024
const SAFE_HOST_HEADER_REGEX = /^[a-z0-9.-]+(:\d{1,5})?$/i

function resolveAllowedHosts() {
  const allowed = new Set()
  if (process.env.ALLOWED_HOSTS) {
    for (const entry of process.env.ALLOWED_HOSTS.split(',')) {
      const normalized = entry.trim().toLowerCase()
      if (normalized) allowed.add(normalized)
    }
  }
  if (process.env.APP_URL) {
    try {
      const parsed = new URL(process.env.APP_URL.trim())
      if (parsed.host) allowed.add(parsed.host.toLowerCase())
      if (parsed.hostname) allowed.add(parsed.hostname.toLowerCase())
    } catch {
      // ignore invalid APP_URL
    }
  }
  if (allowed.size > 0) {
    allowed.add('localhost')
    allowed.add(`localhost:${PORT}`)
    allowed.add('127.0.0.1')
    allowed.add(`127.0.0.1:${PORT}`)
  }
  return allowed
}

const ALLOWED_HOSTS = resolveAllowedHosts()

function isAllowedHost(rawHost) {
  if (!rawHost) return false
  const candidate = String(rawHost).trim().toLowerCase()
  if (!SAFE_HOST_HEADER_REGEX.test(candidate)) {
    return false
  }
  if (ALLOWED_HOSTS.size === 0) {
    return true
  }
  const hostnameOnly = candidate.replace(/:\d+$/, '')
  return ALLOWED_HOSTS.has(candidate) || ALLOWED_HOSTS.has(hostnameOnly)
}

function resolveMaxBodyBytes(pathname, contentType) {
  const lowerPath = pathname.toLowerCase()
  const lowerContentType = String(contentType || '').toLowerCase()
  if (
    lowerPath.includes('/import') ||
    lowerPath.includes('/upload') ||
    lowerPath.includes('/documents') ||
    lowerPath.includes('/images') ||
    lowerContentType.startsWith('multipart/form-data')
  ) {
    return UPLOAD_MAX_BODY_BYTES
  }
  return DEFAULT_MAX_BODY_BYTES
}

function sendJsonError(req, res, statusCode, errorMessage, isHttps, destroySocket = false) {
  if (!res.headersSent) {
    res.statusCode = statusCode
    setBaselineSecurityHeaders(res, isHttps)
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    if (destroySocket) {
      res.setHeader('Connection', 'close')
    }
    res.end(JSON.stringify({ error: errorMessage }))
  }
  if (destroySocket && !req.destroyed) {
    req.destroy()
  }
}

function resolveStaticAsset(pathname) {
  if (!pathname || pathname === '/') return null
  if (pathname.toLowerCase().endsWith('.map')) return null
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  return staticAssets.get(decoded) ?? null
}

function matchesIfNoneMatch(headerValue, etag) {
  if (!headerValue) return false
  if (headerValue.trim() === '*') return true
  return headerValue
    .split(',')
    .some((candidate) => candidate.trim() === etag)
}

async function serveStaticFile(req, res, pathname, asset, isHttps) {
  const acceptEncoding = String(req.headers['accept-encoding'] || '')
  const wantsBr = /\bbr\b/i.test(acceptEncoding)
  const wantsGzip = /\bgzip\b/i.test(acceptEncoding)

  let precompressed = null
  let encoding = null
  let dynamicCompression = false

  if (wantsBr && asset.br) {
    precompressed = asset.br
    encoding = 'br'
  } else if (wantsGzip && asset.gz) {
    precompressed = asset.gz
    encoding = 'gzip'
  } else if (
    asset.size >= 1024 &&
    COMPRESSIBLE_EXTENSIONS.has(asset.ext) &&
    req.method === 'GET'
  ) {
    if (wantsBr) {
      encoding = 'br'
      dynamicCompression = true
    } else if (wantsGzip) {
      encoding = 'gzip'
      dynamicCompression = true
    }
  }

  const activeFilePath = precompressed ? precompressed.filePath : asset.filePath
  const activeSize = precompressed ? precompressed.size : asset.size
  const activeEtag = precompressed ? precompressed.etag : asset.etag

  setStaticSecurityAndCacheHeaders(res, pathname, isHttps)
  res.setHeader('Content-Type', asset.contentType)
  res.setHeader('ETag', activeEtag)
  res.setHeader('Last-Modified', asset.mtimeUtc)
  if (COMPRESSIBLE_EXTENSIONS.has(asset.ext)) {
    res.setHeader('Vary', 'Accept-Encoding')
  }

  if (matchesIfNoneMatch(req.headers['if-none-match'], activeEtag)) {
    res.statusCode = 304
    res.end()
    return
  }

  if (encoding) {
    res.setHeader('Content-Encoding', encoding)
  }
  if (!dynamicCompression) {
    res.setHeader('Content-Length', activeSize)
  }

  res.statusCode = 200
  if (req.method === 'HEAD') {
    res.end()
    return
  }

  const readStream = fs.createReadStream(activeFilePath)
  if (dynamicCompression && encoding === 'br') {
    await pipeline(
      readStream,
      zlib.createBrotliCompress({
        params: {
          [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
        },
      }),
      res,
    )
  } else if (dynamicCompression && encoding === 'gzip') {
    await pipeline(readStream, zlib.createGzip({ level: 6 }), res)
  } else {
    await pipeline(readStream, res)
  }
}

function toWebHeaders(nodeHeaders) {
  const headers = new Headers()
  for (const [key, value] of Object.entries(nodeHeaders)) {
    if (value === undefined) continue
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item)
      }
    } else {
      headers.set(key, value)
    }
  }
  return headers
}

let isShuttingDown = false

function handleHealthProbe(req, res, isHttps) {
  setBaselineSecurityHeaders(res, isHttps)
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')

  if (isShuttingDown) {
    res.statusCode = 503
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    res.end(JSON.stringify({ status: 'shutting_down' }))
    return
  }

  res.statusCode = 200
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  res.end(JSON.stringify({ status: 'ok' }))
}

async function handleRequest(req, res) {
  const trustProxy = process.env.TRUST_PROXY !== 'false'
  const rawForwardedProto = trustProxy ? getForwardedHeader(req, 'x-forwarded-proto').toLowerCase() : ''
  const proto = rawForwardedProto === 'https' || rawForwardedProto === 'http' ? rawForwardedProto : 'http'
  const isHttps = proto === 'https'

  const rawUrl = req.url || '/'
  if (!rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
    sendJsonError(req, res, 400, 'Invalid request URL', isHttps)
    return
  }

  const forwardedHost = trustProxy ? getForwardedHeader(req, 'x-forwarded-host') : ''
  const host = forwardedHost || req.headers.host || `localhost:${PORT}`
  if (!isAllowedHost(host)) {
    sendJsonError(req, res, 400, 'Invalid or disallowed Host header', isHttps)
    return
  }

  let requestUrl
  try {
    requestUrl = new URL(rawUrl, `${proto}://${host}`)
  } catch {
    sendJsonError(req, res, 400, 'Malformed request URL', isHttps)
    return
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && requestUrl.pathname === '/api/health') {
    handleHealthProbe(req, res, isHttps)
    return
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    if (requestUrl.pathname.toLowerCase().endsWith('.map')) {
      res.statusCode = 404
      setBaselineSecurityHeaders(res, isHttps)
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.end('Not Found')
      return
    }
    const asset = resolveStaticAsset(requestUrl.pathname)
    if (asset) {
      await serveStaticFile(req, res, requestUrl.pathname, asset, isHttps)
      return
    }
  }

  const method = req.method || 'GET'
  const hasBody = method !== 'GET' && method !== 'HEAD'
  const maxBodyBytes = resolveMaxBodyBytes(requestUrl.pathname, req.headers['content-type'])
  const contentLengthHeader = Number(req.headers['content-length'] || 0)
  if (hasBody && Number.isFinite(contentLengthHeader) && contentLengthHeader > maxBodyBytes) {
    sendJsonError(
      req,
      res,
      413,
      `Payload too large (max ${Math.round(maxBodyBytes / (1024 * 1024))} MB)`,
      isHttps,
      true,
    )
    return
  }

  const webHeaders = toWebHeaders(req.headers)
  webHeaders.delete('x-internal-remote-ip')
  if (req.socket?.remoteAddress) {
    webHeaders.set('x-internal-remote-ip', req.socket.remoteAddress)
  }

  const init = {
    method,
    headers: webHeaders,
  }

  if (hasBody) {
    let totalBytes = 0
    const chunks = []
    for await (const chunk of req) {
      totalBytes += chunk.length
      if (totalBytes > maxBodyBytes) {
        sendJsonError(
          req,
          res,
          413,
          `Payload too large (max ${Math.round(maxBodyBytes / (1024 * 1024))} MB)`,
          isHttps,
          true,
        )
        return
      }
      chunks.push(chunk)
    }
    init.body = Buffer.concat(chunks)
  }

  const webRequest = new Request(requestUrl.href, init)
  const webResponse = await serverEntry.fetch(webRequest)

  res.statusCode = webResponse.status

  const setCookies =
    typeof webResponse.headers.getSetCookie === 'function'
      ? webResponse.headers.getSetCookie()
      : []

  for (const [key, value] of webResponse.headers.entries()) {
    if (key.toLowerCase() === 'set-cookie') continue
    res.setHeader(key, value)
  }

  if (setCookies.length > 0) {
    res.setHeader('Set-Cookie', setCookies)
  }

  if (
    isHttps &&
    !res.hasHeader('Strict-Transport-Security')
  ) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }

  if (method === 'HEAD' || !webResponse.body) {
    res.end()
    return
  }

  await pipeline(Readable.fromWeb(webResponse.body), res)
}

const server = http.createServer((req, res) => {
  if (isShuttingDown) {
    res.setHeader('Connection', 'close')
  }

  handleRequest(req, res).catch((err) => {
    const code = err?.code
    if (code === 'ERR_STREAM_PREMATURE_CLOSE' || code === 'ECONNRESET') {
      return
    }
    console.error('[prod-server] Unhandled request error:', err)
    if (!res.headersSent) {
      res.statusCode = 500
      setBaselineSecurityHeaders(res, process.env.NODE_ENV === 'production')
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Internal Server Error' }))
    } else if (!res.destroyed) {
      res.destroy()
    }
  })
})

server.keepAliveTimeout = 65_000
server.headersTimeout = 20_000
server.requestTimeout = REQUEST_TIMEOUT_MS

server.listen(PORT, HOST, () => {
  console.log(
    `[prod-server] Listening on http://${HOST}:${PORT} (NODE_ENV=${process.env.NODE_ENV || 'production'}, assets=${staticAssets.size})`,
  )
  console.log(
    `[prod-server] Active CSP connect-src origins: ${STATIC_CONNECT_SRC_ORIGINS.join(' ')}`,
  )
})

async function closeDbPoolsIfActive() {
  const g = globalThis
  try {
    if (g.prisma && typeof g.prisma.$disconnect === 'function') {
      await g.prisma.$disconnect()
    }
  } catch (err) {
    console.warn('[prod-server] Failed to disconnect Prisma during shutdown:', err)
  }
  try {
    if (g.pgPool && typeof g.pgPool.end === 'function') {
      await g.pgPool.end()
    }
  } catch (err) {
    console.warn('[prod-server] Failed to end pgPool during shutdown:', err)
  }
}

function gracefulShutdown(signal) {
  if (isShuttingDown) return
  isShuttingDown = true
  console.log(`[prod-server] Received ${signal}, draining connections...`)

  const forceTimer = setTimeout(() => {
    console.error('[prod-server] Forced shutdown after drain timeout.')
    process.exit(1)
  }, SHUTDOWN_TIMEOUT_MS)
  forceTimer.unref()

  if (typeof server.closeIdleConnections === 'function') {
    server.closeIdleConnections()
  }

  server.close(async (err) => {
    await closeDbPoolsIfActive()
    clearTimeout(forceTimer)
    if (err) {
      console.error('[prod-server] Error closing HTTP server:', err)
      process.exit(1)
    }
    console.log('[prod-server] Shutdown complete.')
    process.exit(0)
  })
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => gracefulShutdown('SIGINT'))
