/**
 * Public Runtime Configuration
 *
 * Allows a single built Docker image to receive public Supabase URL/key
 * at container runtime via SSR HTML injection (`window.__APP_CONFIG__`),
 * while staying compatible with Vite build-time `VITE_*` variables.
 */

export interface PublicRuntimeConfig {
  supabaseUrl: string
  supabaseKey: string
}

export const RUNTIME_CONFIG_ELEMENT_ID = '__app_config__'

declare global {
  interface Window {
    __APP_CONFIG__?: PublicRuntimeConfig
  }
}

export function getServerPublicRuntimeConfig(): PublicRuntimeConfig {
  return {
    supabaseUrl:
      process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '',
    supabaseKey: process.env.VITE_SUPABASE_KEY || '',
  }
}

export function readBrowserRuntimeConfig(): PublicRuntimeConfig | undefined {
  if (typeof window === 'undefined') {
    return undefined
  }
  if (window.__APP_CONFIG__) {
    return window.__APP_CONFIG__
  }
  if (typeof document === 'undefined') {
    return undefined
  }
  const el = document.getElementById(RUNTIME_CONFIG_ELEMENT_ID)
  if (!el?.textContent) {
    return undefined
  }
  try {
    const parsed = JSON.parse(el.textContent) as Partial<PublicRuntimeConfig>
    if (
      parsed &&
      typeof parsed.supabaseUrl === 'string' &&
      typeof parsed.supabaseKey === 'string'
    ) {
      const config: PublicRuntimeConfig = {
        supabaseUrl: parsed.supabaseUrl,
        supabaseKey: parsed.supabaseKey,
      }
      window.__APP_CONFIG__ = config
      return config
    }
  } catch {
    // Ignore malformed runtime config script content
  }
  return undefined
}

export function serializeRuntimeConfig(config: PublicRuntimeConfig): string {
  return JSON.stringify(config)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
}
