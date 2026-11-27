import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readBrowserRuntimeConfig } from '@/lib/runtime-config'

const DEV_FALLBACK_URL = 'http://localhost:8001'
const DEV_FALLBACK_KEY = 'sb_publishable_9wvcGx0aYDRzN7cHKDBVFx_TNYxDAXp'

function resolveBrowserSupabaseConfig(): { url: string; key: string } {
  const runtime = readBrowserRuntimeConfig()
  const metaEnv =
    typeof import.meta !== 'undefined'
      ? (import.meta as unknown as {
          env?: Record<string, string | boolean | undefined>
        }).env
      : undefined
  const procEnv = typeof process !== 'undefined' ? process.env : undefined

  const isDevOrTest =
    Boolean(metaEnv?.DEV) ||
    procEnv?.NODE_ENV === 'development' ||
    procEnv?.NODE_ENV === 'test'

  const url =
    runtime?.supabaseUrl ||
    (metaEnv?.VITE_SUPABASE_URL as string | undefined) ||
    procEnv?.VITE_SUPABASE_URL ||
    procEnv?.SUPABASE_URL ||
    (isDevOrTest ? DEV_FALLBACK_URL : '')

  const key =
    runtime?.supabaseKey ||
    (metaEnv?.VITE_SUPABASE_KEY as string | undefined) ||
    procEnv?.VITE_SUPABASE_KEY ||
    (isDevOrTest ? DEV_FALLBACK_KEY : '')

  return { url, key }
}

let _browserClient: SupabaseClient | null = null

export function getSupabaseBrowserClient(): SupabaseClient {
  if (!_browserClient) {
    const { url, key } = resolveBrowserSupabaseConfig()
    if (!url || !key) {
      throw new Error(
        '[SupabaseClient] Missing VITE_SUPABASE_URL or VITE_SUPABASE_KEY in runtime/build configuration.',
      )
    }
    _browserClient = createBrowserClient(url, key, {
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  }
  return _browserClient
}

export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getSupabaseBrowserClient()
    const value = Reflect.get(client, prop, client)
    return typeof value === 'function' ? value.bind(client) : value
  },
})

export default supabase
