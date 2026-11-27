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
  return window.__APP_CONFIG__
}

export function serializeRuntimeConfig(config: PublicRuntimeConfig): string {
  return JSON.stringify(config)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
}
