/**
 * Generate valid PNG PWA icons (192x192, 512x512, maskable 512x512, apple-touch 180x180)
 * using only Node built-in zlib (zero native binary dependencies).
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const outDir = path.resolve(process.cwd(), 'public', 'icons')
fs.mkdirSync(outDir, { recursive: true })

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0 // filter type None
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  const compressed = zlib.deflateSync(raw, { level: 9 })

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ])
}

function renderIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4)
  const bg = [11, 14, 20, 255] // #0b0e14
  const card = [19, 25, 38, 255] // #131926
  const border = [34, 45, 66, 255] // #222d42
  const amber = [251, 191, 36, 255] // #fbbf24

  const pad = maskable ? Math.round(size * 0.18) : Math.round(size * 0.08)
  const innerMin = pad
  const innerMax = size - pad
  const cx = size / 2
  const cy = size / 2
  const cubeR = (innerMax - innerMin) * 0.36
  const stroke = Math.max(3, Math.round(size * 0.045))

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let color = bg

      // Inner rounded panel
      if (!maskable && x >= innerMin && x <= innerMax && y >= innerMin && y <= innerMax) {
        const edge =
          x < innerMin + Math.max(2, Math.round(size * 0.015)) ||
          x > innerMax - Math.max(2, Math.round(size * 0.015)) ||
          y < innerMin + Math.max(2, Math.round(size * 0.015)) ||
          y > innerMax - Math.max(2, Math.round(size * 0.015))
        color = edge ? border : card
      }

      // Isometric hexagon / inventory box emblem
      const dx = Math.abs(x - cx)
      const dy = y - cy
      const ady = Math.abs(dy)
      const hexDist = Math.max(dx / 0.866, (dx * 0.5 + ady * 0.866) / 0.866)

      if (Math.abs(hexDist - cubeR) <= stroke * 0.55) {
        color = amber
      } else if (dy >= 0 && dx <= stroke * 0.45 && dy <= cubeR) {
        // Center vertical spine
        color = amber
      } else if (dy <= 0 && hexDist <= cubeR) {
        // Upper Y branches
        const branchY = -dx * 0.577
        if (Math.abs(dy - branchY) <= stroke * 0.5) {
          color = amber
        }
      }

      // Center node dot
      if (Math.hypot(x - cx, y - cy) <= stroke * 0.9) {
        color = amber
      }

      const idx = (y * size + x) * 4
      buf[idx] = color[0]
      buf[idx + 1] = color[1]
      buf[idx + 2] = color[2]
      buf[idx + 3] = color[3]
    }
  }
  return encodePng(size, size, buf)
}

const targets = [
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: false },
]

for (const t of targets) {
  const png = renderIcon(t.size, t.maskable)
  fs.writeFileSync(path.join(outDir, t.name), png)
  console.log(`[pwa-icons] Generated ${t.name} (${png.length} bytes)`)
}
