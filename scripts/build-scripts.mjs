/**
 * Bundle operational CLI scripts into standalone ESM files under `dist/scripts/`
 * so they can be executed inside the slim production Docker container with plain `node`
 * without shipping TypeScript sources or `tsx`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { build as esbuild } from 'esbuild'

const rootDir = process.cwd()
const outDir = path.resolve(rootDir, 'dist', 'scripts')

const scriptsToBundle = [
  { entry: 'bootstrap-super-admin.ts', out: 'bootstrap-super-admin.mjs' },
  { entry: 'seed-catalog-100.ts', out: 'seed-catalog-100.mjs' },
]

async function main() {
  fs.mkdirSync(outDir, { recursive: true })

  for (const script of scriptsToBundle) {
    const entryPoint = path.resolve(rootDir, 'scripts', script.entry)
    const outfile = path.resolve(outDir, script.out)

    await esbuild({
      entryPoints: [entryPoint],
      outfile,
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: ['node24'],
      sourcemap: false,
      external: [
        'pg',
        '@prisma/adapter-pg',
        '@prisma/client',
        '@supabase/supabase-js',
        'dotenv',
        'dotenv/config',
        'zod',
      ],
    })

    console.log(`[build-scripts] Bundled ${outfile}`)
  }
}

main().catch((err) => {
  console.error('[build-scripts] Failed:', err)
  process.exit(1)
})
