import fs from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'
import { defineConfig, type Plugin } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import tsconfigPaths from 'vite-tsconfig-paths'

const globalForEnv = globalThis as unknown as {
  __initialExternalEnvKeys?: Set<string>
  __loadedDotenvKeys?: Set<string>
}

if (!globalForEnv.__initialExternalEnvKeys) {
  globalForEnv.__initialExternalEnvKeys = new Set(Object.keys(process.env))
}
if (!globalForEnv.__loadedDotenvKeys) {
  globalForEnv.__loadedDotenvKeys = new Set()
}

function refreshDotenvIntoProcessEnv(rootDir: string, mode: string) {
  const externalKeys = globalForEnv.__initialExternalEnvKeys!
  const previouslyLoaded = globalForEnv.__loadedDotenvKeys!
  const envFiles = [
    '.env',
    '.env.local',
    `.env.${mode}`,
    `.env.${mode}.local`,
  ]

  const mergedFromFiles: Record<string, string> = {}
  for (const fileName of envFiles) {
    const filePath = path.resolve(rootDir, fileName)
    if (!fs.existsSync(filePath)) continue
    try {
      const parsed = dotenv.parse(fs.readFileSync(filePath, 'utf8'))
      Object.assign(mergedFromFiles, parsed)
    } catch {
      // Ignore transient partial writes during editor save
    }
  }

  for (const prevKey of previouslyLoaded) {
    if (!(prevKey in mergedFromFiles) && !externalKeys.has(prevKey)) {
      delete process.env[prevKey]
      previouslyLoaded.delete(prevKey)
    }
  }

  for (const [key, value] of Object.entries(mergedFromFiles)) {
    if (!externalKeys.has(key)) {
      process.env[key] = value
      previouslyLoaded.add(key)
    }
  }
}

function refreshDotenvOnRestartPlugin(): Plugin {
  let rootDir = process.cwd()
  let activeMode = 'development'
  let bankingKeyMissingWarned = false

  const checkBankingEncryptionKeyEnv = () => {
    const configured = Boolean(
      process.env.BANKING_ENCRYPTION_KEY?.trim() ||
      process.env.ENCRYPTION_KEY?.trim(),
    )

    if (!configured) {
      console.warn(
        '[env] Warning: BANKING_ENCRYPTION_KEY (or ENCRYPTION_KEY) is not set. Supplier banking encryption/unmasking will fail closed until configured in .env (generate via: node -e "console.log(require(\'node:crypto\').randomBytes(32).toString(\'hex\'))").',
      )
      bankingKeyMissingWarned = true
    } else if (bankingKeyMissingWarned) {
      console.info(
        '[env] BANKING_ENCRYPTION_KEY detected; supplier banking encryption is now active.',
      )
      bankingKeyMissingWarned = false
    }
  }

  return {
    name: 'refresh-dotenv-on-restart',
    apply: 'serve',
    config(config, env) {
      rootDir = config.root ? path.resolve(config.root) : process.cwd()
      activeMode = env.mode || 'development'
      refreshDotenvIntoProcessEnv(rootDir, activeMode)
      checkBankingEncryptionKeyEnv()
    },
    configureServer(server) {
      const handleEnvChange = (changedFile: string) => {
        if (path.basename(changedFile).startsWith('.env')) {
          refreshDotenvIntoProcessEnv(rootDir, activeMode)
          checkBankingEncryptionKeyEnv()
        }
      }
      server.watcher.on('change', handleEnvChange)
      server.watcher.on('add', handleEnvChange)
      server.watcher.on('unlink', handleEnvChange)
    },
  }
}

export default defineConfig({
  plugins: [
    refreshDotenvOnRestartPlugin(),
    tsconfigPaths(),
    tailwindcss(),
    tanstackStart({
      importProtection: {
        client: {
          files: [
            '**/lib/db/prisma*',
            '**/lib/supabase/server*',
            '**/modules/auth/services/request-guard.server*',
            '**/modules/suppliers/utils/banking-crypto*',
            '**/lib/security/integration-crypto*',
          ],
        },
      },
    }),
    viteReact(),
  ],
  environments: {
    client: {
      build: {
        rollupOptions: {
          input: './src/client.tsx',
        },
      },
    },
    ssr: {
      build: {
        rollupOptions: {
          input: './src/server.ts',
        },
      },
    },
  },
  server: {
    port: 3000,
  },
})
