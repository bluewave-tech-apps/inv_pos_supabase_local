/**
 * Production Node.js HTTP Server for TanStack Start + Workbox PWA
 *
 * Serves static client/PWA assets from `dist/client` with proper caching,
 * compression, ETag, and security headers, and bridges SSR/API/serverFn
 * requests to `dist/server/server.js`. Designed to run behind Coolify's
 * Traefik/Caddy reverse proxy (or standalone Caddy).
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

function addOriginWithWebsocket(origins, rawUrl) {
  if (!rawUrl) return
  const trimmed = String(rawUrl).trim()
  if (!trimmed) return
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      origins.add(parsed.origin)
      origins.add(`${parsed.protocol === 'https:' ? 'wss:' : 'ws:'}//${parsed.host}`)
    } else if (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') {
      origins.add(parsed.origin)
    }
  } catch {
    if (!/[\s;'"]/.test(trimmed)) {
      origins.add(trimmed)
    }
  }
}

function buildDynamicCsp() {
  const origins = new Set([
    "'self'",
    'https://*.supabase.co',
    'wss://*.supabase.co',
    'https://maps.googleapis.com',
    'https://places.googleapis.com',
    'https://maps.gstatic.com',
  ])
  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:8001')
    origins.add('ws://localhost:8001')
  }
  addOriginWithWebsocket(origins, process.env.VITE_SUPABASE_URL)
  addOriginWithWebsocket(origins, process.env.SUPABASE_URL)
  if (process.env.CSP_EXTRA_CONNECT_SRC) {
    for (const token of process.env.CSP_EXTRA_CONNECT_SRC.split(/[\s,]+/)) {
      addOriginWithWebsocket(origins, token)
    }
  }
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: https: blob:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    `connect-src ${Array.from(origins).join(' ')}`,
    "frame-ancestors 'none'",
  ].join('; ')
}

function getForwardedHeader(req, name) {
  const raw = req.headers[name]
  if (!raw) return ''
  const value = Array.isArray(raw) ? raw[0] : raw
  return value.split(',')[0].trim()
}

function setStaticSecurityAndCacheHeaders(res, pathname, isHttps) {
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(), geolocation=(self), browsing-topics=()',
  )
  res.setHeader('Content-Security-Policy', buildDynamicCsp())

  if (isHttps || process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }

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

const MAX_REQUEST_BODY_BYTES = 25 * 1024 * 1024

function resolveStaticAsset(pathname) {
  if (!pathname || pathname === '/') return null
  if (pathname.endsWith('.map')) return null
  let decoded
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const relative = decoded.replace(/^\/+/, '')
  if (!relative) return null
  const candidate = path.resolve(distClientDir, relative)
  if (!candidate.startsWith(distClientDir + path.sep)) {
    return null
  }
  try {
    const stat = fs.statSync(candidate)
    if (!stat.isFile()) return null
    return { filePath: candidate, stat }
  } catch {
    return null
  }
}

async function serveStaticFile(req, res, pathname, asset, isHttps) {
  const { filePath, stat } = asset
  const ext = path.extname(filePath).toLowerCase()
  const contentType = MIME_TYPES[ext] || 'application/octet-stream'
  const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`

  setStaticSecurityAndCacheHeaders(res, pathname, isHttps)
  res.setHeader('Content-Type', contentType)
  res.setHeader('ETag', etag)
  res.setHeader('Last-Modified', stat.mtime.toUTCString())

  if (req.headers['if-none-match'] === etag) {
    res.statusCode = 304
    res.end()
    return
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '')
  const canCompress =
    stat.size >= 1024 && COMPRESSIBLE_EXTENSIONS.has(ext) && req.method === 'GET'

  let encoding = null
  if (canCompress) {
    if (/\bbr\b/i.test(acceptEncoding)) {
      encoding = 'br'
    } else if (/\bgzip\b/i.test(acceptEncoding)) {
      encoding = 'gzip'
    }
  }

  if (encoding) {
    res.setHeader('Content-Encoding', encoding)
    res.setHeader('Vary', 'Accept-Encoding')
  } else {
    res.setHeader('Content-Length', stat.size)
  }

  res.statusCode = 200
  if (req.method === 'HEAD') {
    res.end()
    return
  }

  const readStream = fs.createReadStream(filePath)
  if (encoding === 'br') {
    await pipeline(readStream, zlib.createBrotliCompress(), res)
  } else if (encoding === 'gzip') {
    await pipeline(readStream, zlib.createGzip(), res)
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

async function handleRequest(req, res) {
  const proto = getForwardedHeader(req, 'x-forwarded-proto') || 'http'
  const host =
    getForwardedHeader(req, 'x-forwarded-host') ||
    req.headers.host ||
    `localhost:${PORT}`
  const isHttps = proto.toLowerCase() === 'https'
  const requestUrl = new URL(req.url || '/', `${proto}://${host}`)

  if (req.method === 'GET' || req.method === 'HEAD') {
    if (requestUrl.pathname.endsWith('.map')) {
      res.statusCode = 404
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
  const contentLengthHeader = Number(req.headers['content-length'] || 0)
  if (hasBody && Number.isFinite(contentLengthHeader) && contentLengthHeader > MAX_REQUEST_BODY_BYTES) {
    res.statusCode = 413
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Payload too large (max 25 MB)' }))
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
      if (totalBytes > MAX_REQUEST_BODY_BYTES) {
        res.statusCode = 413
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: 'Payload too large (max 25 MB)' }))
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

let isShuttingDown = false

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
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Internal Server Error' }))
    } else if (!res.destroyed) {
      res.destroy()
    }
  })
})

server.keepAliveTimeout = 65_000
server.headersTimeout = 66_000

server.listen(PORT, HOST, () => {
  console.log(`[prod-server] Listening on http://${HOST}:${PORT} (NODE_ENV=${process.env.NODE_ENV || 'production'})`)
})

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

  server.close((err) => {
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
